import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../../lib/prisma';
import { notFound, badRequest } from '../../lib/errors';
import { parse } from '../../middleware/validate';
import { authenticate, currentUser, requireRole } from '../../middleware/auth';
import { pageMeta, paginate, paginationSchema } from '../../lib/pagination';
import { vendorCardSelect } from '../catalog/catalog.routes';
import { notify } from '../../services/notify';

const router = Router();
router.use(authenticate);

// ═════════════════════ Conversations ═════════════════════
router.get('/conversations', async (req, res) => {
  const me = currentUser(req);
  const convos = await prisma.conversation.findMany({
    where: { participants: { some: { userId: me.id } } },
    orderBy: { lastMessageAt: 'desc' },
    take: 100,
    include: {
      participants: { select: { userId: true, lastReadAt: true, user: { select: { fullName: true, role: true } } } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { body: true, createdAt: true, senderId: true } },
    },
  });
  const unread = await Promise.all(
    convos.map((c) => {
      const mine = c.participants.find((p) => p.userId === me.id);
      return prisma.message.count({
        where: { conversationId: c.id, senderId: { not: me.id }, ...(mine?.lastReadAt ? { createdAt: { gt: mine.lastReadAt } } : {}) },
      });
    }),
  );
  res.json({
    conversations: convos.map((c, i) => ({
      id: c.id,
      type: c.type,
      title: c.title,
      eventId: c.eventId,
      bookingId: c.bookingId,
      serviceRequestId: c.serviceRequestId,
      lastMessageAt: c.lastMessageAt,
      lastMessage: c.messages[0] ?? null,
      participants: c.participants.filter((p) => p.userId !== me.id).map((p) => ({ name: p.user.fullName, role: p.user.role })),
      unread: unread[i],
    })),
  });
});

async function loadConversation(id: string, userId: string) {
  const convo = await prisma.conversation.findFirst({
    where: { id, participants: { some: { userId } } },
    include: { participants: { select: { userId: true, user: { select: { fullName: true, role: true } } } } },
  });
  if (!convo) throw notFound('Conversation');
  return convo;
}

router.get('/conversations/:id/messages', async (req, res) => {
  const me = currentUser(req);
  const convo = await loadConversation(String(req.params.id), me.id);
  const { after } = parse(z.object({ after: z.coerce.date().optional() }), req.query);
  const messages = await prisma.message.findMany({
    where: { conversationId: convo.id, ...(after ? { createdAt: { gt: after } } : {}) },
    orderBy: { createdAt: 'asc' },
    take: after ? 100 : 200,
    select: { id: true, body: true, createdAt: true, senderId: true, sender: { select: { fullName: true, role: true } } },
  });
  await prisma.$transaction([
    prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId: convo.id, userId: me.id } },
      data: { lastReadAt: new Date() },
    }),
    prisma.notification.updateMany({
      where: { userId: me.id, type: 'MESSAGE', link: `/messages?c=${convo.id}`, readAt: null },
      data: { readAt: new Date() },
    }),
  ]);
  res.json({
    conversation: {
      id: convo.id,
      title: convo.title,
      type: convo.type,
      eventId: convo.eventId,
      bookingId: convo.bookingId,
      participants: convo.participants.map((p) => ({ id: p.userId, name: p.user.fullName, role: p.user.role })),
    },
    messages,
  });
});

const messageLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false });

router.post('/conversations/:id/messages', messageLimiter, async (req, res) => {
  const me = currentUser(req);
  const convo = await loadConversation(String(req.params.id), me.id);
  const { body } = parse(z.object({ body: z.string().trim().min(1, 'Message cannot be empty').max(4000) }), req.body);
  const message = await prisma.message.create({
    data: { conversationId: convo.id, senderId: me.id, body },
    select: { id: true, body: true, createdAt: true, senderId: true, sender: { select: { fullName: true, role: true } } },
  });
  await prisma.conversation.update({ where: { id: convo.id }, data: { lastMessageAt: message.createdAt } });
  await prisma.conversationParticipant.update({
    where: { conversationId_userId: { conversationId: convo.id, userId: me.id } },
    data: { lastReadAt: message.createdAt },
  });
  await notify(
    convo.participants
      .filter((p) => p.userId !== me.id)
      .map((p) => ({
        userId: p.userId,
        type: 'MESSAGE' as const,
        title: `New message from ${me.fullName}`,
        body: body.length > 120 ? `${body.slice(0, 117)}...` : body,
        link: `/messages?c=${convo.id}`,
      })),
  );
  res.status(201).json({ message });
});

// ═════════════════════ Notifications ═════════════════════
router.get('/notifications', async (req, res) => {
  const me = currentUser(req);
  const f = parse(paginationSchema.extend({ unread: z.enum(['true', 'false']).optional() }), req.query);
  const where = { userId: me.id, ...(f.unread === 'true' ? { readAt: null } : {}) };
  const [total, notifications, unreadCount] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, ...paginate(f.page, f.limit) }),
    prisma.notification.count({ where: { userId: me.id, readAt: null } }),
  ]);
  res.json({ notifications, unreadCount, meta: pageMeta(total, f.page, f.limit) });
});

router.get('/notifications/summary', async (req, res) => {
  const me = currentUser(req);
  const [unreadCount, unreadMessages] = await Promise.all([
    prisma.notification.count({ where: { userId: me.id, readAt: null } }),
    prisma.notification.count({ where: { userId: me.id, readAt: null, type: 'MESSAGE' } }),
  ]);
  res.json({ unreadCount, unreadMessages });
});

router.post('/notifications/read-all', async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: currentUser(req).id, readAt: null }, data: { readAt: new Date() } });
  res.json({ ok: true });
});

router.post('/notifications/:id/read', async (req, res) => {
  await prisma.notification.updateMany({
    where: { id: String(req.params.id), userId: currentUser(req).id, readAt: null },
    data: { readAt: new Date() },
  });
  res.json({ ok: true });
});

// ═════════════════════ Wishlist ═════════════════════
router.get('/wishlist', async (req, res) => {
  const favorites = await prisma.favorite.findMany({
    where: { userId: currentUser(req).id },
    orderBy: { createdAt: 'desc' },
    include: { vendor: { select: { ...vendorCardSelect, user: { select: { status: true } } } } },
  });
  res.json({
    vendors: favorites.map(({ vendor: { user, ...v } }) => ({
      ...v,
      verified: v.verificationStatus === 'APPROVED',
      isFavorite: true,
      unavailable: v.verificationStatus !== 'APPROVED' || user.status !== 'ACTIVE',
    })),
  });
});

router.post('/wishlist/:vendorId', async (req, res) => {
  const me = currentUser(req);
  const vendor = await prisma.vendorProfile.findFirst({ where: { id: String(req.params.vendorId), verificationStatus: 'APPROVED' } });
  if (!vendor) throw notFound('Vendor');
  await prisma.favorite.upsert({
    where: { userId_vendorId: { userId: me.id, vendorId: vendor.id } },
    update: {},
    create: { userId: me.id, vendorId: vendor.id },
  });
  res.status(201).json({ isFavorite: true });
});

router.delete('/wishlist/:vendorId', async (req, res) => {
  await prisma.favorite.deleteMany({ where: { userId: currentUser(req).id, vendorId: String(req.params.vendorId) } });
  res.json({ isFavorite: false });
});

// ═════════════════════ Reports / issues ═════════════════════
const reportLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });

router.post('/reports', reportLimiter, async (req, res) => {
  const me = currentUser(req);
  const data = parse(
    z.object({
      kind: z.enum(['REPORT', 'ISSUE', 'DISPUTE']).default('REPORT'),
      targetType: z.enum(['VENDOR', 'PACKAGE', 'BOOKING', 'EVENT']),
      targetId: z.string().min(1),
      reason: z.string().trim().min(3, 'Choose a reason').max(120),
      details: z.string().trim().max(2000).optional(),
    }),
    req.body,
  );
  if (data.kind === 'ISSUE' && me.role !== 'COORDINATOR' && me.role !== 'VENDOR') throw badRequest('Issues are raised by coordinators or vendors');

  const exists =
    data.targetType === 'VENDOR'
      ? await prisma.vendorProfile.count({ where: { id: data.targetId } })
      : data.targetType === 'PACKAGE'
        ? await prisma.servicePackage.count({ where: { id: data.targetId } })
        : data.targetType === 'BOOKING'
          ? await prisma.booking.count({ where: { id: data.targetId } })
          : await prisma.event.count({ where: { id: data.targetId } });
  if (!exists) throw notFound('Reported item');

  const report = await prisma.report.create({ data: { ...data, reporterId: me.id } });
  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true } });
  await notify(
    admins.map((a) => ({
      userId: a.id,
      type: 'REPORT_UPDATE' as const,
      title: data.kind === 'ISSUE' ? 'Issue raised' : 'New report',
      body: `${data.targetType.toLowerCase()} — ${data.reason}`,
      link: '/admin/reports',
    })),
  );
  res.status(201).json({ report });
});

router.get('/reports/mine', requireRole('CUSTOMER', 'VENDOR', 'COORDINATOR'), async (req, res) => {
  const reports = await prisma.report.findMany({
    where: { reporterId: currentUser(req).id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, kind: true, targetType: true, targetId: true, reason: true, details: true, status: true, resolution: true, createdAt: true },
  });
  res.json({ reports });
});

export default router;

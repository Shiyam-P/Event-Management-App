import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../../lib/prisma';
import { env, isProd } from '../../config/env';
import { hashPassword, randomToken, sha256, signAccessToken, verifyPassword } from '../../lib/security';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../../lib/errors';
import { slugify } from '../../lib/mask';
import { parse } from '../../middleware/validate';
import { authenticate, currentUser, REFRESH_COOKIE } from '../../middleware/auth';
import { clearAuthCookies, setAuthCookies, startSession, userSelect } from './auth.service';
import { audit } from '../../services/audit';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: isProd ? 20 : 200,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Please wait a few minutes and try again.' } },
});

const password = z
  .string()
  .min(8, 'Password must contain at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must include a letter')
  .regex(/[0-9]/, 'Password must include a number');
const email = z.string().trim().min(1, 'Email is required').email('Enter a valid email address').toLowerCase();
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number');

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(100),
    email,
    phone,
    password,
    confirmPassword: z.string(),
    role: z.enum(['CUSTOMER', 'VENDOR']).default('CUSTOMER'),
    businessName: z.string().trim().max(120).optional(),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'You must accept the terms to continue' }) }),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' })
  .refine((d) => d.role !== 'VENDOR' || (d.businessName && d.businessName.length >= 2), {
    path: ['businessName'],
    message: 'Business name is required for vendor accounts',
  });

async function uniqueVendorSlug(name: string) {
  const base = slugify(name) || 'vendor';
  let slug = base;
  for (let i = 2; await prisma.vendorProfile.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;
  return slug;
}

router.post('/register', authLimiter, async (req, res) => {
  const data = parse(registerSchema, req.body);
  const exists = await prisma.user.findUnique({ where: { email: data.email } });
  if (exists) throw conflict('An account with this email already exists. Try logging in instead.', 'EMAIL_TAKEN');

  const user = await prisma.user.create({
    data: {
      email: data.email,
      fullName: data.fullName,
      phone: data.phone,
      passwordHash: await hashPassword(data.password),
      role: data.role,
      ...(data.role === 'VENDOR'
        ? {
            vendorProfile: {
              create: { businessName: data.businessName!, slug: await uniqueVendorSlug(data.businessName!), businessPhone: data.phone },
            },
          }
        : {}),
    },
    select: userSelect,
  });

  await startSession(req, res, user);
  res.status(201).json({ user });
});

const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required') });

router.post('/login', authLimiter, async (req, res) => {
  const data = parse(loginSchema, req.body);
  const record = await prisma.user.findUnique({ where: { email: data.email } });
  // Same message for unknown email and wrong password, to avoid account enumeration.
  if (!record || record.status === 'DELETED' || !(await verifyPassword(data.password, record.passwordHash))) {
    throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (record.status === 'SUSPENDED') throw forbidden('This account has been suspended. Please contact support.');

  await prisma.user.update({ where: { id: record.id }, data: { lastLoginAt: new Date() } });
  await startSession(req, res, record);
  const user = await prisma.user.findUnique({ where: { id: record.id }, select: userSelect });
  res.json({ user });
});

router.post('/refresh', async (req, res) => {
  const token: string | undefined = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw unauthorized('Your session has expired. Please log in again.', 'SESSION_EXPIRED');

  const session = await prisma.session.findUnique({
    where: { refreshTokenHash: sha256(token) },
    include: { user: { select: { id: true, role: true, status: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date() || session.user.status !== 'ACTIVE') {
    clearAuthCookies(res);
    throw unauthorized('Your session has expired. Please log in again.', 'SESSION_EXPIRED');
  }

  // Rotate the refresh token on every use.
  const next = randomToken();
  await prisma.session.update({
    where: { id: session.id },
    data: { refreshTokenHash: sha256(next), lastUsedAt: new Date() },
  });
  setAuthCookies(res, signAccessToken({ sub: session.user.id, role: session.user.role, sid: session.id }), next, session.expiresAt);
  res.json({ ok: true });
});

router.post('/logout', async (req, res) => {
  const token: string | undefined = req.cookies?.[REFRESH_COOKIE];
  if (token) {
    await prisma.session.updateMany({ where: { refreshTokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
  }
  clearAuthCookies(res);
  res.json({ ok: true });
});

router.get('/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: currentUser(req).id }, select: userSelect });
  if (!user) throw notFound('User');
  res.json({ user });
});

router.get('/sessions', authenticate, async (req, res) => {
  const me = currentUser(req);
  const sessions = await prisma.session.findMany({
    where: { userId: me.id, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, userAgent: true, ip: true, createdAt: true, lastUsedAt: true },
    orderBy: { lastUsedAt: 'desc' },
  });
  res.json({ sessions: sessions.map((s) => ({ ...s, current: s.id === me.sessionId })) });
});

router.delete('/sessions/:id', authenticate, async (req, res) => {
  const me = currentUser(req);
  await prisma.session.updateMany({
    where: { id: String(req.params.id), userId: me.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  res.json({ ok: true });
});

router.post('/logout-others', authenticate, async (req, res) => {
  const me = currentUser(req);
  const { count } = await prisma.session.updateMany({
    where: { userId: me.id, revokedAt: null, id: { not: me.sessionId } },
    data: { revokedAt: new Date() },
  });
  res.json({ ok: true, revoked: count });
});

router.post('/forgot-password', authLimiter, async (req, res) => {
  const data = parse(z.object({ email }), req.body);
  const user = await prisma.user.findUnique({ where: { email: data.email } });
  let devResetUrl: string | undefined;
  if (user && user.status === 'ACTIVE') {
    const token = randomToken(32);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordResetHash: sha256(token), passwordResetExpires: new Date(Date.now() + 30 * 60_000) },
    });
    const url = `${env.FRONTEND_URL}/reset-password?token=${token}`;
    // No email provider is configured; the link is logged (and returned in development only).
    console.info(`[auth] Password reset link for ${user.email}: ${url}`);
    if (!isProd) devResetUrl = url;
  }
  res.json({ ok: true, message: 'If an account exists for this email, a reset link has been sent.', devResetUrl });
});

const resetSchema = z
  .object({ token: z.string().min(10), password, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

router.post('/reset-password', authLimiter, async (req, res) => {
  const data = parse(resetSchema, req.body);
  const user = await prisma.user.findFirst({
    where: { passwordResetHash: sha256(data.token), passwordResetExpires: { gt: new Date() } },
  });
  if (!user) throw badRequest('This reset link is invalid or has expired. Please request a new one.');
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(data.password), passwordResetHash: null, passwordResetExpires: null },
    }),
    prisma.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await audit(req, 'auth.password_reset', 'User', user.id);
  res.json({ ok: true });
});

const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'Current password is required'), newPassword: password, confirmPassword: z.string() })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

router.patch('/password', authenticate, async (req, res) => {
  const me = currentUser(req);
  const data = parse(changePasswordSchema, req.body);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
  if (!(await verifyPassword(data.currentPassword, user.passwordHash))) {
    throw badRequest('Current password is incorrect', { fields: { currentPassword: 'Current password is incorrect' } });
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(data.newPassword) } }),
    prisma.session.updateMany({ where: { userId: me.id, revokedAt: null, id: { not: me.sessionId } }, data: { revokedAt: new Date() } }),
  ]);
  await audit(req, 'auth.password_changed', 'User', me.id);
  res.json({ ok: true });
});

export default router;

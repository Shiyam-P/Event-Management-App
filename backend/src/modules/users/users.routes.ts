import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { badRequest } from '../../lib/errors';
import { verifyPassword } from '../../lib/security';
import { parse } from '../../middleware/validate';
import { authenticate, currentUser } from '../../middleware/auth';
import { clearAuthCookies, userSelect } from '../auth/auth.service';
import { audit } from '../../services/audit';

const router = Router();
router.use(authenticate);

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100).optional(),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number').optional(),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
  notifyEmail: z.boolean().optional(),
  notifyInApp: z.boolean().optional(),
  marketingConsent: z.boolean().optional(),
});

router.patch('/me', async (req, res) => {
  const data = parse(profileSchema, req.body);
  const user = await prisma.user.update({ where: { id: currentUser(req).id }, data, select: userSelect });
  res.json({ user });
});

router.delete('/me', async (req, res) => {
  const me = currentUser(req);
  const { password } = parse(z.object({ password: z.string().min(1, 'Password is required') }), req.body);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw badRequest('Password is incorrect', { fields: { password: 'Password is incorrect' } });
  }
  const active = await prisma.booking.count({
    where: {
      OR: [{ customerId: me.id }, ...(me.vendorId ? [{ vendorId: me.vendorId }] : [])],
      status: { in: ['CONFIRMED', 'IN_PROGRESS'] },
    },
  });
  if (active > 0) throw badRequest('You have active service bookings. Complete or cancel them before deleting your account.');

  // Soft delete: business records (bookings, payments) are retained; personal data is anonymised.
  await prisma.$transaction([
    prisma.user.update({
      where: { id: me.id },
      data: { status: 'DELETED', email: `deleted-${me.id}@deleted.eventhub`, phone: null, fullName: 'Deleted user', avatarUrl: null },
    }),
    prisma.session.updateMany({ where: { userId: me.id }, data: { revokedAt: new Date() } }),
  ]);
  await audit(req, 'user.self_deleted', 'User', me.id);
  clearAuthCookies(res);
  res.json({ ok: true });
});

// ── Image uploads (portfolio, package images, avatars, requirement attachments) ──
const uploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR);
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${ALLOWED.get(file.mimetype)}`),
  }),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) return cb(badRequest('Only JPG, PNG or WebP images are allowed'));
    cb(null, true);
  },
});

export const uploadRouter = Router();
uploadRouter.post('/', authenticate, upload.single('file'), async (req, res) => {
  if (!req.file) throw badRequest('Please choose a file to upload');
  // Verify magic bytes; the client-provided MIME type alone is not trusted.
  const fd = fs.openSync(req.file.path, 'r');
  const head = Buffer.alloc(12);
  fs.readSync(fd, head, 0, 12, 0);
  fs.closeSync(fd);
  const isJpeg = head[0] === 0xff && head[1] === 0xd8;
  const isPng = head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const isWebp = head.subarray(0, 4).toString() === 'RIFF' && head.subarray(8, 12).toString() === 'WEBP';
  if (!isJpeg && !isPng && !isWebp) {
    fs.unlinkSync(req.file.path);
    throw badRequest('The file is not a valid image');
  }
  res.status(201).json({ url: `/uploads/${req.file.filename}` });
});

export default router;

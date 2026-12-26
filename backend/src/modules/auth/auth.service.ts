import type { Request, Response } from 'express';
import { Prisma, Role } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { env, isProd } from '../../config/env';
import { randomToken, sha256, signAccessToken } from '../../lib/security';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '../../middleware/auth';

export const userSelect = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  avatarUrl: true,
  role: true,
  status: true,
  notifyEmail: true,
  notifyInApp: true,
  marketingConsent: true,
  createdAt: true,
  vendorProfile: { select: { id: true, slug: true, businessName: true, verificationStatus: true } },
} satisfies Prisma.UserSelect;

const cookieBase = { httpOnly: true, secure: isProd, sameSite: 'lax' as const };

export async function startSession(req: Request, res: Response, user: { id: string; role: Role }) {
  const refreshToken = randomToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      refreshTokenHash: sha256(refreshToken),
      userAgent: req.get('user-agent')?.slice(0, 255),
      ip: req.ip,
      expiresAt,
    },
  });
  setAuthCookies(res, signAccessToken({ sub: user.id, role: user.role, sid: session.id }), refreshToken, expiresAt);
  return session;
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string, refreshExpires: Date) {
  res.cookie(ACCESS_COOKIE, accessToken, { ...cookieBase, path: '/', maxAge: env.ACCESS_TOKEN_TTL_MINUTES * 60_000 });
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieBase, path: '/api/auth', expires: refreshExpires });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...cookieBase, path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase, path: '/api/auth' });
}

import type { NextFunction, Request, Response } from 'express';
import { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { verifyAccessToken } from '../lib/security';
import { forbidden, unauthorized } from '../lib/errors';

export const ACCESS_COOKIE = 'eh_access';
export const REFRESH_COOKIE = 'eh_refresh';

function readToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return req.cookies?.[ACCESS_COOKIE];
}

async function resolveUser(req: Request) {
  const token = readToken(req);
  if (!token) return null;

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw unauthorized('Your session has expired', 'TOKEN_EXPIRED');
    throw unauthorized('Invalid session', 'INVALID_TOKEN');
  }

  const session = await prisma.session.findUnique({
    where: { id: payload.sid },
    select: {
      revokedAt: true,
      expiresAt: true,
      user: {
        select: { id: true, role: true, email: true, fullName: true, status: true, vendorProfile: { select: { id: true } } },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt < new Date() || session.user.id !== payload.sub) {
    throw unauthorized('Your session has expired. Please log in again.', 'SESSION_EXPIRED');
  }
  if (session.user.status !== 'ACTIVE') throw forbidden('This account is not active');

  const u = session.user;
  return {
    id: u.id,
    role: u.role,
    email: u.email,
    fullName: u.fullName,
    sessionId: payload.sid,
    vendorId: u.vendorProfile?.id ?? null,
  } satisfies Express.AuthUser;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const user = await resolveUser(req);
  if (!user) throw unauthorized();
  req.user = user;
  next();
}

/** Attaches the user if a valid session exists; never rejects. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    req.user = (await resolveUser(req)) ?? undefined;
  } catch {
    req.user = undefined;
  }
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };

/** Narrow `req.user` for handlers mounted behind `authenticate`. */
export function currentUser(req: Request): Express.AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}

export function currentVendorId(req: Request): string {
  const user = currentUser(req);
  if (user.role !== 'VENDOR' || !user.vendorId) throw forbidden('Vendor account required');
  return user.vendorId;
}

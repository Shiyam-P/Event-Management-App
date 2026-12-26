import type { Request } from 'express';
import { Prisma } from '@prisma/client';
import { prisma, Tx } from '../lib/prisma';

export async function audit(
  req: Request | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata?: Record<string, unknown>,
  tx: Tx = prisma,
) {
  await tx.auditLog.create({
    data: {
      actorId: req?.user?.id ?? null,
      action,
      entityType,
      entityId,
      metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      ip: req?.ip ?? null,
    },
  });
}

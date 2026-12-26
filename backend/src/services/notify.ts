import { NotificationType } from '@prisma/client';
import { prisma, Tx } from '../lib/prisma';

interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
}

export async function notify(input: NotifyInput | NotifyInput[], tx: Tx = prisma) {
  const list = (Array.isArray(input) ? input : [input]).filter((n) => !!n.userId);
  if (!list.length) return;
  await tx.notification.createMany({ data: list });
}

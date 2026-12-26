import { ConversationType } from '@prisma/client';
import { prisma, Tx } from '../lib/prisma';

interface EnsureInput {
  type: ConversationType;
  title: string;
  participantIds: string[];
  eventId?: string;
  serviceRequestId?: string;
  bookingId?: string;
}

/** Find the scoped conversation (event / request+vendor / booking) or create it, then sync participants. */
export async function ensureConversation(input: EnsureInput, tx: Tx = prisma) {
  const where =
    input.type === 'EVENT'
      ? { type: input.type, eventId: input.eventId }
      : input.type === 'BOOKING'
        ? { type: input.type, bookingId: input.bookingId }
        : { type: input.type, serviceRequestId: input.serviceRequestId, title: input.title };

  let convo = await tx.conversation.findFirst({ where, select: { id: true } });
  if (!convo) {
    convo = await tx.conversation.create({
      data: {
        type: input.type,
        title: input.title,
        eventId: input.eventId,
        serviceRequestId: input.serviceRequestId,
        bookingId: input.bookingId,
      },
      select: { id: true },
    });
  }

  const ids = [...new Set(input.participantIds.filter(Boolean))];
  await tx.conversationParticipant.createMany({
    data: ids.map((userId) => ({ conversationId: convo!.id, userId })),
    skipDuplicates: true,
  });
  return convo;
}

/** Replace the coordinator on every conversation belonging to an event when it is reassigned. */
export async function swapEventCoordinator(eventId: string, oldId: string | null, newId: string, tx: Tx = prisma) {
  const convos = await tx.conversation.findMany({
    where: { OR: [{ eventId }, { serviceRequest: { eventId } }], type: { in: ['EVENT', 'SERVICE_REQUEST'] } },
    select: { id: true },
  });
  for (const c of convos) {
    if (oldId) await tx.conversationParticipant.deleteMany({ where: { conversationId: c.id, userId: oldId } });
    await tx.conversationParticipant.createMany({ data: [{ conversationId: c.id, userId: newId }], skipDuplicates: true });
  }
}

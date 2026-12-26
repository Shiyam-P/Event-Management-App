import { prisma, Tx } from '../lib/prisma';
import { round2 } from '../lib/mask';

export async function getSettings(tx: Tx = prisma) {
  return tx.platformSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

export async function priceBreakdown(servicePrice: number, advancePercent: number, tx: Tx = prisma) {
  const s = await getSettings(tx);
  const feePercent = Number(s.platformFeePercent);
  const taxPercent = Number(s.taxPercent);
  const platformFee = round2((servicePrice * feePercent) / 100);
  const taxAmount = round2(((servicePrice + platformFee) * taxPercent) / 100);
  const totalAmount = round2(servicePrice + platformFee + taxAmount);
  const advanceAmount = round2((totalAmount * advancePercent) / 100);
  return { servicePrice: round2(servicePrice), platformFee, taxAmount, totalAmount, advanceAmount, feePercent, taxPercent };
}

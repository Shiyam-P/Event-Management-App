/** j••••n@email.com */
export function maskEmail(email?: string | null) {
  if (!email) return null;
  const [local, domain] = email.split('@');
  if (!domain) return '••••';
  if (local.length <= 2) return `${local[0] ?? ''}••••@${domain}`;
  return `${local[0]}••••${local[local.length - 1]}@${domain}`;
}

/** +91 ••••••1234 */
export function maskPhone(phone?: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  const last4 = digits.slice(-4);
  const prefix = phone.trim().startsWith('+') ? `+${digits.slice(0, Math.max(0, digits.length - 10))} ` : '';
  return `${prefix}••••••${last4}`;
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

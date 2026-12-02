export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Normalizes a phone number into E.164-like canonical form (`+<digits>`).
 * Rejects empty or invalid lengths in schema validation before calling.
 */
export function normalizePhone(phone: string): string {
  const cleaned = phone.trim().replace(/[\s().-]+/g, '');
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }
  const digits = cleaned.replace(/\D/g, '');
  // Handle Indian 11-digit national format (0XXXXXXXXXX where mobile starts with 6-9)
  if (digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
    return `+91${digits.slice(1)}`;
  }
  // Default 10-digit North American numbers to +1 if no country code given; otherwise +<digits>
  if (digits.length === 10) {
    return `+1${digits}`;
  }
  return `+${digits}`;
}

export function maskPhone(phone: string): string {
  if (phone.length <= 4) return '****';
  return `${'*'.repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

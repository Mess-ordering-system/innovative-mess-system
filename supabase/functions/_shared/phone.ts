export function normalizeMpesaPhone(input: string): string | null {
  const digits = input.trim().replace(/[\s()-]/g, '').replace(/^\+/, '');

  if (/^0[17]\d{8}$/.test(digits)) {
    return `254${digits.slice(1)}`;
  }
  if (/^[17]\d{8}$/.test(digits)) {
    return `254${digits}`;
  }
  if (/^254[17]\d{8}$/.test(digits)) {
    return digits;
  }
  return null;
}

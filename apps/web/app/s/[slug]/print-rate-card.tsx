export function formatRupees(paise?: number): string {
  if (typeof paise !== 'number') return '0';
  const rs = paise / 100;
  return Number.isInteger(rs) ? `₹${rs}` : `₹${rs.toFixed(2)}`;
}

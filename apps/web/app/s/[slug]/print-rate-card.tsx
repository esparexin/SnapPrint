import { formatCurrencyMinor } from '@snapprint/domain';

export function formatRupees(paise?: number): string {
  if (typeof paise !== 'number') return '0';
  return formatCurrencyMinor(paise, { trimZeroDecimals: true });
}

const PAIRING_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generatePairingCode(): string {
  let segment1 = '';
  let segment2 = '';
  for (let i = 0; i < 4; i++) {
    segment1 += PAIRING_CHARS[Math.floor(Math.random() * PAIRING_CHARS.length)];
    segment2 += PAIRING_CHARS[Math.floor(Math.random() * PAIRING_CHARS.length)];
  }
  return `SNAP-${segment1}-${segment2}`;
}

export function canRedeemPairingKey(
  key: { status: 'active' | 'consumed' | 'expired' | 'revoked'; expiresAt: string },
  currentTimeIso: string
): { allowed: boolean; reason?: 'KEY_NOT_ACTIVE' | 'KEY_EXPIRED' } {
  if (key.status !== 'active') {
    return { allowed: false, reason: 'KEY_NOT_ACTIVE' };
  }
  const expiresTime = new Date(key.expiresAt).getTime();
  const currentTime = new Date(currentTimeIso).getTime();
  if (currentTime > expiresTime) {
    return { allowed: false, reason: 'KEY_EXPIRED' };
  }
  return { allowed: true };
}

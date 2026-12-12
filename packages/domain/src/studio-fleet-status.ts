export type ShopPrinterStatus = 'not_added' | 'connected' | 'offline';

export function computePrinterStatus(
  printers: readonly { status: string; deviceId?: string; isEnabled?: boolean }[],
  devices: readonly { deviceId?: string; isOnline: boolean }[]
): ShopPrinterStatus {
  if (!printers || printers.length === 0) return 'not_added';
  const onlineDeviceIds = new Set(
    devices.filter((d) => d.isOnline && d.deviceId).map((d) => d.deviceId)
  );
  const hasLivePrinter = printers.some((p) => {
    if (p.isEnabled === false) return false;
    if (p.status !== 'online' && p.status !== 'busy') return false;
    if (p.deviceId) return onlineDeviceIds.has(p.deviceId);
    return devices.some((d) => d.isOnline);
  });
  return hasLivePrinter ? 'connected' : 'offline';
}

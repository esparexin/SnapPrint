import type {
  PaperSize,
  PrinterPrintMode,
  PrinterRole,
  PrinterStatus,
  PrintJobPaperSizeMeta,
} from '@snapprint/contracts';
import {
  computeRoutingTierRank,
  doesPrinterAcceptColorMode,
  doesPrinterSupportDuplexForSize,
  isPrinterEligible,
} from './printer-eligibility.js';

export interface PrinterRoutingCandidate {
  id: string;
  name: string;
  role: PrinterRole;
  isColorSupported: boolean;
  printMode?: PrinterPrintMode;
  isEnabled?: boolean;
  isOsInstalled?: boolean;
  supportedPaperSizes: readonly PaperSize[];
  status: PrinterStatus;
  duplexSupport?: 'supported' | 'unsupported' | 'unknown';
  supportedDuplexSizes?: readonly PaperSize[];
  deviceId?: string;
}

export interface ResolvePrinterJobInput {
  colorMode: 'color' | 'bw';
  paperSize: PaperSize;
  sides?: 'single' | 'double' | 'single_sided' | 'double_sided';
  printers: readonly PrinterRoutingCandidate[];
}

export interface PrinterRoutingResult {
  allowed: boolean;
  selectedPrinter?: PrinterRoutingCandidate;
  reason?:
    | 'NO_PRINTERS_CONFIGURED'
    | 'NO_ONLINE_PRINTERS'
    | 'NO_PAPER_SIZE_SUPPORT'
    | 'NO_DUPLEX_SUPPORT'
    | 'NO_COLOR_SUPPORT'
    | 'NO_BW_SUPPORT';
}

export function resolvePrinterForJob(input: ResolvePrinterJobInput): PrinterRoutingResult {
  const { colorMode, paperSize, sides, printers } = input;

  if (!printers || printers.length === 0) {
    return { allowed: false, reason: 'NO_PRINTERS_CONFIGURED' };
  }

  // 1. Only enabled, OS-installed, online or busy printers can accept queued jobs
  const availablePrinters = printers.filter(isPrinterEligible);
  if (availablePrinters.length === 0) {
    return { allowed: false, reason: 'NO_ONLINE_PRINTERS' };
  }

  // 2. Filter by paper size compatibility
  const paperCompatible = availablePrinters.filter((p) =>
    p.supportedPaperSizes.includes(paperSize)
  );
  if (paperCompatible.length === 0) {
    return { allowed: false, reason: 'NO_PAPER_SIZE_SUPPORT' };
  }

  // 3. Filter by color/B&W printMode permission and hardware support
  const modeCompatible = paperCompatible.filter((p) => doesPrinterAcceptColorMode(p, colorMode));
  if (modeCompatible.length === 0) {
    return {
      allowed: false,
      reason: colorMode === 'color' ? 'NO_COLOR_SUPPORT' : 'NO_BW_SUPPORT',
    };
  }

  // 4. Filter by duplex support if double-sided printing requested (fail-closed)
  const isDuplex = sides === 'double' || sides === 'double_sided';
  const candidates = isDuplex
    ? modeCompatible.filter((p) => doesPrinterSupportDuplexForSize(p, paperSize))
    : modeCompatible;

  if (isDuplex && candidates.length === 0) {
    return { allowed: false, reason: 'NO_DUPLEX_SUPPORT' };
  }

  // 5. Sort deterministically: primary online -> primary busy -> backup online -> backup busy
  const sorted = [...candidates].sort(
    (a, b) => computeRoutingTierRank(a, colorMode) - computeRoutingTierRank(b, colorMode)
  );
  return { allowed: true, selectedPrinter: sorted[0] };
}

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

export interface OrderItemForPrintRouting {
  assetId: string;
  filename: string;
  paperSize: PaperSize;
  paperSizeMeta?: PrintJobPaperSizeMeta;
  colorMode: 'black_and_white' | 'color' | 'bw';
  sides: 'single_sided' | 'double_sided' | 'single' | 'double';
  copies: number;
  pageSelection?: string;
  itemId?: string;
}

export interface OrderForPrintRouting {
  orderId: string;
  studioId: string;
  items: readonly OrderItemForPrintRouting[];
}

export interface GeneratedPrintJobDescriptor {
  jobId: string;
  studioId: string;
  orderId: string;
  itemId: string;
  assetId: string;
  targetPrinterId: string;
  printerName: string;
  deviceId?: string;
  colorMode: 'bw' | 'color';
  paperSize: PaperSize;
  paperSizeMeta?: PrintJobPaperSizeMeta;
  sides: 'single' | 'double';
  copies: number;
  filename: string;
  pageRange?: string;
  status: 'pending';
  createdAt: string;
}

export interface CreatePrintJobsResult {
  success: boolean;
  jobs: GeneratedPrintJobDescriptor[];
  failures: Array<{
    itemIndex: number;
    filename: string;
    reason: string;
  }>;
}

export function createPrintJobsForOrder(
  order: OrderForPrintRouting,
  printers: readonly PrinterRoutingCandidate[],
  nowIso: string = new Date().toISOString()
): CreatePrintJobsResult {
  const jobs: GeneratedPrintJobDescriptor[] = [];
  const failures: Array<{ itemIndex: number; filename: string; reason: string }> = [];

  for (let i = 0; i < order.items.length; i++) {
    const item = order.items[i];
    const normalizedColorMode: 'bw' | 'color' = item.colorMode === 'color' ? 'color' : 'bw';
    const normalizedSides: 'single' | 'double' =
      item.sides === 'double_sided' || item.sides === 'double' ? 'double' : 'single';
    const pageRange =
      item.pageSelection && item.pageSelection !== 'all' ? item.pageSelection : undefined;

    const routeResult = resolvePrinterForJob({
      colorMode: normalizedColorMode,
      paperSize: item.paperSize,
      sides: normalizedSides,
      printers,
    });

    if (!routeResult.allowed || !routeResult.selectedPrinter) {
      failures.push({
        itemIndex: i,
        filename: item.filename,
        reason: routeResult.reason || 'NO_PRINTER_AVAILABLE',
      });
      continue;
    }

    const cleanOrderId = order.orderId.replace(/^ord_/, '');
    const randSuffix = Math.random().toString(36).substring(2, 6);
    const jobId = `job_${cleanOrderId}_${i + 1}_${randSuffix}`;
    const itemId = item.itemId || `item_${i + 1}`;

    jobs.push({
      jobId,
      studioId: order.studioId,
      orderId: order.orderId,
      itemId,
      assetId: item.assetId,
      targetPrinterId: routeResult.selectedPrinter.id,
      printerName: routeResult.selectedPrinter.name,
      deviceId: routeResult.selectedPrinter.deviceId,
      colorMode: normalizedColorMode,
      paperSize: item.paperSize,
      ...(item.paperSizeMeta ? { paperSizeMeta: item.paperSizeMeta } : {}),
      sides: normalizedSides,
      copies: Math.max(1, item.copies || 1),
      filename: item.filename,
      pageRange,
      status: 'pending',
      createdAt: nowIso,
    });
  }

  return {
    success: failures.length === 0,
    jobs,
    failures,
  };
}

export function hasRoutableOrderItem(
  items: ReadonlyArray<Pick<OrderItemForPrintRouting, 'colorMode' | 'paperSize' | 'sides'>>,
  printers: readonly PrinterRoutingCandidate[]
): boolean {
  return items.some(
    (item) =>
      resolvePrinterForJob({
        colorMode: item.colorMode === 'color' ? 'color' : 'bw',
        paperSize: item.paperSize,
        sides: item.sides,
        printers,
      }).allowed
  );
}

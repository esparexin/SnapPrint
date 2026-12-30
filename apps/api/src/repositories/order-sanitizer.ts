import {
  OrderAuditEvent,
  OrderPaymentStatus,
  OrderRecord,
  OrderRecordSchema,
  OrderStatus,
  PagesPerSheetSchema,
  PaperSize,
  PaperSizeSchema,
  PricingTierBreakdown,
  PricingTierBreakdownSchema,
  ColorMode,
  PrintSides,
  PrintOrientation,
  PrintScaling,
  QuoteItemBreakdown,
  SmartPaperLayoutSnapshotSchema,
} from '@snapprint/contracts';
import { OrderDocument } from './order.repository.js';

export function buildOrderSearchFilter(
  studioId: string,
  status?: string,
  search?: string,
  openStatuses?: readonly string[]
): Record<string, unknown> {
  const filter: Record<string, unknown> = { studioId };
  if (status) filter.status = status === 'open' && openStatuses ? { $in: openStatuses } : status;
  if (search?.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    filter.$or = [{ orderNumber: regex }, { 'items.filename': regex }, { customerName: regex }];
  }
  return filter;
}

const VALID_STATUSES: Set<OrderStatus> = new Set([
  'submitted',
  'processing',
  'ready',
  'completed',
  'cancelled',
]);

const VALID_PAYMENT_STATUSES: Set<OrderPaymentStatus> = new Set([
  'UNPAID',
  'PARTIALLY_PAID',
  'PAID',
  'PAYMENT_FAILED',
  'REFUNDED',
]);

function toIsoString(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString();
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

function sanitizeOrderItem(raw: unknown): QuoteItemBreakdown | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;

  const copies = Math.max(1, Math.floor(Number(item.copies) || 1));
  const docPages = Math.max(1, Math.floor(Number(item.documentPageCount) || 1));
  const selPages = Math.max(1, Math.floor(Number(item.selectedPagesCount) || docPages));
  const sheets = Math.max(1, Math.floor(Number(item.sheetsCount) || 1));
  const unitPrice = Math.max(0, Math.floor(Number(item.unitPriceMinor) || 0));
  const rawSubtotal =
    item.subtotalMinor !== null && item.subtotalMinor !== undefined
      ? Number(item.subtotalMinor)
      : NaN;
  const subtotal = Math.max(
    0,
    Math.floor(Number.isFinite(rawSubtotal) ? rawSubtotal : unitPrice * sheets)
  );

  const colorModes: ColorMode[] = ['black_and_white', 'color'];
  const sides: PrintSides[] = ['single_sided', 'double_sided'];
  const orientations: PrintOrientation[] = ['portrait', 'landscape', 'auto'];
  const scalings: PrintScaling[] = ['fit_to_page', 'shrink_to_fit', 'actual_size'];
  const parsedSize = PaperSizeSchema.safeParse(item.paperSize);
  const parsedPagesPerSheet = PagesPerSheetSchema.safeParse(item.pagesPerSheet);

  return {
    itemId:
      typeof item.itemId === 'string' && item.itemId.length >= 1 && item.itemId.length <= 128
        ? item.itemId
        : undefined,
    assetId: typeof item.assetId === 'string' ? item.assetId : 'unknown_asset_id',
    filename: typeof item.filename === 'string' && item.filename ? item.filename : 'document.pdf',
    paperSize: parsedSize.success ? (parsedSize.data as PaperSize) : 'A4',
    colorMode: colorModes.includes(item.colorMode as ColorMode)
      ? (item.colorMode as ColorMode)
      : 'black_and_white',
    sides: sides.includes(item.sides as PrintSides) ? (item.sides as PrintSides) : 'single_sided',
    orientation: orientations.includes(item.orientation as PrintOrientation)
      ? (item.orientation as PrintOrientation)
      : 'portrait',
    scaling: scalings.includes(item.scaling as PrintScaling)
      ? (item.scaling as PrintScaling)
      : 'fit_to_page',
    pageSelection: typeof item.pageSelection === 'string' ? item.pageSelection : 'all',
    pagesPerSheet: parsedPagesPerSheet.success ? parsedPagesPerSheet.data : undefined,
    copies,
    documentPageCount: docPages,
    selectedPagesCount: selPages,
    sheetsCount: sheets,
    unitPriceMinor: unitPrice,
    subtotalMinor: subtotal,
    printerId: typeof item.printerId === 'string' ? item.printerId : undefined,
    printerName: typeof item.printerName === 'string' ? item.printerName : undefined,
    paperSizeLabel: typeof item.paperSizeLabel === 'string' ? item.paperSizeLabel : undefined,
    smartPaperLayoutHash:
      typeof item.smartPaperLayoutHash === 'string' ? item.smartPaperLayoutHash : undefined,
    outputHashSha256:
      typeof item.outputHashSha256 === 'string' && /^[a-f0-9]{64}$/.test(item.outputHashSha256)
        ? item.outputHashSha256
        : undefined,
    uploadedAt: typeof item.uploadedAt === 'string' ? item.uploadedAt : undefined,
    expiresAt: typeof item.expiresAt === 'string' ? item.expiresAt : undefined,
    deletionStatus:
      item.deletionStatus === 'active' ||
      item.deletionStatus === 'deletion_pending' ||
      item.deletionStatus === 'deleted'
        ? item.deletionStatus
        : undefined,
    deletionReason:
      item.deletionReason === 'retention_expired' ||
      item.deletionReason === 'manual_operator_delete' ||
      item.deletionReason === 'customer_session_delete'
        ? item.deletionReason
        : undefined,
    isDeleted: typeof item.isDeleted === 'boolean' ? item.isDeleted : undefined,
    deletedAt: typeof item.deletedAt === 'string' ? item.deletedAt : undefined,
  };
}

function sanitizeAuditEvent(raw: unknown): OrderAuditEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const evt = raw as Record<string, unknown>;

  const fromStatus: OrderStatus = VALID_STATUSES.has(evt.fromStatus as OrderStatus)
    ? (evt.fromStatus as OrderStatus)
    : 'submitted';
  const toStatus: OrderStatus = VALID_STATUSES.has(evt.toStatus as OrderStatus)
    ? (evt.toStatus as OrderStatus)
    : 'submitted';

  return {
    eventId: typeof evt.eventId === 'string' && evt.eventId ? evt.eventId : `evt_${Date.now()}`,
    fromStatus,
    toStatus,
    operatorUserId: typeof evt.operatorUserId === 'string' ? evt.operatorUserId : undefined,
    operatorName: typeof evt.operatorName === 'string' ? evt.operatorName : undefined,
    timestamp: toIsoString(evt.timestamp),
    reason: typeof evt.reason === 'string' ? evt.reason : undefined,
    action: typeof evt.action === 'string' ? evt.action : undefined,
    assetId: typeof evt.assetId === 'string' ? evt.assetId : undefined,
  };
}

export function sanitizeOrderDocument(doc: OrderDocument): OrderRecord {
  const sanitizedItems: QuoteItemBreakdown[] = Array.isArray(doc.items)
    ? doc.items.map(sanitizeOrderItem).filter((i): i is QuoteItemBreakdown => i !== null)
    : [];

  const rawOrderId =
    typeof doc.orderId === 'string' && doc.orderId.length >= 16
      ? doc.orderId
      : `ord_${Date.now()}_fallback00`;

  const rawOrderNumber =
    typeof doc.orderNumber === 'string' && doc.orderNumber.length >= 3
      ? doc.orderNumber
      : 'ORD-000';

  const rawSessionId =
    typeof doc.sessionId === 'string' && doc.sessionId.length >= 16
      ? doc.sessionId
      : 'session_legacy_fallback00';

  const rawIdempotencyKey =
    typeof doc.idempotencyKey === 'string' && doc.idempotencyKey.length >= 8
      ? doc.idempotencyKey
      : `idemp_${Date.now()}`;

  const status: OrderStatus = VALID_STATUSES.has(doc.status) ? doc.status : 'submitted';
  const paymentStatus: OrderPaymentStatus = VALID_PAYMENT_STATUSES.has(
    doc.paymentStatus as OrderPaymentStatus
  )
    ? (doc.paymentStatus as OrderPaymentStatus)
    : 'UNPAID';

  const totalSheets =
    typeof doc.totalSheets === 'number' && doc.totalSheets >= 0
      ? doc.totalSheets
      : sanitizedItems.reduce((acc, i) => acc + i.sheetsCount, 0);

  const totalAmountMinor =
    typeof doc.totalAmountMinor === 'number' && doc.totalAmountMinor >= 0
      ? doc.totalAmountMinor
      : sanitizedItems.reduce((acc, i) => acc + i.subtotalMinor, 0);

  const events: OrderAuditEvent[] = Array.isArray(doc.events)
    ? doc.events.map(sanitizeAuditEvent).filter((e): e is OrderAuditEvent => e !== null)
    : [];

  const parsedLayout = doc.smartPaperLayout
    ? SmartPaperLayoutSnapshotSchema.safeParse(doc.smartPaperLayout)
    : undefined;
  const parsedPricingBreakdown: PricingTierBreakdown[] | undefined = Array.isArray(
    doc.pricingBreakdown
  )
    ? doc.pricingBreakdown
        .map((tier) => PricingTierBreakdownSchema.safeParse(tier))
        .filter((r): r is { success: true; data: PricingTierBreakdown } => r.success)
        .map((r) => r.data)
    : undefined;

  return OrderRecordSchema.parse({
    orderId: rawOrderId,
    orderNumber: rawOrderNumber,
    studioId: doc.studioId,
    sessionId: rawSessionId,
    idempotencyKey: rawIdempotencyKey,
    customerName: doc.customerName || undefined,
    customerPhone: doc.customerPhone || undefined,
    notes: doc.notes || undefined,
    items: sanitizedItems,
    totalSheets,
    totalAmountMinor,
    currency: 'INR',
    status,
    paidAmountMinor: typeof doc.paidAmountMinor === 'number' ? doc.paidAmountMinor : 0,
    paymentStatus,
    ...(parsedPricingBreakdown && parsedPricingBreakdown.length > 0
      ? { pricingBreakdown: parsedPricingBreakdown }
      : {}),
    smartPaperLayout: parsedLayout?.success ? parsedLayout.data : undefined,
    events,
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  });
}

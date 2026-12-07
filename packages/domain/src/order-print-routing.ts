import type {
  PaperSize,
  PrintJobPaperSizeMeta,
  PrintOrientation,
  PrintScaling,
} from '@snapprint/contracts';
import { PrinterRoutingCandidate, resolvePrinterForJob } from './printer-routing.js';

export interface OrderItemForPrintRouting {
  assetId: string;
  filename: string;
  paperSize: PaperSize;
  paperSizeMeta?: PrintJobPaperSizeMeta;
  colorMode: 'black_and_white' | 'color' | 'bw';
  sides: 'single_sided' | 'double_sided' | 'single' | 'double';
  orientation?: PrintOrientation;
  scaling?: PrintScaling;
  isPrecomposedOutput?: boolean;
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
  orientation?: PrintOrientation;
  scaling?: PrintScaling;
  isPrecomposedOutput?: boolean;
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
    const item = order.items[i]!;
    const normalizedColorMode: 'bw' | 'color' = item.colorMode === 'color' ? 'color' : 'bw';
    const normalizedSides: 'single' | 'double' =
      item.sides === 'double_sided' || item.sides === 'double' ? 'double' : 'single';
    const pageRange =
      item.pageSelection && item.pageSelection !== 'all' ? item.pageSelection : undefined;

    const routeResult = resolvePrinterForJob({
      colorMode: normalizedColorMode,
      paperSize: item.paperSize,
      sides: normalizedSides,
      scaling: item.scaling,
      orientation: item.orientation,
      isPrecomposedOutput: item.isPrecomposedOutput,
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
      ...(item.orientation ? { orientation: item.orientation } : {}),
      ...(item.scaling ? { scaling: item.scaling } : {}),
      ...(item.isPrecomposedOutput ? { isPrecomposedOutput: true } : {}),
      copies: Math.max(1, item.copies || 1),
      filename: item.filename,
      pageRange,
      status: 'pending',
      createdAt: nowIso,
    });
  }

  return { success: failures.length === 0, jobs, failures };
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

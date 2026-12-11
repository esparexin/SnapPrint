import {
  OrderRecord,
  QuoteResponse,
  SmartPaperLayout,
  SmartPaperLayoutSchema,
} from '@snapprint/contracts';
import { resolveSmartPaperOutputGroups } from './smart-paper-output-groups.js';
import { calculateSmartPaperLayoutPricing } from './smart-paper-pricing.js';

export const SMART_PAPER_LAYOUT_CONFIRMATION_ERROR =
  'Unable to confirm your print layout. Please try again.';

function hasMatchingSmartPaperAck(
  submittedLayout: SmartPaperLayout,
  ack: { layout: SmartPaperLayout; layoutHash: string } | undefined,
  items: readonly { sheetsCount: number; copies: number; smartPaperLayoutHash?: string }[],
  totalSheets: number
): boolean {
  if (!ack || !/^[a-f0-9]{64}$/.test(ack.layoutHash)) return false;
  const parsedSubmitted = SmartPaperLayoutSchema.safeParse(submittedLayout);
  const parsedAck = SmartPaperLayoutSchema.safeParse(ack.layout);
  if (!parsedSubmitted.success || !parsedAck.success) return false;
  if (JSON.stringify(parsedAck.data) !== JSON.stringify(parsedSubmitted.data)) return false;

  const pricing = calculateSmartPaperLayoutPricing(parsedSubmitted.data);
  const groups = resolveSmartPaperOutputGroups(parsedSubmitted.data);
  const expectedCopies = Math.max(1, Math.min(100, parsedSubmitted.data.copies));
  const layoutItems = items.filter((item) => item.smartPaperLayoutHash !== undefined);
  if (layoutItems.length !== expectedCopies * groups.length) return false;
  if (layoutItems.some((item) => item.smartPaperLayoutHash !== ack.layoutHash)) return false;
  if (
    layoutItems.reduce((sum, item) => sum + item.sheetsCount * item.copies, 0) !==
    pricing.totalSheets
  ) {
    return false;
  }
  const combinedTotalSheets = items.reduce((sum, item) => sum + item.sheetsCount * item.copies, 0);
  return totalSheets === combinedTotalSheets;
}

export function isCompatibleSmartPaperQuote(
  submittedLayout: SmartPaperLayout,
  quote: QuoteResponse
): boolean {
  return hasMatchingSmartPaperAck(
    submittedLayout,
    quote.smartPaperLayout,
    quote.items,
    quote.totalSheets
  );
}

export function isCompatibleSmartPaperOrder(
  submittedLayout: SmartPaperLayout,
  order: OrderRecord
): boolean {
  return hasMatchingSmartPaperAck(
    submittedLayout,
    order.smartPaperLayout,
    order.items,
    order.totalSheets
  );
}

import { useEffect, useState } from 'react';
import {
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  calculateOrderTotalSheets,
  calculateSmartPaperLayoutPricing,
  evaluateOrderPrintLimit,
} from '@snapprint/domain';

export function useOrderPrintLimit(
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number> | undefined,
  quoteTotalSheets: number | undefined,
  capabilities: StudioPublicCapabilities | undefined,
  smartPaperLayout?: SmartPaperLayout
) {
  const [dismissed, setDismissed] = useState(false);

  const spIds = new Set(smartPaperLayout?.sources.map((s) => s.assetId));
  const normalConfigs = smartPaperLayout ? configs.filter((c) => !spIds.has(c.assetId)) : configs;
  const normalSheets =
    normalConfigs.length > 0
      ? (calculateOrderTotalSheets(
          normalConfigs.map((c) => ({ config: c, documentPageCount: pageCounts?.[c.assetId] ?? 1 }))
        ) ?? 0)
      : 0;
  const computedSheets =
    (smartPaperLayout ? calculateSmartPaperLayoutPricing(smartPaperLayout).totalSheets : 0) +
    normalSheets;

  const limitEval = evaluateOrderPrintLimit(quoteTotalSheets ?? computedSheets ?? 0, capabilities);
  const isOverLimit = !limitEval.allowed && limitEval.limit !== undefined;

  useEffect(() => {
    if (!isOverLimit) setDismissed(false);
  }, [isOverLimit]);

  return {
    limit: limitEval.limit,
    isOverLimit,
    showNotice: isOverLimit && !dismissed,
    limitMessage:
      isOverLimit && limitEval.limit !== undefined
        ? `Reduce order to ${limitEval.limit} ${limitEval.limit === 1 ? 'sheet' : 'sheets'} or fewer to submit.`
        : undefined,
    dismissNotice: () => setDismissed(true),
    reopenNotice: () => setDismissed(false),
  };
}

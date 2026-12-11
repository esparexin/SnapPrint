'use client';

import { useState } from 'react';
import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { updateSmartPaperSettings } from '@snapprint/domain';
import type { useSmartPaperWorkflow } from './use-smart-paper-workflow';

export function useSmartPaperSettings(
  workflow: Pick<
    ReturnType<typeof useSmartPaperWorkflow>,
    'smartPaperLayout' | 'saveLayout' | 'resetSmartPaper'
  >,
  configs: readonly DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  updateConfig: (assetId: string, updated: DocumentPrintConfig) => void,
  customPaperSizes?: readonly CustomPaperSizeSummary[]
) {
  const { smartPaperLayout, saveLayout, resetSmartPaper } = workflow;
  const [pendingReset, setPendingReset] = useState<{
    layout: SmartPaperLayout;
    updated: DocumentPrintConfig;
    reason: string;
  } | null>(null);
  const reset = pendingReset?.layout === smartPaperLayout ? pendingReset : null;
  return {
    onUpdateConfig: (assetId: string, updated: DocumentPrintConfig) => {
      const current = configs.find((c) => c.assetId === assetId);
      if (!current || !smartPaperLayout?.sources.some((s) => s.assetId === assetId)) {
        updateConfig(assetId, updated);
        return;
      }
      const result = updateSmartPaperSettings(
        smartPaperLayout,
        current,
        updated,
        pageCounts,
        customPaperSizes
      );
      if ('reason' in result) {
        setPendingReset({ layout: smartPaperLayout, updated, reason: result.reason });
        return;
      }
      saveLayout(
        result.layout,
        updated.orientation === current.orientation
          ? undefined
          : {
              assetIds: result.groupAssetIds,
              orientation: updated.orientation,
            }
      );
    },
    resetConfirmation: reset && {
      reason: reset.reason,
      onClose: () => setPendingReset(null),
      onConfirm: () => {
        setPendingReset(null);
        resetSmartPaper();
        updateConfig(reset.updated.assetId, reset.updated);
      },
    },
  };
}

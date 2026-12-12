'use client';

import { useState, type RefObject } from 'react';
import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  PrintOrientation,
  SmartPaperLayout,
} from '@snapprint/contracts';
import {
  refitSmartPaperGroup,
  resolveEffectiveOrientation,
  updateSmartPaperSettings,
  type SmartPaperResolvedOutputGroup,
} from '@snapprint/domain';

export function useSmartPaperOrientation(
  layout: SmartPaperLayout | null,
  group: SmartPaperResolvedOutputGroup | undefined,
  controls: {
    configs: DocumentPrintConfig[];
    manualEditRef: RefObject<boolean>;
    setLayout: (next: SmartPaperLayout) => void;
    setError: (message: string | null) => void;
    pageCounts: Record<string, number>;
    customPaperSizes?: readonly CustomPaperSizeSummary[];
  }
) {
  const { configs, manualEditRef, setLayout, setError, pageCounts, customPaperSizes } = controls;
  const [pending, setPending] = useState<{
    layout: SmartPaperLayout;
    next: SmartPaperLayout;
  } | null>(null);
  const confirmation = pending?.layout === layout ? pending : null;
  const apply = (next: SmartPaperLayout) => {
    manualEditRef.current = true;
    setLayout(next);
    setError(null);
  };
  const disabled = group?.paperWidthMm === group?.paperHeightMm;
  const value =
    group && resolveEffectiveOrientation('auto', group.paperWidthMm, group.paperHeightMm);

  return {
    orientation: group &&
      value && {
        value,
        disabled,
        onChange: (orientation: PrintOrientation) => {
          if (!layout || disabled || orientation === 'auto' || orientation === value) return;
          const source = layout.sources.find((entry) =>
            group.sourceAssetIds.includes(entry.assetId)
          );
          const config = configs.find((entry) => entry.assetId === source?.assetId);
          if (!source || !config) return;
          const current = {
            ...config,
            orientation: value,
            paperSize: group.paperSize,
            colorMode: group.colorMode,
            sides: group.sides,
            copies: source.copies,
            pageSelection: source.pageSelection,
          };
          const result = updateSmartPaperSettings(
            layout,
            current,
            { ...current, orientation },
            pageCounts,
            customPaperSizes
          );
          if ('layout' in result) {
            apply(result.layout);
            return;
          }
          const next =
            result.outOfBoundsLayout &&
            refitSmartPaperGroup(result.outOfBoundsLayout, group.groupId, pageCounts);
          if (next) setPending({ layout, next });
          else
            setError(
              result.outOfBoundsLayout
                ? 'Rearrange the fixed-size cards before changing print orientation.'
                : result.reason
            );
        },
      },
    orientationConfirmation: confirmation && {
      title: 'Change print orientation?',
      message: 'Some photos fall outside the new paper size. Refitting may move or resize them.',
      confirmLabel: 'Change and refit',
      onClose: () => setPending(null),
      onConfirm: () => {
        setPending(null);
        apply(confirmation.next);
      },
    },
  };
}

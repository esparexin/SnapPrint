'use client';

import { useMemo, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
  STANDARD_PAPER_CATALOGUE,
} from '@snapprint/contracts';
import { convertLengthToMillimetres, validateSmartPaperLayout } from '@snapprint/domain';
import { buildSmartPaperLayout } from './smart-paper-layout-builder';

export function useSmartPaperAdjustment(
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  customPaperSizes?: readonly CustomPaperSizeSummary[]
) {
  const firstConfig = configs[0];
  const paper = useMemo(() => {
    if (!firstConfig) return undefined;
    const standard = STANDARD_PAPER_CATALOGUE.find((size) => size.id === firstConfig.paperSize);
    if (standard) {
      return { name: standard.name, widthMm: standard.widthMm, heightMm: standard.heightMm };
    }
    const custom = customPaperSizes?.find((size) => size.id === firstConfig.paperSize);
    if (!custom) return undefined;
    return {
      name: custom.name,
      widthMm: convertLengthToMillimetres(custom.width, custom.unit),
      heightMm: convertLengthToMillimetres(custom.height, custom.unit),
    };
  }, [firstConfig, customPaperSizes]);
  const [sourceDimensions, setSourceDimensions] = useState<
    Record<string, { widthMm: string; heightMm: string }>
  >({});
  const [layout, setLayout] = useState<SmartPaperLayout | null>(null);
  const [error, setError] = useState<string | null>(null);

  function generateLayout() {
    if (!firstConfig || !paper) {
      setError('The selected paper dimensions are unavailable.');
      return;
    }
    try {
      setLayout(
        buildSmartPaperLayout(configs, pageCounts, sourceDimensions, paper, customPaperSizes)
      );
      setError(null);
    } catch (cause) {
      setLayout(null);
      setError(cause instanceof Error ? cause.message : 'Unable to arrange this layout.');
    }
  }

  function confirmLayout(): SmartPaperLayout | null {
    if (!layout) return null;
    const validation = validateSmartPaperLayout(
      layout,
      new Map(configs.map((config) => [config.assetId, pageCounts[config.assetId] ?? 1]))
    );
    if (!validation.valid) {
      setError(validation.errors[0]?.message ?? 'Invalid layout.');
      return null;
    }
    return validation.layout;
  }

  function updatePlacement(index: number, patch: Partial<SmartPaperLayout['placements'][number]>) {
    setLayout((current) =>
      current
        ? {
            ...current,
            placements: current.placements.map((placement, placementIndex) =>
              placementIndex === index ? { ...placement, ...patch } : placement
            ),
          }
        : current
    );
  }

  function setSourceDimension(assetId: string, dimension: 'widthMm' | 'heightMm', value: string) {
    setSourceDimensions((current) => ({
      ...current,
      [assetId]: { ...current[assetId], [dimension]: value },
    }));
  }

  return {
    paper,
    sourceDimensions,
    setSourceDimension,
    layout,
    error,
    generateLayout,
    updatePlacement,
    confirmLayout,
  };
}

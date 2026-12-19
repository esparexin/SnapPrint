'use client';

import { useState } from 'react';
import {
  CustomPaperUnit,
  PosterOrientation,
  PosterSheetTarget,
  PosterThemeId,
} from '@snapprint/contracts';
import {
  computePosterLayoutModel,
  DEFAULT_POSTER_ORIENTATION,
  DEFAULT_POSTER_PAPER_ID,
  DEFAULT_POSTER_THEME_ID,
  getAvailablePosterSheetTargets,
  getPosterTheme,
  planPosterSheetTiling,
} from '@snapprint/domain';
import { downloadPosterPdf } from '../../src/qr-poster-pdf';

export function useStudioQrPoster(shopName: string) {
  const [paperId, setPaperId] = useState<string>(DEFAULT_POSTER_PAPER_ID);
  const [orientation, setOrientation] = useState<PosterOrientation>(DEFAULT_POSTER_ORIENTATION);
  const [themeId, setThemeId] = useState<PosterThemeId>(DEFAULT_POSTER_THEME_ID);
  const [sheetTarget, setSheetTarget] = useState<PosterSheetTarget>('single');
  const [customWidth, setCustomWidth] = useState<string>('210');
  const [customHeight, setCustomHeight] = useState<string>('297');
  const [customUnit, setCustomUnit] = useState<CustomPaperUnit>('mm');
  const [pdfDownloading, setPdfDownloading] = useState(false);

  const model = computePosterLayoutModel({
    paperId,
    orientation,
    shopName,
    custom:
      paperId === 'custom'
        ? { width: Number(customWidth), height: Number(customHeight), unit: customUnit }
        : undefined,
  });

  const theme = getPosterTheme(themeId);
  const sheetOptions = getAvailablePosterSheetTargets(model.sheetWidthMm, model.sheetHeightMm);
  const effectiveSheetTarget: PosterSheetTarget = sheetOptions.some((o) => o.target === sheetTarget)
    ? sheetTarget
    : 'single';

  const tiling = planPosterSheetTiling({
    target: effectiveSheetTarget,
    tileWidthMm: model.sheetWidthMm,
    tileHeightMm: model.sheetHeightMm,
  });

  const handlePaperIdChange = (nextId: string) => {
    setPaperId(nextId);
    setSheetTarget('single');
  };

  const exportPdf = async (slug: string, canonicalUrl: string, onError: (msg: string) => void) => {
    if (!model.isValid || !canonicalUrl || !slug || pdfDownloading) return;
    setPdfDownloading(true);
    try {
      await downloadPosterPdf(slug, { model, tiling, theme, canonicalUrl });
    } catch {
      onError('Failed to generate poster PDF.');
    } finally {
      setPdfDownloading(false);
    }
  };

  return {
    paperId,
    orientation,
    themeId,
    sheetTarget: effectiveSheetTarget,
    sheetOptions,
    customWidth,
    customHeight,
    customUnit,
    model,
    tiling,
    theme,
    pdfDownloading,
    exportPdf,
    setPaperId: handlePaperIdChange,
    setOrientation,
    setThemeId,
    setSheetTarget,
    setCustomWidth,
    setCustomHeight,
    setCustomUnit,
  };
}

'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CustomPaperSizeSummary, SmartPaperLayout } from '@snapprint/contracts';
import { getEffectivePlacementDimensions } from '@snapprint/domain';
import * as previewHelpers from '../../src/print-preview-helpers';
import type { UploadedDocInfo } from '../s/[slug]/document-print-workflow-helpers';
import { getRotatedPlacementInnerStyle } from '../s/[slug]/smart-paper-gesture-helpers';
import {
  resolveSmartPaperPreviewGroup,
  resolveTilePreview,
} from '../s/[slug]/smart-paper-sheet-labels';
import { getCropPreviewBoxStyle } from '../s/[slug]/smart-paper-ui-helpers';
import { buildVisiblePdfRequests, usePdfPagePreviews } from '../s/[slug]/use-pdf-page-previews';
import type { PreviewPageMeta } from './print-preview-surface';

interface Props {
  layout: SmartPaperLayout;
  assetId: string;
  docs: UploadedDocInfo[];
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  jumpToPageRef?: React.MutableRefObject<((nextIdx: number) => void) | null>;
  onPageMetaChange?: (meta: PreviewPageMeta) => void;
}

export function SmartPaperPreviewSurface({
  layout,
  assetId,
  docs,
  customPaperSizes,
  jumpToPageRef,
  onPageMetaChange,
}: Props) {
  const resolved = useMemo(
    () => resolveSmartPaperPreviewGroup(layout, assetId, docs, customPaperSizes),
    [layout, assetId, docs, customPaperSizes]
  );
  const faces = resolved?.faces ?? [];
  const facePlacements = resolved?.facePlacements ?? [];
  const allVisible = useMemo(() => facePlacements.flat(), [facePlacements]);
  const pdfPreviews = usePdfPagePreviews(
    useMemo(() => buildVisiblePdfRequests(allVisible, docs), [allVisible, docs])
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const sheetRefs = useRef<Array<HTMLDivElement | null>>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const safeIndex = Math.min(activeIndex, Math.max(0, faces.length - 1));
  const pageNumbers = useMemo(() => faces.map((_, i) => i + 1), [faces]);

  useEffect(() => {
    const idx = facePlacements.findIndex((vis) => vis.some((v) => v.p.assetId === assetId));
    setActiveIndex(idx >= 0 ? idx : 0);
  }, [assetId, facePlacements]);

  useEffect(() => {
    if (faces.length > 0 && onPageMetaChange)
      onPageMetaChange({ activeIndex: safeIndex, selectedPages: pageNumbers, isPdf: false });
  }, [faces.length, onPageMetaChange, safeIndex, pageNumbers]);

  if (!resolved || faces.length === 0) return null;
  const { group } = resolved;
  if (jumpToPageRef) {
    jumpToPageRef.current = (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(faces.length - 1, nextIdx));
      setActiveIndex(clamped);
      sheetRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
  }
  const isGrayscale = group.colorMode === 'black_and_white';
  const modeLabel = isGrayscale ? 'Black & White' : 'Colour';
  const sheetStyle: React.CSSProperties = {
    ...previewHelpers.getPreviewSheetFrameStyle(group.paperWidthMm, group.paperHeightMm),
    padding: 0,
    display: 'block',
  };
  const scrollCls =
    faces.length <= 1 ? 'sf-preview-scroll sf-preview-scroll--single' : 'sf-preview-scroll';

  return (
    <div className="sf-preview-surface">
      <div
        ref={scrollRef}
        onScroll={() => {
          const el = scrollRef.current;
          if (!el || faces.length <= 1) return;
          const tops = faces.map((_, i) => sheetRefs.current[i]?.offsetTop ?? null);
          const fn = previewHelpers.findClosestVisiblePageIndex;
          setActiveIndex(fn(el.scrollTop, el.clientHeight, el.offsetTop, tops));
        }}
        className={scrollCls}
      >
        {faces.map((face, idx) => (
          <div
            key={`${face.groupId}:${face.sheetNumber}:${face.side}`}
            ref={(el) => void (sheetRefs.current[idx] = el)}
            className="sf-preview-sheet"
            style={sheetStyle}
          >
            {(facePlacements[idx] ?? []).map(({ p, index }) => {
              const dim = getEffectivePlacementDimensions(p);
              const tile = resolveTilePreview(p, docs, pdfPreviews.pages);
              const boxStyle: React.CSSProperties = {
                position: 'absolute',
                left: `${(p.xMm / group.paperWidthMm) * 100}%`,
                top: `${(p.yMm / group.paperHeightMm) * 100}%`,
                width: `${(dim.widthMm / group.paperWidthMm) * 100}%`,
                height: `${(dim.heightMm / group.paperHeightMm) * 100}%`,
                overflow: 'hidden',
              };
              const imgStyle: React.CSSProperties = {
                ...getCropPreviewBoxStyle(p.crop),
                ...(p.crop ? { maxWidth: 'none', maxHeight: 'none' } : { objectFit: 'contain' }),
                filter: isGrayscale ? 'grayscale(100%)' : 'none',
              };
              return (
                <div key={`${p.assetId}:${p.pageNumber}:${index}`} style={boxStyle}>
                  {tile.imgSrc ? (
                    <div style={getRotatedPlacementInnerStyle(p)}>
                      <img
                        src={tile.imgSrc}
                        alt={`${tile.filename} page ${p.pageNumber}`}
                        style={imgStyle}
                      />
                    </div>
                  ) : (
                    <span className="sf-placement-fallback">
                      {tile.filename} · p.{p.pageNumber}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="sf-preview-caption">
        Visual Print Preview approximates paper framing and {modeLabel} output. Actual printer
        margins may vary slightly.
      </div>
    </div>
  );
}

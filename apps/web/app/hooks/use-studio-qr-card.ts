'use client';

import { useEffect, useState } from 'react';
import { buildPermanentStudioUrl } from '@snapprint/domain';
import {
  DEFAULT_QR_STAND_SIZE,
  QrStandSizeId,
  getQrStandPreset,
  resolveQrUnavailableReason,
} from '../../src/qr-stand-card';
import * as qrExport from '../../src/qr-stand-export';
import { useStudioQrPoster } from './use-studio-qr-poster';

export interface StudioQrTarget {
  id: string;
  slug?: string;
  name?: string;
}

export function useStudioQrCard(studio: StudioQrTarget) {
  const initSlug = studio.slug?.trim() || '';
  const initName = studio.name?.trim() || '';
  const [selectedSize, setSelectedSize] = useState<QrStandSizeId>(DEFAULT_QR_STAND_SIZE);
  const [meta, setMeta] = useState<qrExport.StudioMetaResult>({
    slug: initSlug,
    name: initName,
    loading: !initSlug || !initName,
    error: null,
  });
  const [artwork, setArtwork] = useState({ svg: '', png: '' });
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const poster = useStudioQrPoster(meta.name);

  useEffect(() => setMounted(true), []);
  useEffect(
    () => qrExport.loadStudioQrMetadata(studio, setMeta),
    [studio.id, studio.slug, studio.name]
  );

  const canonicalUrl = meta.slug
    ? buildPermanentStudioUrl(qrExport.resolveQrBaseUrl(), meta.slug)
    : '';
  const preset = getQrStandPreset(selectedSize);
  const canPrintCard = Boolean(canonicalUrl && artwork.svg && meta.name && poster.model.isValid);

  useEffect(() => {
    if (!canonicalUrl) return void setArtwork({ svg: '', png: '' });
    let active = true;
    setQrError(null);
    qrExport
      .generateStudioQrArtwork(canonicalUrl)
      .then((next) => active && setArtwork(next))
      .catch(() => {
        if (!active) return;
        setArtwork({ svg: '', png: '' });
        setQrError('Failed to generate QR artwork. Please try again.');
      });
    return () => void (active = false);
  }, [canonicalUrl]);

  useEffect(
    () =>
      qrExport.syncPrintPageStyle(
        canPrintCard,
        poster.tiling.sheetWidthMm,
        poster.tiling.sheetHeightMm
      ),
    [canPrintCard, poster.tiling.sheetWidthMm, poster.tiling.sheetHeightMm]
  );

  const runSync = (fn: () => void, fallbackMessage: string) => {
    setActionError(null);
    try {
      fn();
    } catch {
      setActionError(fallbackMessage);
    }
  };

  return {
    selectedSize,
    setSelectedSize,
    preset,
    poster,
    resolvedName: meta.name,
    canonicalUrl,
    svgMarkup: artwork.svg,
    pngDataUrl: artwork.png,
    canPrintCard,
    studioLoading: meta.loading,
    unavailableReason: resolveQrUnavailableReason({
      studioError: meta.error,
      qrError,
      studioLoading: meta.loading,
      resolvedSlug: meta.slug,
      resolvedName: meta.name,
    }),
    copied,
    pdfDownloading: poster.pdfDownloading,
    actionError,
    setActionError,
    mounted,
    handleCopy: async () => {
      setActionError(null);
      try {
        const ok = await qrExport.copyTextToClipboard(canonicalUrl);
        if (!ok) return setActionError('Unable to copy studio URL in this browser.');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        setActionError('Failed to copy studio URL.');
      }
    },
    handleDownloadQr: (ext: 'svg' | 'png') => {
      const content = ext === 'svg' ? artwork.svg : artwork.png;
      if (content && meta.slug) {
        runSync(
          () => qrExport.downloadStandaloneQr(content, meta.slug, ext),
          `Failed to download QR ${ext.toUpperCase()}.`
        );
      }
    },
    handleDownloadCardSvg: async () => {
      if (!canPrintCard || !meta.slug) return;
      setActionError(null);
      try {
        await qrExport.downloadBrandedStandCardSvg(preset, meta.name, meta.slug, artwork.svg);
      } catch {
        setActionError('Failed to download branded stand card SVG.');
      }
    },
    handleDownloadPosterPdf: async () => {
      setActionError(null);
      await poster.exportPdf(meta.slug, canonicalUrl, setActionError);
    },
    handlePrint: () =>
      canPrintCard ? runSync(() => window.print(), 'Unable to open print preview.') : undefined,
  };
}

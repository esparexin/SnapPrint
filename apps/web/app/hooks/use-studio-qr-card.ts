'use client';

import { useEffect, useState } from 'react';
import { buildPermanentStudioUrl } from '@snapprint/domain';
import {
  DEFAULT_QR_STAND_SIZE,
  QrStandSizeId,
  getQrStandPreset,
  resolveQrUnavailableReason,
} from '../../src/qr-stand-card';
import {
  StudioMetaResult,
  downloadBrandedStandCardSvg,
  downloadStandaloneQr,
  generateStudioQrArtwork,
  loadStudioQrMetadata,
  resolveQrBaseUrl,
  syncPrintPageStyle,
} from '../../src/qr-stand-export';

export interface StudioQrTarget {
  id: string;
  slug?: string;
  name?: string;
}

export function useStudioQrCard(studio: StudioQrTarget) {
  const initSlug = studio.slug?.trim() || '';
  const initName = studio.name?.trim() || '';
  const [selectedSize, setSelectedSize] = useState<QrStandSizeId>(DEFAULT_QR_STAND_SIZE);
  const [meta, setMeta] = useState<StudioMetaResult>({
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

  useEffect(() => setMounted(true), []);

  useEffect(() => loadStudioQrMetadata(studio, setMeta), [studio.id, studio.slug, studio.name]);

  const canonicalUrl = meta.slug ? buildPermanentStudioUrl(resolveQrBaseUrl(), meta.slug) : '';
  const preset = getQrStandPreset(selectedSize);
  const canPrintCard = Boolean(canonicalUrl && artwork.svg && meta.name);

  useEffect(() => {
    if (!canonicalUrl) return void setArtwork({ svg: '', png: '' });
    let active = true;
    setQrError(null);
    generateStudioQrArtwork(canonicalUrl)
      .then((next) => active && setArtwork(next))
      .catch(() => {
        if (!active) return;
        setArtwork({ svg: '', png: '' });
        setQrError('Failed to generate QR artwork. Please try again.');
      });
    return () => {
      active = false;
    };
  }, [canonicalUrl]);

  useEffect(
    () => syncPrintPageStyle(canPrintCard, preset.widthMm, preset.heightMm),
    [canPrintCard, preset.widthMm, preset.heightMm]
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
    actionError,
    mounted,
    handleCopy: () => {
      if (!canonicalUrl || !navigator.clipboard?.writeText)
        return setActionError('Unable to copy studio URL in this browser.');
      setActionError(null);
      navigator.clipboard
        .writeText(canonicalUrl)
        .then(() => (setCopied(true), setTimeout(() => setCopied(false), 2000)))
        .catch(() => setActionError('Failed to copy studio URL.'));
    },
    handleDownloadQr: (ext: 'svg' | 'png') => {
      const content = ext === 'svg' ? artwork.svg : artwork.png;
      if (content && meta.slug)
        runSync(
          () => downloadStandaloneQr(content, meta.slug, ext),
          `Failed to download QR ${ext.toUpperCase()}.`
        );
    },
    handleDownloadCardSvg: async () => {
      if (!canPrintCard || !meta.slug) return;
      setActionError(null);
      try {
        await downloadBrandedStandCardSvg(preset, meta.name, meta.slug, artwork.svg);
      } catch {
        setActionError('Failed to download branded stand card SVG.');
      }
    },
    handlePrint: () =>
      canPrintCard ? runSync(() => window.print(), 'Unable to open print preview.') : undefined,
  };
}

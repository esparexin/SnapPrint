import type { CSSProperties } from 'react';
import { PaperSize, ShopCapabilitiesConfig } from '@snapprint/contracts';
import { DEFAULT_PRINTS_ALLOWED } from '../app/components/prints-allowed-field.js';

export const getWizardContainerStyle = (inShell: boolean): CSSProperties => ({
  background: '#ffffff',
  borderRadius: inShell ? '0' : '0.75rem',
  padding: '1.25rem',
  border: inShell ? 'none' : '1px solid #e5e7eb',
  boxShadow: inShell ? 'none' : '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
  maxHeight: inShell ? 'none' : 'min(90vh, calc(100dvh - 2rem))',
  overflowY: inShell ? 'visible' : 'auto',
  display: 'flex',
  flexDirection: 'column',
  boxSizing: 'border-box',
  width: '100%',
});

export const WIZARD_PAPER_SIZES: { id: PaperSize; label: string }[] = [
  { id: 'A4', label: 'A4 (Default)' },
  { id: 'A3', label: 'A3' },
  { id: 'A5', label: 'A5' },
  { id: 'A6', label: 'A6' },
  { id: 'legal', label: 'Legal' },
  { id: 'letter', label: 'Letter' },
  { id: '4x6', label: '4×6″' },
  { id: '5x7', label: '5×7″' },
];

export function buildShopDetailsBaseline(initialValues?: {
  name?: string;
  slug?: string;
  tagline?: string;
  city?: string;
  phone?: string;
}) {
  return {
    name: initialValues?.name || '',
    slug: initialValues?.slug || '',
    tagline: initialValues?.tagline || '',
    city: initialValues?.city || '',
    phone: initialValues?.phone || '',
  };
}

export function isShopDetailsDirty(
  draft: { name: string; slug: string; tagline: string; city: string; phone: string },
  initial: { name: string; slug: string; tagline: string; city: string; phone: string }
): boolean {
  return (
    draft.name !== initial.name ||
    draft.slug !== initial.slug ||
    draft.tagline !== initial.tagline ||
    draft.city !== initial.city ||
    draft.phone !== initial.phone
  );
}

export function buildShopCapabilitiesBaseline(initialCapabilities?: ShopCapabilitiesConfig) {
  return {
    supportsColor: initialCapabilities?.supportsColor ?? true,
    supportsBw: initialCapabilities?.supportsBlackAndWhite ?? true,
    limitEnabled:
      initialCapabilities?.autoPrintMaxPages !== undefined
        ? initialCapabilities.isAutoPrintEnabled !== false
        : true,
    autoPrintMaxPages: String(initialCapabilities?.autoPrintMaxPages ?? DEFAULT_PRINTS_ALLOWED),
    paperSizes:
      initialCapabilities?.supportedPaperSizes && initialCapabilities.supportedPaperSizes.length > 0
        ? ([...initialCapabilities.supportedPaperSizes] as PaperSize[])
        : (['A4'] as PaperSize[]),
  };
}

export function isShopCapabilitiesDirty(
  draft: {
    supportsColor: boolean;
    supportsBw: boolean;
    limitEnabled: boolean;
    autoPrintMaxPages: string;
    paperSizes: readonly PaperSize[];
  },
  initial: {
    supportsColor: boolean;
    supportsBw: boolean;
    limitEnabled: boolean;
    autoPrintMaxPages: string;
    paperSizes: readonly PaperSize[];
  }
): boolean {
  const key = (l: readonly PaperSize[]) => [...l].sort().join(',');
  return (
    draft.supportsColor !== initial.supportsColor ||
    draft.supportsBw !== initial.supportsBw ||
    draft.limitEnabled !== initial.limitEnabled ||
    (draft.limitEnabled && draft.autoPrintMaxPages.trim() !== initial.autoPrintMaxPages.trim()) ||
    key(draft.paperSizes) !== key(initial.paperSizes)
  );
}

import {
  DocumentPrintConfig,
  PaperSize,
  PaperSizeSchema,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { isDocumentExpired, parsePageRange } from '@snapprint/domain';
import { UploadItem } from './photo-item-card';

export * from './document-upload-helpers';

export interface UploadedDocInfo {
  assetId: string;
  filename: string;
  pageCount: number;
  previewUrl?: string;
  mimeType?: string;
  widthPx?: number;
  heightPx?: number;
  hasReliablePhysicalSize?: boolean;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
}

export const createDefaultConfig = (
  assetId: string,
  capabilities?: StudioPublicCapabilities
): DocumentPrintConfig => {
  const first = capabilities?.supportedPaperSizes?.find(
    (s) => PaperSizeSchema.safeParse(s).success
  );
  const paperSize = (first as PaperSize) || 'A4';
  const sizeCaps = capabilities?.paperSizeCapabilities?.[paperSize];
  const colorOnly = sizeCaps
    ? !sizeCaps.supportsBw && sizeCaps.supportsColor
    : capabilities?.supportsBlackAndWhite === false && capabilities?.supportsColor === true;
  return {
    assetId,
    paperSize,
    colorMode: colorOnly ? 'color' : 'black_and_white',
    sides: 'single_sided',
    orientation: 'portrait',
    scaling: 'fit_to_page',
    pageSelection: 'all',
    copies: 1,
  };
};

export function toCompletedDocs(items: UploadItem[]): UploadedDocInfo[] {
  return items
    .filter(
      (i) =>
        i.status === 'completed' &&
        Boolean(i.assetId) &&
        !isDocumentExpired({ expiresAt: i.expiresAt })
    )
    .map((i) => ({
      assetId: i.assetId!,
      filename: i.file.name,
      pageCount: i.pageCount || 1,
      previewUrl: i.previewUrl,
      mimeType: i.file.type || undefined,
      widthPx: i.widthPx,
      heightPx: i.heightPx,
      hasReliablePhysicalSize: i.hasReliablePhysicalSize,
      physicalWidthMm: i.physicalWidthMm,
      physicalHeightMm: i.physicalHeightMm,
    }));
}

export function reconcileDocumentConfigs(
  docs: UploadedDocInfo[],
  prevConfigs: DocumentPrintConfig[],
  capabilities?: StudioPublicCapabilities
): DocumentPrintConfig[] {
  return docs.map(
    (doc) =>
      prevConfigs.find((cfg) => cfg.assetId === doc.assetId) ||
      createDefaultConfig(doc.assetId, capabilities)
  );
}

export function resolvePreviewTarget(
  docs: UploadedDocInfo[],
  configs: DocumentPrintConfig[],
  assetId: string | null
): { doc: UploadedDocInfo; config: DocumentPrintConfig } | null {
  if (!assetId) return null;
  const doc = docs.find((d) => d.assetId === assetId);
  if (!doc) return null;
  const config = configs.find((c) => c.assetId === assetId) || createDefaultConfig(assetId);
  return { doc, config };
}

export function getPageSelectionValidationError(
  configs: DocumentPrintConfig[],
  pageCounts?: Record<string, number>
): string | null {
  for (const c of configs) {
    if (!c.pageSelection.trim()) return 'Please enter a valid page selection (e.g. all or 1-5).';
    const pageCount = pageCounts?.[c.assetId];
    if (typeof pageCount === 'number' && pageCount > 0) {
      const res = parsePageRange(c.pageSelection, pageCount);
      if (!res.valid) return res.error || 'Please enter a valid page selection (e.g. all or 1-5).';
    }
  }
  return null;
}

export const DISMISS_FEEDBACK_BTN_STYLE = {
  background: 'transparent',
  border: 'none',
  color: 'inherit',
  cursor: 'pointer',
  fontWeight: 700,
  minWidth: '44px',
  minHeight: '44px',
  margin: '-8px -8px -8px 0',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
} as const;

type Spec = Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>;

export function createSmartPaperStableActions(p: {
  refs: {
    current: {
      added: Set<string>;
      spec: Spec | null;
      onCancel: (() => void) | null;
      upload: (() => void) | null;
      scope?: { slug: string; sessionId: string; hasDocs: boolean };
    };
  };
  clearTransient: () => void;
  onRemoveAsset?: (assetId: string) => void;
  setInitialAddMode: (m: 'same_page' | 'different_page' | null) => void;
  setPendingAddAssetId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditorOpen: (open: boolean) => void;
  setPreviewAssetId: (id: string | null) => void;
  setActivePageNumber: (n: number) => void;
  clearLayout: (scope?: { slug: string; sessionId: string; hasDocs: boolean }) => void;
}) {
  return {
    closeEditor: () => {
      p.refs.current.added.forEach((id) => p.onRemoveAsset?.(id));
      p.clearTransient();
    },
    prepareInEditorUpload: (spec: Spec | undefined, onCancel: () => void) => {
      p.refs.current.spec = spec ?? null;
      p.refs.current.onCancel = onCancel;
    },
    notifyPickerCancelled: () => {
      p.refs.current.spec = null;
      p.refs.current.onCancel?.();
      p.refs.current.onCancel = null;
    },
    resolvePendingAdd: (mode: 'same_page' | 'different_page') => {
      p.setInitialAddMode(mode);
      p.setPendingAddAssetId(null);
      p.setEditorOpen(true);
    },
    cancelPendingAdd: () =>
      p.setPendingAddAssetId((c) => {
        if (c) {
          p.refs.current.added.delete(c);
          p.onRemoveAsset?.(c);
        }
        return null;
      }),
    registerUploadTrigger: (fn: () => void) => {
      p.refs.current.upload = fn;
    },
    triggerUpload: () => p.refs.current.upload?.(),
    resetSmartPaper: () => {
      p.clearTransient();
      p.setPreviewAssetId(null);
      p.setPendingAddAssetId(null);
      p.setActivePageNumber(1);
      p.clearLayout(p.refs.current.scope);
    },
  };
}

import {
  DocumentPrintConfig,
  PaperSize,
  PaperSizeSchema,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  isDocumentExpired,
  isPdfDocument,
  isSupportedSmartPaperImage,
  validateExplicitPageRange,
} from '@snapprint/domain';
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
  capabilities?: StudioPublicCapabilities,
  doc?: Pick<UploadedDocInfo, 'filename' | 'mimeType' | 'pageCount'>
): DocumentPrintConfig => {
  const first = capabilities?.supportedPaperSizes?.find(
    (s) => PaperSizeSchema.safeParse(s).success
  );
  const paperSize = (first as PaperSize) || 'A4';
  const sizeCaps = capabilities?.paperSizeCapabilities?.[paperSize];
  const colorOnly = sizeCaps
    ? !sizeCaps.supportsBw && sizeCaps.supportsColor
    : capabilities?.supportsBlackAndWhite === false && capabilities?.supportsColor === true;
  const isMultiPagePdf = doc
    ? isPdfDocument(doc.filename, doc.mimeType) && doc.pageCount > 1
    : false;
  return {
    assetId,
    paperSize,
    colorMode: colorOnly ? 'color' : 'black_and_white',
    sides: 'single_sided',
    orientation: 'portrait',
    scaling: 'fit_to_page',
    pageSelection: isMultiPagePdf ? '' : 'all',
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
      createDefaultConfig(doc.assetId, capabilities, doc)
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
  const config =
    configs.find((c) => c.assetId === assetId) || createDefaultConfig(assetId, undefined, doc);
  return { doc, config };
}

export function getPageSelectionValidationError(
  configs: DocumentPrintConfig[],
  pageCounts?: Record<string, number>
): string | null {
  for (const c of configs) {
    const res = validateExplicitPageRange(c.pageSelection, pageCounts?.[c.assetId]);
    if (!res.valid) return res.error || 'Select the pages you want to print.';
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

export function getSmartPaperImageAssetIds(docs: readonly UploadedDocInfo[]): Set<string> {
  return new Set(
    docs.filter((d) => isSupportedSmartPaperImage(d.filename, d.mimeType)).map((d) => d.assetId)
  );
}

export function filterSmartPaperImageConfigs(
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  docs?: UploadedDocInfo[]
) {
  if (!docs) return { spConfigs: configs, spPageCounts: pageCounts };
  const ids = getSmartPaperImageAssetIds(docs);
  const spConfigs = configs.filter((c) => ids.has(c.assetId));
  const spPageCounts = Object.fromEntries(
    spConfigs.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1])
  );
  return { spConfigs, spPageCounts };
}

export function resolveUploadedAssetAction(p: {
  refs: {
    current: { editorOpen: boolean; layoutSel: unknown; added: Set<string>; spec: Spec | null };
  };
  assetId: string;
  isImage: boolean;
  onInheritUploadSpec?: (assetId: string, spec: Spec) => void;
  setPendingAddAssetId: (id: string) => void;
  setPreviewAssetId: (fn: (c: string | null) => string | null) => void;
}) {
  if (p.refs.current.editorOpen) {
    p.refs.current.added.add(p.assetId);
    if (p.refs.current.spec) p.onInheritUploadSpec?.(p.assetId, p.refs.current.spec);
    p.refs.current.spec = null;
    return;
  }
  if (p.refs.current.layoutSel && p.isImage) {
    p.refs.current.added.add(p.assetId);
    p.setPendingAddAssetId(p.assetId);
    return;
  }
  p.setPreviewAssetId((c) => c ?? p.assetId);
}

export function createSmartPaperStableActions(p: {
  refs: {
    current: {
      added: Set<string>;
      spec: Spec | null;
      onCancel: (() => void) | null;
      upload: ((imageOnly?: boolean) => void) | null;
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
    registerUploadTrigger: (fn: (imageOnly?: boolean) => void) => {
      p.refs.current.upload = fn;
    },
    triggerUpload: (imageOnly?: boolean) => p.refs.current.upload?.(imageOnly),
    resetSmartPaper: () => {
      p.clearTransient();
      p.setPreviewAssetId(null);
      p.setPendingAddAssetId(null);
      p.setActivePageNumber(1);
      p.clearLayout(p.refs.current.scope);
    },
  };
}

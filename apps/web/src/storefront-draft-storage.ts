import {
  type DocumentPrintConfig,
  QuoteRequestSchema,
  type SmartPaperLayout,
  SmartPaperLayoutSchema,
  type UploadWorkflowKind,
} from '@snapprint/contracts';
import { validateSmartPaperLayout } from '@snapprint/domain';

export interface StorefrontDraftState {
  configsByAsset?: Record<string, DocumentPrintConfig>;
  smartPaperLayoutDraft?: { layout: SmartPaperLayout } | null;
  customerName?: string;
  customerPhone?: string;
  pendingIdempotencyKey?: string;
  pendingSubmissionHash?: string;
}

const DRAFT_PREFIX = 'snapprint_draft_';

export function getDraftStorageKey(slug: string, sessionId: string): string {
  return `${DRAFT_PREFIX}${slug.trim().toLowerCase()}_${sessionId.trim()}`;
}

export function getStoredDraftState(slug: string, sessionId: string): StorefrontDraftState | null {
  if (!slug || !sessionId || typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(getDraftStorageKey(slug, sessionId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as StorefrontDraftState) : null;
  } catch {
    return null;
  }
}

export function storeDraftState(
  slug: string,
  sessionId: string,
  patch: Partial<StorefrontDraftState>
): StorefrontDraftState | null {
  if (!slug || !sessionId || typeof window === 'undefined' || !window.sessionStorage) return null;
  const current = getStoredDraftState(slug, sessionId) ?? {};
  const next: StorefrontDraftState = { ...current, ...patch };
  try {
    window.sessionStorage.setItem(getDraftStorageKey(slug, sessionId), JSON.stringify(next));
  } catch {
    /* ignore quota errors */
  }
  return next;
}

export function clearStoredDraftState(slug: string, sessionId: string): void {
  if (!slug || !sessionId || typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.removeItem(getDraftStorageKey(slug, sessionId));
  } catch {
    /* ignore */
  }
}

export function clearAllDraftStatesForSlug(slug: string): void {
  if (!slug || typeof window === 'undefined' || !window.sessionStorage) return;
  const prefix = `${DRAFT_PREFIX}${slug.trim().toLowerCase()}_`;
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith(prefix)) window.sessionStorage.removeItem(key);
    }
  } catch {
    /* ignore */
  }
}

function createIdempotencyToken(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function')
    return `idem_${globalThis.crypto.randomUUID()}`;
  return `idem_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
}

export function buildSubmissionDraftHash(
  configs: readonly DocumentPrintConfig[],
  customerName: string,
  customerPhone: string,
  smartPaperLayout?: SmartPaperLayout
): string {
  return JSON.stringify({
    items: configs,
    customerName: customerName.trim(),
    customerPhone: customerPhone.trim(),
    ...(smartPaperLayout ? { smartPaperLayout } : {}),
  });
}

export function loadDraftConfigs(slug: string, sessionId: string): DocumentPrintConfig[] {
  const map = getStoredDraftState(slug, sessionId)?.configsByAsset;
  return map ? Object.values(map) : [];
}

export function saveDraftConfigs(
  slug: string,
  sessionId: string,
  configs: readonly DocumentPrintConfig[]
): void {
  if (!slug || !sessionId) return;
  const configsByAsset = Object.fromEntries(configs.map((c) => [c.assetId, c]));
  storeDraftState(slug, sessionId, { configsByAsset });
}

export function loadDraftSmartPaperLayout(
  slug: string,
  sessionId: string
): { layout: SmartPaperLayout } | null {
  const draft = getStoredDraftState(slug, sessionId)?.smartPaperLayoutDraft;
  if (!draft) return null;
  const parsed = SmartPaperLayoutSchema.safeParse(draft.layout);
  return parsed.success ? { layout: parsed.data } : null;
}

export function saveDraftSmartPaperLayout(
  slug: string,
  sessionId: string,
  draft: { layout: SmartPaperLayout } | null
): void {
  if (!slug || !sessionId) return;
  storeDraftState(slug, sessionId, { smartPaperLayoutDraft: draft });
}

export function getDraftCustomerInfo(slug: string, sessionId: string) {
  const draft = getStoredDraftState(slug, sessionId);
  return { name: draft?.customerName ?? '', phone: draft?.customerPhone ?? '' };
}

export function updateDraftCustomerField(
  slug: string,
  sessionId: string,
  field: 'customerName' | 'customerPhone',
  val: string,
  setInfo: (fn: (prev: { name: string; phone: string }) => { name: string; phone: string }) => void
): void {
  const key = field === 'customerName' ? 'name' : 'phone';
  setInfo((prev) => ({ ...prev, [key]: val }));
  storeDraftState(slug, sessionId, { [field]: val });
}

function restorePendingItemOrder(
  pendingHash: string | undefined,
  configs: DocumentPrintConfig[]
): DocumentPrintConfig[] {
  if (!pendingHash) return configs;
  try {
    const pending = QuoteRequestSchema.safeParse(JSON.parse(pendingHash));
    if (!pending.success || pending.data.items.length !== configs.length) return configs;
    const byId = new Map(configs.map((config) => [config.assetId, config]));
    const matching = pending.data.items.map(({ assetId }) => byId.get(assetId));
    if (matching.every((item) => item !== undefined) && new Set(matching).size === configs.length) {
      return matching;
    }
  } catch {
    // Ignore a corrupt or older stored draft.
  }
  return configs;
}

export function buildDraftOrderSubmission(
  slug: string,
  sessionId: string,
  configs: DocumentPrintConfig[],
  customer: { name: string; phone: string },
  smartPaperLayout?: SmartPaperLayout
) {
  const pending = getStoredDraftState(slug, sessionId);
  const hashOf = (items: DocumentPrintConfig[]) =>
    buildSubmissionDraftHash(items, customer.name, customer.phone, smartPaperLayout);
  const reordered = restorePendingItemOrder(pending?.pendingSubmissionHash, configs);
  const retryKey =
    hashOf(reordered) === pending?.pendingSubmissionHash
      ? pending.pendingIdempotencyKey
      : undefined;
  const idempotencyKey = retryKey ?? createIdempotencyToken();
  if (!retryKey) {
    storeDraftState(slug, sessionId, {
      pendingIdempotencyKey: idempotencyKey,
      pendingSubmissionHash: hashOf(configs),
    });
  }
  return {
    idempotencyKey,
    customerName: customer.name.trim() || undefined,
    customerPhone: customer.phone.trim() || undefined,
    items: retryKey ? reordered : configs,
    ...(smartPaperLayout ? { smartPaperLayout } : {}),
  };
}

export type WorkflowDraftScope = { slug: string; sessionId: string; hasDocs: boolean };

export function readWorkflowDraft(sc?: WorkflowDraftScope) {
  return sc ? loadDraftSmartPaperLayout(sc.slug, sc.sessionId) : null;
}

export function writeWorkflowDraft(
  sc: WorkflowDraftScope | undefined,
  sel: { layout: SmartPaperLayout } | null
) {
  if (sc) saveDraftSmartPaperLayout(sc.slug, sc.sessionId, sel);
}

export function reconcileWorkflowDraft(p: {
  refs: { current: { scope?: WorkflowDraftScope; prevScope: string; hadDocs: boolean } };
  layoutSel: { layout: SmartPaperLayout } | null;
  activeConfigs: ReadonlyArray<{ assetId: string }>;
  pageCounts: Record<string, number>;
  workflowKinds?: ReadonlyMap<string, UploadWorkflowKind>;
  paused: boolean;
  setLayoutSel: (v: { layout: SmartPaperLayout } | null) => void;
  onCleared: () => void;
}): void {
  const cur = p.refs.current;
  const sc = cur.scope;
  const scopeId = sc ? `${sc.slug}:${sc.sessionId}` : '';
  if (cur.prevScope !== scopeId) {
    cur.prevScope = scopeId;
    cur.hadDocs = Boolean(sc?.hasDocs);
    p.setLayoutSel(readWorkflowDraft(sc));
    return;
  }
  if (p.paused || !p.layoutSel) return;
  if (sc && !sc.hasDocs) {
    if (cur.hadDocs) {
      p.setLayoutSel(null);
      writeWorkflowDraft(sc, null);
    }
    return;
  }
  cur.hadDocs = true;
  const counts = new Map(p.activeConfigs.map((c) => [c.assetId, p.pageCounts[c.assetId] ?? 1]));
  const ok =
    counts.size === p.layoutSel.layout.sources.length &&
    validateSmartPaperLayout(p.layoutSel.layout, counts, p.workflowKinds).valid;
  if (!ok) {
    p.setLayoutSel(null);
    writeWorkflowDraft(sc, null);
    p.onCleared();
  }
}

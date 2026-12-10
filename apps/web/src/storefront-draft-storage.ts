import type { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';

export interface StorefrontDraftState {
  configsByAsset?: Record<string, DocumentPrintConfig>;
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
      if (key && key.startsWith(prefix)) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    /* ignore */
  }
}

function createIdempotencyToken(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `idem_${globalThis.crypto.randomUUID()}`;
  }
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

export function getOrCreateDraftIdempotencyKey(
  slug: string,
  sessionId: string,
  submissionHash: string
): string {
  const existing = getStoredDraftState(slug, sessionId);
  if (existing?.pendingIdempotencyKey && existing.pendingSubmissionHash === submissionHash) {
    return existing.pendingIdempotencyKey;
  }
  const key = createIdempotencyToken();
  storeDraftState(slug, sessionId, {
    pendingIdempotencyKey: key,
    pendingSubmissionHash: submissionHash,
  });
  return key;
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

export function buildDraftOrderSubmission(
  slug: string,
  sessionId: string,
  configs: DocumentPrintConfig[],
  customer: { name: string; phone: string },
  smartPaperLayout?: SmartPaperLayout
) {
  const hash = buildSubmissionDraftHash(configs, customer.name, customer.phone, smartPaperLayout);
  return {
    idempotencyKey: getOrCreateDraftIdempotencyKey(slug, sessionId, hash),
    customerName: customer.name.trim() || undefined,
    customerPhone: customer.phone.trim() || undefined,
    items: configs,
    ...(smartPaperLayout ? { smartPaperLayout } : {}),
  };
}

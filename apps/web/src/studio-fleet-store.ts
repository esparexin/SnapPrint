import {
  AgentDevice,
  computePrinterStatus,
  fetchStudioFleetStatus,
  ShopPrinterStatus,
  StudioFleetAllowance,
  StudioPrinter,
  subscribeFleetCacheInvalidation,
} from './printer-client.js';

export const STUDIO_FLEET_POLL_INTERVAL_MS = 30_000;

export interface StudioFleetStatusState {
  printers: StudioPrinter[];
  devices: AgentDevice[];
  allowance?: StudioFleetAllowance | null;
  adminManagedConfig?: boolean;
  status: ShopPrinterStatus;
  isPcBound: boolean;
}

type FleetListener = (state: StudioFleetStatusState) => void;

interface StudioEntry {
  studioId: string;
  listeners: Set<FleetListener>;
  state: StudioFleetStatusState | null;
  lastFetchedAt: number;
  inFlight: Promise<void> | null;
  timer: ReturnType<typeof setInterval> | null;
  removeVisibilityListener: (() => void) | null;
}

const studioEntries = new Map<string, StudioEntry>();

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

function buildFleetState(data: {
  printers: StudioPrinter[];
  devices: AgentDevice[];
  allowance?: StudioFleetAllowance | null;
  adminManagedConfig?: boolean;
  status?: ShopPrinterStatus;
}): StudioFleetStatusState {
  return {
    printers: data.printers,
    devices: data.devices,
    allowance: data.allowance ?? null,
    adminManagedConfig: Boolean(data.adminManagedConfig),
    status: data.status ?? computePrinterStatus(data.printers, data.devices),
    isPcBound: data.devices.some((d) => d.status === 'active'),
  };
}

function emitEntry(entry: StudioEntry): void {
  if (!entry.state) return;
  for (const listener of entry.listeners) {
    listener(entry.state);
  }
}

async function fetchEntry(entry: StudioEntry, fetchImpl?: typeof fetch): Promise<void> {
  if (entry.inFlight) return entry.inFlight;
  const run = fetchStudioFleetStatus(entry.studioId, fetchImpl)
    .then((res) => {
      entry.state = buildFleetState(res);
      entry.lastFetchedAt = Date.now();
      emitEntry(entry);
    })
    .catch(() => {
      // Keep last known state on transient background polling errors
    })
    .finally(() => {
      if (entry.inFlight === run) entry.inFlight = null;
    });
  entry.inFlight = run;
  return run;
}

function attachEntryPolling(entry: StudioEntry, fetchImpl?: typeof fetch): void {
  if (!entry.timer) {
    entry.timer = setInterval(() => {
      if (!isDocumentHidden()) void fetchEntry(entry, fetchImpl);
    }, STUDIO_FLEET_POLL_INTERVAL_MS);
  }
  if (!entry.removeVisibilityListener && typeof document !== 'undefined') {
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - entry.lastFetchedAt >= STUDIO_FLEET_POLL_INTERVAL_MS
      ) {
        void fetchEntry(entry, fetchImpl);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    entry.removeVisibilityListener = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }
}

function cleanupEntryIfUnused(entry: StudioEntry): void {
  if (entry.listeners.size > 0) return;
  if (entry.timer) {
    clearInterval(entry.timer);
    entry.timer = null;
  }
  entry.removeVisibilityListener?.();
  entry.removeVisibilityListener = null;
  studioEntries.delete(entry.studioId);
}

subscribeFleetCacheInvalidation(() => {
  for (const entry of studioEntries.values()) {
    entry.lastFetchedAt = 0;
    if (entry.listeners.size > 0 && !isDocumentHidden()) {
      void fetchEntry(entry);
    }
  }
});

export function publishStudioFleetSnapshot(
  studioId: string,
  data: {
    printers: StudioPrinter[];
    devices: AgentDevice[];
    allowance?: StudioFleetAllowance | null;
    adminManagedConfig?: boolean;
  }
): void {
  const entry = studioEntries.get(studioId);
  if (!entry) return;
  entry.state = buildFleetState(data);
  entry.lastFetchedAt = Date.now();
  emitEntry(entry);
}

export function subscribeStudioFleetStatus(
  studioId: string,
  listener: FleetListener,
  options?: { fetchImpl?: typeof fetch }
): () => void {
  let entry = studioEntries.get(studioId);
  if (!entry) {
    entry = {
      studioId,
      listeners: new Set(),
      state: null,
      lastFetchedAt: 0,
      inFlight: null,
      timer: null,
      removeVisibilityListener: null,
    };
    studioEntries.set(studioId, entry);
  }

  entry.listeners.add(listener);
  attachEntryPolling(entry, options?.fetchImpl);

  if (entry.state) {
    listener(entry.state);
  }
  if (!isDocumentHidden() && Date.now() - entry.lastFetchedAt >= STUDIO_FLEET_POLL_INTERVAL_MS) {
    void fetchEntry(entry, options?.fetchImpl);
  }

  return () => {
    entry!.listeners.delete(listener);
    cleanupEntryIfUnused(entry!);
  };
}

export function resetStudioFleetStoreForTests(): void {
  for (const entry of studioEntries.values()) {
    if (entry.timer) clearInterval(entry.timer);
    entry.removeVisibilityListener?.();
  }
  studioEntries.clear();
}

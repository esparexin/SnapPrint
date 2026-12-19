'use client';

export const PORTAL_MANIFEST_PATH = '/portal.webmanifest';
export const PORTAL_SW_PATH = '/portal-sw.js';
export const PORTAL_SW_SCOPE = '/portal';

const PUBLIC_ASSET_PATHS = new Set([
  '/favicon.ico',
  '/favicon.png',
  '/icon.png',
  '/apple-icon.png',
  PORTAL_MANIFEST_PATH,
]);

export function isPortalPwaPath(pathname: string): boolean {
  return pathname === '/portal' || pathname.startsWith('/portal/');
}

export function isCacheablePortalAssetUrl(
  rawUrl: string,
  method = 'GET',
  origin?: string,
  mode?: string
): boolean {
  if (method.toUpperCase() !== 'GET') return false;
  if (mode === 'navigate') return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, origin || 'https://snap.palnadu.dev');
  } catch {
    return false;
  }
  if (origin && parsed.origin !== origin) return false;
  if (parsed.pathname.startsWith('/_next/static/')) return true;
  if (parsed.pathname.startsWith('/favicon/')) return true;
  if (parsed.pathname.startsWith('/brand/')) return true;
  return PUBLIC_ASSET_PATHS.has(parsed.pathname);
}

const onlineListeners = new Set<() => void>();
let onlineBound = false;

function handleConnectivityChange() {
  for (const listener of onlineListeners) listener();
}

export function subscribeOnlineStatus(listener: () => void): () => void {
  onlineListeners.add(listener);
  if (typeof window !== 'undefined' && !onlineBound) {
    onlineBound = true;
    window.addEventListener('online', handleConnectivityChange);
    window.addEventListener('offline', handleConnectivityChange);
  }
  return () => {
    onlineListeners.delete(listener);
    if (onlineListeners.size === 0 && typeof window !== 'undefined' && onlineBound) {
      onlineBound = false;
      window.removeEventListener('online', handleConnectivityChange);
      window.removeEventListener('offline', handleConnectivityChange);
    }
  };
}

export function getOnlineSnapshot(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function getServerOnlineSnapshot(): boolean {
  return true;
}

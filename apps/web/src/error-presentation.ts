export type ErrorIllustrationKind =
  | 'missing-paper'
  | 'paper-jam'
  | 'restricted-access'
  | 'connection-failure'
  | 'maintenance';

export type ErrorBadgeTone = 'error' | 'warning' | 'info' | 'neutral';

export type ErrorSurface = 'public' | 'storefront' | 'operator' | 'admin';

export interface ErrorPresentation {
  statusLabel: string;
  title: string;
  description: string;
  contextNote: string;
  illustration: ErrorIllustrationKind;
  badgeTone: ErrorBadgeTone;
  retryable: boolean;
}

export interface ResolveErrorPresentationInput {
  statusCode?: number;
  code?: string;
  surface?: ErrorSurface;
  slug?: string;
  rawMessage?: string;
  isGlobalCrash?: boolean;
}

const TRANSIENT_CODES = new Set(['NETWORK_ERROR', 'RATE_LIMIT_EXCEEDED', 'SERVICE_UNAVAILABLE']);

function getSurfacePreservationNote(surface: ErrorSurface): string {
  switch (surface) {
    case 'storefront':
      return 'This is a web or server issue, not a physical printer fault. Any uploaded files, print settings, or placed orders in your active session remain saved.';
    case 'operator':
      return 'This is a web portal or server issue, not a physical printer fault. Active shop orders, payments, and paired printer queues are unaffected.';
    case 'admin':
      return 'This is an application or connection issue, not a printer hardware fault. Tenant configurations, orders, and billing records remain safe.';
    default:
      return 'This is a web application or connection issue, not a physical printer fault. Your documents, orders, and account data remain safe.';
  }
}

function getSafeClientDetail(rawMessage?: string): string | null {
  if (!rawMessage) return null;
  const trimmed = rawMessage.trim();
  if (!trimmed || trimmed.length > 180) return null;
  if (
    /mongodb|econnrefused|stack|trace|error:|typeerror|referenceerror|localhost|127\.0\.0\.1/i.test(
      trimmed
    )
  ) {
    return null;
  }
  return trimmed;
}

/**
 * Classifies 4xx, 5xx, network, and boundary failures into safe, consistent
 * printer-metaphor UI copy and recovery metadata without leaking internal details.
 */
export function resolveErrorPresentation(input: ResolveErrorPresentationInput): ErrorPresentation {
  const { statusCode, code, surface = 'public', slug, rawMessage, isGlobalCrash } = input;
  const normalizedCode = code?.trim().toUpperCase();
  const safeDetail = getSafeClientDetail(rawMessage);

  if (isGlobalCrash) {
    return {
      statusLabel: '500 • Application Error',
      title: 'Application shell needs a reset',
      description:
        'A critical rendering error interrupted the SnapPrint interface. Refreshing or retrying will reload the workspace cleanly.',
      contextNote: getSurfacePreservationNote(surface),
      illustration: 'maintenance',
      badgeTone: 'error',
      retryable: true,
    };
  }

  if (normalizedCode === 'INVALID_STUDIO_SLUG') {
    return {
      statusLabel: '400 • Invalid Shop Link',
      title: 'Invalid print shop address',
      description:
        'This shop link contains unsupported characters or an incomplete code. Scan the counter QR code again or verify the web address.',
      contextNote:
        'Link format check failed before connecting to any shop printer. No print job or order was created.',
      illustration: 'paper-jam',
      badgeTone: 'warning',
      retryable: false,
    };
  }

  if (statusCode === 404 || normalizedCode === 'STUDIO_NOT_FOUND') {
    if (surface === 'storefront') {
      return {
        statusLabel: '404 • Studio Not Found',
        title: 'Studio Not Found',
        description: slug
          ? `The print shop '${slug}' could not be located. Please check the web address or scan an updated counter QR code.`
          : 'This print shop could not be located. Please check the web address or scan an updated counter QR code.',
        contextNote:
          'No shop matched this link. Nothing was uploaded or charged, and no printer hardware was contacted.',
        illustration: 'missing-paper',
        badgeTone: 'warning',
        retryable: false,
      };
    }
    return {
      statusLabel: '404 • Resource Not Found',
      title: 'We couldn’t find that page',
      description:
        'The print session may have expired (files auto-purge after 120 minutes), the shop link may have changed, or the address was mistyped.',
      contextNote: 'This is a missing page or expired link, not a printer hardware error.',
      illustration: 'missing-paper',
      badgeTone: 'warning',
      retryable: false,
    };
  }

  if (
    statusCode === 410 ||
    normalizedCode === 'DOCUMENT_DELETED' ||
    normalizedCode === 'DOCUMENT_EXPIRED'
  ) {
    return {
      statusLabel: '410 • Session Expired',
      title: 'Document no longer available',
      description:
        'This temporary print file has passed its retention window or was already cleared after handover.',
      contextNote:
        'Files are automatically purged for customer privacy. Start a fresh upload if you need another copy.',
      illustration: 'missing-paper',
      badgeTone: 'warning',
      retryable: false,
    };
  }

  if (
    statusCode === 401 ||
    normalizedCode === 'SESSION_EXPIRED' ||
    normalizedCode === 'INVALID_SESSION'
  ) {
    return {
      statusLabel: '401 • Session Expired',
      title: 'Sign in again to continue',
      description:
        'Your security session has expired or is no longer active. Sign in again to restore access to your workspace.',
      contextNote:
        'This is an authentication check, not a printer hardware error. Saved shop settings and order records remain intact.',
      illustration: 'restricted-access',
      badgeTone: 'warning',
      retryable: false,
    };
  }

  if (
    statusCode === 403 ||
    normalizedCode === 'FORBIDDEN' ||
    normalizedCode === 'TENANT_ISOLATION_VIOLATION'
  ) {
    return {
      statusLabel: '403 • Access Restricted',
      title: 'Access permission required',
      description:
        safeDetail ??
        'Your current account does not have permission to view this resource or shop workspace.',
      contextNote:
        'Access boundaries protect shop orders, customer documents, and billing controls.',
      illustration: 'restricted-access',
      badgeTone: 'warning',
      retryable: false,
    };
  }

  if (statusCode === 429 || normalizedCode === 'RATE_LIMIT_EXCEEDED') {
    return {
      statusLabel: '429 • Busy Queue',
      title: 'Too many requests right now',
      description:
        'SnapPrint received several rapid requests from this connection. Wait a few seconds and retry safely.',
      contextNote: getSurfacePreservationNote(surface),
      illustration: 'paper-jam',
      badgeTone: 'warning',
      retryable: true,
    };
  }

  if (statusCode === 409 || statusCode === 413 || statusCode === 400) {
    const label = statusCode ? `${statusCode} • Request Rejected` : '400 • Request Rejected';
    return {
      statusLabel: label,
      title: statusCode === 413 ? 'File exceeds upload limit' : 'Request could not be completed',
      description:
        safeDetail ??
        'The submitted request could not be validated. Review your selection and try again.',
      contextNote: getSurfacePreservationNote(surface),
      illustration: 'paper-jam',
      badgeTone: 'warning',
      retryable: false,
    };
  }

  if (
    statusCode === 0 ||
    statusCode === 408 ||
    normalizedCode === 'NETWORK_ERROR' ||
    normalizedCode === 'API_URL_NOT_CONFIGURED'
  ) {
    return {
      statusLabel: statusCode === 408 ? '408 • Connection Timed Out' : 'Connection Unavailable',
      title: 'Unable to reach SnapPrint services',
      description:
        'Your browser could not establish a stable connection to SnapPrint. Check your internet connection and retry.',
      contextNote: getSurfacePreservationNote(surface),
      illustration: 'connection-failure',
      badgeTone: 'info',
      retryable: true,
    };
  }

  if (
    statusCode === 502 ||
    statusCode === 503 ||
    statusCode === 504 ||
    (normalizedCode && TRANSIENT_CODES.has(normalizedCode))
  ) {
    const codeNum = statusCode ?? 503;
    return {
      statusLabel: `${codeNum} • Service Unavailable`,
      title: 'Service temporarily unavailable',
      description:
        'SnapPrint cloud services are temporarily busy or undergoing maintenance. Wait a moment and retry.',
      contextNote: getSurfacePreservationNote(surface),
      illustration: 'maintenance',
      badgeTone: 'warning',
      retryable: true,
    };
  }

  return {
    statusLabel: `${statusCode && statusCode >= 500 ? statusCode : 500} • Unexpected Error`,
    title: 'Something went wrong',
    description:
      'An unexpected application error occurred while loading this view. You can safely retry or return to a working page.',
    contextNote: getSurfacePreservationNote(surface),
    illustration: 'maintenance',
    badgeTone: 'error',
    retryable: true,
  };
}

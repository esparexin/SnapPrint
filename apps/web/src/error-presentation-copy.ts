import type { ErrorBadgeTone, ErrorIllustrationKind, ErrorSurface } from './error-presentation';

export interface ErrorPresentation {
  statusLabel: string;
  title: string;
  description: string;
  contextNote: string;
  illustration: ErrorIllustrationKind;
  badgeTone: ErrorBadgeTone;
  retryable: boolean;
}

export function getSurfacePreservationNote(surface: ErrorSurface): string {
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

export function getSafeClientDetail(rawMessage?: string): string | null {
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

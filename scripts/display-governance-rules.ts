export interface DisplayGovernanceViolation {
  rule: string;
  message: string;
}

const FRONTEND_UI_PREFIXES = ['apps/web/app/components/', 'apps/web/app/admin/', 'apps/web/app/s/'];

const FRONTEND_ALL_PREFIXES = [...FRONTEND_UI_PREFIXES, 'apps/web/src/'];

function matchesAnyPrefix(relPath: string, prefixes: string[]): boolean {
  const normalized = relPath.replace(/\\/g, '/');
  return prefixes.some((prefix) => normalized.startsWith(prefix));
}

function isTestFile(relPath: string): boolean {
  return /\.(test|spec)\.(ts|tsx|js|jsx)$/.test(relPath);
}

/**
 * Checks source files for confirmed raw internal ID display and fallback anti-patterns.
 * Legitimate internal ID usages (React keys, DOM id/htmlFor, API parameters, and prop passing)
 * are explicitly excluded.
 */
export function findDisplayGovernanceViolations(
  relPath: string,
  content: string
): DisplayGovernanceViolation[] {
  const normalized = relPath.replace(/\\/g, '/');
  if (isTestFile(normalized)) return [];

  const violations: DisplayGovernanceViolation[] = [];

  if (matchesAnyPrefix(normalized, FRONTEND_UI_PREFIXES)) {
    if (/(paperSize|currentSize|size)\.toUpperCase\(\)/.test(content)) {
      violations.push({
        rule: 'PAPER_SIZE_FORMAT_LABEL',
        message: `${normalized} calls .toUpperCase() directly on a paper size identifier. Use resolveFormatLabel to prevent raw ID leaks.`,
      });
    }

    if (
      />\s*\{(?:studio|user|owner|p|log|d|device)\.(?:id|actorId|targetId|deletedBy|studioId)\}\s*</.test(
        content
      ) ||
      /\bUser ID:\s*\{|\bDevice:\s*\{[^}]*deviceId|\bby\s+\{user\.deletedBy\}|\b(?:log\.actorId|log\.targetId)\}/.test(
        content
      )
    ) {
      violations.push({
        rule: 'RAW_INTERNAL_ID_JSX_TEXT',
        message: `${normalized} renders a raw internal identifier directly in UI text. Use human-readable display fields or centralized fallbacks.`,
      });
    }
  }

  if (matchesAnyPrefix(normalized, FRONTEND_ALL_PREFIXES)) {
    if (
      /`Studio:?\s*\$\{[^}]*(?:studioId|activeStudioId|selectedStudioId|id)[^}]*\}`/.test(content)
    ) {
      violations.push({
        rule: 'RAW_STUDIO_ID_FALLBACK',
        message: `${normalized} builds a raw "Studio <id>" fallback label. Use resolveStudioContextLabel or a neutral display fallback.`,
      });
    }
  }

  if (normalized.startsWith('apps/api/src/repositories/')) {
    if (
      /\.name\s*\|\|\s*[a-zA-Z0-9_]+\.id\b/.test(content) ||
      /printerName\s*\|\|\s*pId\b/.test(content) ||
      /orderNumber\s*:\s*[^,\n]*orderId\.slice\(/.test(content) ||
      /@local\.snapprint/.test(content)
    ) {
      violations.push({
        rule: 'BACKEND_RAW_ID_DISPLAY_FALLBACK',
        message: `${normalized} falls back to a raw internal ID or synthetic identifier in a display projection.`,
      });
    }
  }

  return violations;
}

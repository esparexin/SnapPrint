import type React from 'react';
import type { ApiValidationIssue } from '@snapprint/contracts';
import { ApiClientError } from './api-client.js';
import { revealElementInVisualViewport } from './viewport-keyboard.js';

export type FieldErrorMap<K extends string> = Partial<Record<K, string>>;

export function mapIssuesToFieldErrors<K extends string>(
  issues: readonly Pick<ApiValidationIssue, 'path' | 'message'>[],
  fieldMap: Readonly<Record<string, K>>,
  fallbackField?: K
): { fieldErrors: FieldErrorMap<K>; formError: string | null } {
  const fieldErrors: FieldErrorMap<K> = {};
  let formError: string | null = null;

  for (const issue of issues) {
    const joinedPath = issue.path.map(String).join('.');
    const rootKey = issue.path[0] !== undefined ? String(issue.path[0]) : '';
    const mappedField = fieldMap[joinedPath] ?? fieldMap[rootKey] ?? fallbackField;
    if (mappedField) {
      if (!fieldErrors[mappedField]) fieldErrors[mappedField] = issue.message;
    } else if (!formError) {
      formError = issue.message;
    }
  }

  return { fieldErrors, formError };
}

export function validateWithSchema<K extends string, T>(
  schema: {
    safeParse: (
      input: unknown
    ) => { success: true; data: T } | { success: false; error: { issues: ApiValidationIssue[] } };
  },
  input: unknown,
  fieldMap: Readonly<Record<string, K>>,
  fallbackField?: K
): { ok: true; data: T } | { ok: false; fieldErrors: FieldErrorMap<K>; formError: string | null } {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };
  const mapped = mapIssuesToFieldErrors(parsed.error.issues, fieldMap, fallbackField);
  return { ok: false, ...mapped };
}

export function extractFormApiError<K extends string>(
  err: unknown,
  fallback: string,
  options?: {
    fieldMap?: Readonly<Record<string, K>>;
    codeToField?: Readonly<Record<string, K>>;
  }
): { fieldErrors: FieldErrorMap<K>; formError: string | null } {
  if (err instanceof ApiClientError) {
    if (err.code && options?.codeToField?.[err.code]) {
      return {
        fieldErrors: { [options.codeToField[err.code]]: err.message } as FieldErrorMap<K>,
        formError: null,
      };
    }
    if (err.issues && err.issues.length > 0 && options?.fieldMap) {
      const mapped = mapIssuesToFieldErrors(err.issues, options.fieldMap);
      if (Object.keys(mapped.fieldErrors).length > 0) return mapped;
    }
    return { fieldErrors: {}, formError: err.message || fallback };
  }
  if (err instanceof Error && err.message && !/zod|invalid_type/i.test(err.message)) {
    return { fieldErrors: {}, formError: err.message };
  }
  return { fieldErrors: {}, formError: fallback };
}

export function focusFirstInvalidField<K extends string>(
  orderedFields: readonly K[],
  fieldErrors: FieldErrorMap<K>,
  refs: Partial<Record<K, React.RefObject<HTMLElement | null>>>
): void {
  for (const field of orderedFields) {
    if (!fieldErrors[field]) continue;
    const el = refs[field]?.current;
    if (!el) continue;
    if (typeof el.focus === 'function') {
      try {
        el.focus({ preventScroll: true });
      } catch {
        el.focus();
      }
    }
    revealElementInVisualViewport(el);
    return;
  }
}

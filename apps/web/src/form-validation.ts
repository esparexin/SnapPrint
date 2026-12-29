import type React from 'react';
import { InviteStaffRequestSchema } from '@snapprint/contracts';
import { ApiClientError } from './api-client.js';
import { revealElementInVisualViewport } from './viewport-keyboard.js';

export type FieldErrorMap<K extends string> = Partial<Record<K, string>>;

export interface IssueLike {
  path: readonly PropertyKey[];
  message: string;
}

export function mapIssuesToFieldErrors<K extends string>(
  issues: readonly IssueLike[],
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
    ) => { success: true; data: T } | { success: false; error: { issues: readonly IssueLike[] } };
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

export type CustomSizeFieldKey = 'name' | 'width' | 'height';

export function validateCustomSizeFields(
  name: string,
  width: string,
  height: string
):
  | { ok: true; data: { name: string; width: number; height: number } }
  | { ok: false; fieldErrors: FieldErrorMap<CustomSizeFieldKey> } {
  const trimmed = name.trim();
  const w = parseFloat(width);
  const h = parseFloat(height);
  const fieldErrors: FieldErrorMap<CustomSizeFieldKey> = {};

  if (!trimmed) fieldErrors.name = 'Enter a format name.';
  if (!Number.isFinite(w) || w <= 0 || w > 2000) {
    fieldErrors.width = 'Enter a width between 0.1 and 2000.';
  }
  if (!Number.isFinite(h) || h <= 0 || h > 2000) {
    fieldErrors.height = 'Enter a height between 0.1 and 2000.';
  }

  if (fieldErrors.name || fieldErrors.width || fieldErrors.height) {
    return { ok: false, fieldErrors };
  }
  return { ok: true, data: { name: trimmed, width: w, height: h } };
}

export type InviteFieldKey = 'email' | 'name';

export function extractStaffInviteApiError(err: unknown) {
  return extractFormApiError<InviteFieldKey>(err, 'Failed to invite staff', {
    fieldMap: { email: 'email', name: 'name' },
  });
}

export function validateStaffInviteDraft(email: string, name: string) {
  return validateWithSchema(
    InviteStaffRequestSchema,
    { email: email.trim(), name: name.trim() || undefined },
    { email: 'email', name: 'name' },
    'email'
  );
}

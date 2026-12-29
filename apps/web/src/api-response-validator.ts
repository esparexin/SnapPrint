import type { ErrorFactory, SchemaParser } from './api-client.js';

/**
 * Parses an HTTP response payload against its canonical shared schema and converts
 * raw Zod validation dumps into actionable operator/user errors while preserving
 * developer diagnostics.
 */
export function parseValidatedResponse<T, E extends Error>(
  endpoint: string,
  data: unknown,
  schema: SchemaParser<T>,
  buildError: ErrorFactory<Error>
): T {
  try {
    return schema.parse(data);
  } catch (err: unknown) {
    const maybeIssues = (
      err as { issues?: Array<{ path?: Array<string | number>; message?: string }> }
    )?.issues;
    if (Array.isArray(maybeIssues)) {
      const diagnostics = maybeIssues.map(
        (issue) =>
          `${issue.path && issue.path.length > 0 ? issue.path.join('.') : 'response'}: ${issue.message || 'Invalid value'}`
      );
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn(`[api-client] Contract validation mismatch for ${endpoint}`, diagnostics);
      }
      throw buildError(
        'Server returned data in an unexpected format. Please refresh and try again.',
        0,
        'RESPONSE_CONTRACT_ERROR',
        diagnostics
      );
    }
    throw err as E;
  }
}

export function stripEmptyJsonContentType(
  headers: Record<string, string>,
  requestBody: BodyInit | null | undefined
): void {
  if (requestBody !== undefined && requestBody !== null && requestBody !== '') return;
  for (const key of Object.keys(headers)) {
    if (
      key.toLowerCase() === 'content-type' &&
      headers[key]?.toLowerCase().includes('application/json')
    ) {
      delete headers[key];
    }
  }
}

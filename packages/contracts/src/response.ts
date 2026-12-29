import { z } from 'zod';
import type { ApiResponse, ErrorResponse } from './schemas.js';

export const ApiValidationIssueSchema = z
  .object({
    path: z.array(z.union([z.string(), z.number()])),
    message: z.string(),
    code: z.string().optional(),
  })
  .passthrough();
export type ApiValidationIssue = z.infer<typeof ApiValidationIssueSchema>;

export const StandardApiErrorResponseSchema = z.object({
  statusCode: z.number().int(),
  code: z.string(),
  message: z.string(),
  issues: z.array(ApiValidationIssueSchema).optional(),
  errors: z.array(z.string()).optional(),
});
export type StandardApiErrorResponse = z.infer<typeof StandardApiErrorResponseSchema>;

export function ok<T>(data: T): ApiResponse<T> {
  return { ok: true, data, error: null };
}

export function fail(message: string, statusCode = 500): ApiResponse<null> {
  return {
    ok: false,
    data: null,
    error: { error: message, statusCode } as ErrorResponse,
  };
}

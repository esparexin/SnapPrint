import { z } from 'zod';
import type { ApiResponse, ErrorResponse } from './schemas.js';

export const StandardApiErrorResponseSchema = z.object({
  statusCode: z.number().int(),
  code: z.string(),
  message: z.string(),
  issues: z.array(z.unknown()).optional(),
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

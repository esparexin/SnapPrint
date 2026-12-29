import { z } from 'zod';

export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email({ message: 'Invalid email address' })
  .max(255);

export const ErrorResponseSchema = z.object({
  error: z.string(),
  statusCode: z.number().int().positive(),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

export interface ApiResponse<T> {
  ok: boolean;
  data: T | null;
  error: ErrorResponse | null;
}

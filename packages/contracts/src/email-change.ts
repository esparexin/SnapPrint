import { z } from 'zod';
import { EmailSchema, UserSchema } from './identity.js';
import { OtpCodeSchema } from './otp.js';

export const EmailChangeChallengeStatusSchema = z.enum([
  'awaiting_current_otp',
  'current_verified',
  'awaiting_new_otp',
  'completed',
  'cancelled',
  'expired',
]);

export type EmailChangeChallengeStatus = z.infer<typeof EmailChangeChallengeStatusSchema>;

export const EmailChangeChallengeIdSchema = z
  .string()
  .trim()
  .min(16)
  .max(128)
  .regex(/^[a-z0-9_-]+$/i, { message: 'Invalid email change challenge identifier' });

export type EmailChangeChallengeId = z.infer<typeof EmailChangeChallengeIdSchema>;

export const RequestCurrentEmailOtpResponseSchema = z.object({
  challengeId: EmailChangeChallengeIdSchema,
  maskedCurrentEmail: z.string().min(1),
  resendCooldownSeconds: z.number().int().nonnegative(),
  retryAfterSeconds: z.number().int().nonnegative(),
  expiresAt: z.string().datetime(),
});

export type RequestCurrentEmailOtpResponse = z.infer<typeof RequestCurrentEmailOtpResponseSchema>;

export const VerifyCurrentEmailOtpRequestSchema = z.object({
  challengeId: EmailChangeChallengeIdSchema,
  code: OtpCodeSchema,
});

export type VerifyCurrentEmailOtpRequest = z.infer<typeof VerifyCurrentEmailOtpRequestSchema>;

export const VerifyCurrentEmailOtpResponseSchema = z.object({
  challengeId: EmailChangeChallengeIdSchema,
  status: z.literal('current_verified'),
  expiresAt: z.string().datetime(),
});

export type VerifyCurrentEmailOtpResponse = z.infer<typeof VerifyCurrentEmailOtpResponseSchema>;

export const RequestNewEmailOtpRequestSchema = z.object({
  challengeId: EmailChangeChallengeIdSchema,
  newEmail: EmailSchema,
});

export type RequestNewEmailOtpRequest = z.infer<typeof RequestNewEmailOtpRequestSchema>;

export const RequestNewEmailOtpResponseSchema = z.object({
  challengeId: EmailChangeChallengeIdSchema,
  newEmail: EmailSchema,
  resendCooldownSeconds: z.number().int().nonnegative(),
  retryAfterSeconds: z.number().int().nonnegative(),
  expiresAt: z.string().datetime(),
});

export type RequestNewEmailOtpResponse = z.infer<typeof RequestNewEmailOtpResponseSchema>;

export const ConfirmEmailChangeRequestSchema = z.object({
  challengeId: EmailChangeChallengeIdSchema,
  newEmail: EmailSchema,
  code: OtpCodeSchema,
});

export type ConfirmEmailChangeRequest = z.infer<typeof ConfirmEmailChangeRequestSchema>;

export const ConfirmEmailChangeResponseSchema = z.object({
  user: UserSchema,
  sessionRevoked: z.literal(true),
  notificationWarnings: z.array(z.string()).optional(),
});

export type ConfirmEmailChangeResponse = z.infer<typeof ConfirmEmailChangeResponseSchema>;

export const CancelEmailChangeRequestSchema = z.object({
  challengeId: EmailChangeChallengeIdSchema,
});

export type CancelEmailChangeRequest = z.infer<typeof CancelEmailChangeRequestSchema>;

export const CancelEmailChangeResponseSchema = z.object({
  challengeId: EmailChangeChallengeIdSchema,
  status: z.literal('cancelled'),
});

export type CancelEmailChangeResponse = z.infer<typeof CancelEmailChangeResponseSchema>;

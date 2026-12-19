import { z } from 'zod';
import { OrderRecordSchema } from './document-print.js';
import { PaymentRecordSchema } from './payment.js';

export const CounterPaymentResponseSchema = z.object({
  payment: PaymentRecordSchema,
  order: OrderRecordSchema.nullable(),
});
export type CounterPaymentResponse = z.infer<typeof CounterPaymentResponseSchema>;

export const PaymentSyncResponseSchema = z.object({
  synced: z.boolean(),
  order: OrderRecordSchema,
});
export type PaymentSyncResponse = z.infer<typeof PaymentSyncResponseSchema>;

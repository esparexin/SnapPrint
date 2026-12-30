import { Db } from 'mongodb';
import { UserMembershipDocument } from './repositories/membership.repository.js';
import { OperatorSessionDocument } from './repositories/operator-session.repository.js';
import { EmailOtpDocument } from './repositories/otp.repository.js';
import { OrderDocument } from './repositories/order.repository.js';
import { PaymentDocument } from './repositories/payment.repository.js';
import { PhotoAssetDocument } from './repositories/photo-asset.repository.js';
import { QrSessionDocument } from './repositories/session.repository.js';
import { StudioDocument } from './repositories/studio.repository.js';
import { UserDocument } from './repositories/user.repository.js';
import { WebhookEventDocument } from './repositories/webhook.repository.js';
import { runMockAggregation } from './mock-db-aggregate.js';
import { applyUpdate, compareSortValues, matchDoc } from './mock-db-helpers.js';

export interface MockCollections {
  users: UserDocument[];
  sessions: OperatorSessionDocument[];
  qrSessions: QrSessionDocument[];
  photoAssets: PhotoAssetDocument[];
  memberships: UserMembershipDocument[];
  studios: StudioDocument[];
  orders: OrderDocument[];
  payments: PaymentDocument[];
  webhookEvents: WebhookEventDocument[];
  emailOtps: EmailOtpDocument[];
  auditLogs?: Record<string, unknown>[];
}

export function createMockDb(): { db: Db } & MockCollections {
  const store: Record<string, Record<string, unknown>[]> = {};
  const getCol = <T>(name: string) => (store[name] || (store[name] = [])) as unknown as T[];
  const cols = {
    users: getCol<UserDocument>('users'),
    sessions: getCol<OperatorSessionDocument>('operator_sessions'),
    qrSessions: getCol<QrSessionDocument>('qr_sessions'),
    photoAssets: getCol<PhotoAssetDocument>('photo_assets'),
    memberships: getCol<UserMembershipDocument>('user_memberships'),
    studios: getCol<StudioDocument>('studios'),
    orders: getCol<OrderDocument>('orders'),
    payments: getCol<PaymentDocument>('payments'),
    webhookEvents: getCol<WebhookEventDocument>('webhook_events'),
    emailOtps: getCol<EmailOtpDocument>('email_otps'),
  };

  const db = {
    collection: (name: string) => {
      const list = store[name] || (store[name] = []);
      return {
        async insertOne(doc: unknown) {
          const item = { ...(doc as Record<string, unknown>) };
          list.push(item);
          const id = (item.id ||
            item.sessionId ||
            item.orderId ||
            item.paymentId ||
            item.jobId ||
            item.eventId) as string;
          return { acknowledged: true, insertedId: id };
        },
        async insertMany(docs: unknown[]) {
          const insertedIds: Record<number, unknown> = {};
          docs.forEach((d, i) => {
            const item = { ...(d as Record<string, unknown>) };
            list.push(item);
            insertedIds[i] = item.id || item.jobId || i;
          });
          return { acknowledged: true, insertedCount: docs.length, insertedIds };
        },
        async findOne(filter: Record<string, unknown>) {
          return list.find((i) => matchDoc(i, filter)) ?? null;
        },
        async updateOne(
          filter: Record<string, unknown>,
          update: Record<string, unknown>,
          options?: { upsert?: boolean }
        ) {
          const item = list.find((i) => matchDoc(i, filter));
          if (!item) {
            if (options?.upsert) {
              list.push({ ...filter, ...((update.$set as Record<string, unknown>) || {}) });
              return {
                matchedCount: 0,
                modifiedCount: 1,
                upsertedCount: 1,
                upsertedId: 'upserted',
              };
            }
            return { matchedCount: 0, modifiedCount: 0 };
          }
          applyUpdate(item, update);
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async findOneAndUpdate(
          filter: Record<string, unknown>,
          update: Record<string, unknown>,
          options?: { upsert?: boolean; sort?: Record<string, 1 | -1> }
        ) {
          const matches = list.filter((i) => matchDoc(i, filter));
          if (options?.sort && matches.length > 1) {
            const [key, dir] = Object.entries(options.sort)[0] ?? [];
            if (key)
              matches.sort((a, b) => compareSortValues(a[key], b[key]) * (dir === -1 ? -1 : 1));
          }
          let item = matches[0];
          if (!item) {
            if (!options?.upsert) return null;
            item = { ...filter, ...((update.$setOnInsert as Record<string, unknown>) || {}) };
            list.push(item);
          }
          applyUpdate(item, update);
          return { ...item };
        },
        find(filter: Record<string, unknown>) {
          const matched = list.filter((i) => matchDoc(i, filter));
          const cursor = {
            sort: (spec?: Record<string, 1 | -1>) => {
              if (spec) {
                const entries = Object.entries(spec);
                if (entries.length > 0) {
                  matched.sort((a, b) => {
                    for (const [key, dir] of entries) {
                      const cmp = compareSortValues(a[key], b[key]);
                      if (cmp !== 0) return cmp * (dir === -1 ? -1 : 1);
                    }
                    return 0;
                  });
                }
              }
              return cursor;
            },
            skip: (n?: number) => (n !== undefined && matched.splice(0, n), cursor),
            limit: (n?: number) => (n !== undefined && matched.splice(n), cursor),
            toArray: async () => matched.map((i) => ({ ...i })),
          };
          return cursor;
        },
        async countDocuments(filter: Record<string, unknown> = {}) {
          return list.filter((i) => matchDoc(i, filter)).length;
        },
        async deleteOne(filter: Record<string, unknown>) {
          const idx = list.findIndex((i) => matchDoc(i, filter));
          if (idx === -1) return { deletedCount: 0 };
          list.splice(idx, 1);
          return { deletedCount: 1 };
        },
        async findOneAndDelete(filter: Record<string, unknown>) {
          const idx = list.findIndex((i) => matchDoc(i, filter));
          if (idx === -1) return null;
          const [removed] = list.splice(idx, 1);
          return removed ? { ...removed } : null;
        },
        async deleteMany(filter: Record<string, unknown>) {
          const before = list.length;
          for (let i = list.length - 1; i >= 0; i--)
            if (matchDoc(list[i], filter)) list.splice(i, 1);
          return { deletedCount: before - list.length };
        },
        async updateMany(filter: Record<string, unknown>, update: Record<string, unknown>) {
          const matched = list.filter((i) => matchDoc(i, filter));
          matched.forEach((item) => applyUpdate(item, update));
          return { matchedCount: matched.length, modifiedCount: matched.length };
        },
        async createIndexes() {
          return [];
        },
        aggregate(pipeline: Array<Record<string, unknown>>) {
          return {
            toArray: async () => runMockAggregation(list, pipeline, matchDoc),
          };
        },
      };
    },
  } as unknown as Db;

  return { db, ...cols };
}

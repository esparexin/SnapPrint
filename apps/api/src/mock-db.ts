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

function toComparableNumber(val: unknown): number {
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) return new Date(val).getTime();
  return typeof val === 'number' ? val : NaN;
}

function matchComparisonOp(actual: unknown, op: string, target: unknown): boolean {
  const a = toComparableNumber(actual);
  const b = toComparableNumber(target);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  if (op === '$gt') return a > b;
  if (op === '$gte') return a >= b;
  return op === '$lt' ? a < b : op === '$lte' ? a <= b : false;
}

function matchDoc(item: Record<string, unknown>, filter: Record<string, unknown> = {}): boolean {
  for (const [k, v] of Object.entries(filter)) {
    if (v === undefined) continue;
    if (k === '$or' && Array.isArray(v)) {
      if (!v.some((sub) => matchDoc(item, sub as Record<string, unknown>))) return false;
      continue;
    }
    if (typeof v === 'object' && v !== null && !(v instanceof Date)) {
      const obj = v as Record<string, unknown>;
      let hasOp = false;
      if ('$exists' in obj) {
        hasOp = true;
        if ((item[k] !== undefined) !== Boolean(obj.$exists)) return false;
      }
      if ('$in' in obj && Array.isArray(obj.$in)) {
        hasOp = true;
        if (!obj.$in.includes(item[k])) return false;
      }
      if ('$nin' in obj && Array.isArray(obj.$nin)) {
        hasOp = true;
        if (obj.$nin.includes(item[k])) return false;
      }
      if ('$ne' in obj) {
        hasOp = true;
        if (item[k] === obj.$ne) return false;
      }
      if ('$regex' in obj) {
        hasOp = true;
        const reg = obj.$regex instanceof RegExp ? obj.$regex : new RegExp(String(obj.$regex), 'i');
        if (!reg.test(String(item[k] ?? ''))) return false;
      }
      for (const op of ['$gt', '$gte', '$lt', '$lte'] as const) {
        if (op in obj && !matchComparisonOp(item[k], op, obj[op])) return false;
        if (op in obj) hasOp = true;
      }
      if (hasOp) continue;
    }
    if (item[k] !== v) return false;
  }
  return true;
}

function compareSortValues(left: unknown, right: unknown): number {
  const a = left instanceof Date ? left.getTime() : left;
  const b = right instanceof Date ? right.getTime() : right;
  if (a === b || (a == null && b == null)) return 0;
  return a == null ? -1 : b == null ? 1 : a < b ? -1 : 1;
}

function applyUpdate(item: Record<string, unknown>, update: Record<string, unknown>) {
  if (update.$set) Object.assign(item, update.$set);
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc as Record<string, number>)) {
      item[k] = ((item[k] as number) ?? 0) + v;
    }
  }
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push as Record<string, unknown>)) {
      ((item[k] as unknown[]) ??= []).push(v);
    }
  }
  if (update.$addToSet) {
    for (const [k, v] of Object.entries(update.$addToSet as Record<string, unknown>)) {
      const arr = ((item[k] as unknown[]) ??= []);
      if (!arr.includes(v)) arr.push(v);
    }
  }
  if (update.$pull) {
    for (const [k, v] of Object.entries(update.$pull as Record<string, unknown>)) {
      if (Array.isArray(item[k])) item[k] = (item[k] as unknown[]).filter((el) => el !== v);
    }
  }
  if (update.$unset) {
    for (const k of Object.keys(update.$unset as Record<string, unknown>)) delete item[k];
  }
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
          options?: { upsert?: boolean }
        ) {
          let item = list.find((i) => matchDoc(i, filter));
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
                const [key, dir] = Object.entries(spec)[0] ?? [];
                if (key)
                  matched.sort((a, b) => compareSortValues(a[key], b[key]) * (dir === -1 ? -1 : 1));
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

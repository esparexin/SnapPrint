import { Db } from 'mongodb';
import {
  ListPlatformAuditLogsQuery,
  ListPlatformAuditLogsQuerySchema,
  ListPlatformAuditLogsResponse,
  ListPlatformAuditLogsResponseSchema,
  PlatformAuditEntry,
  PlatformStudioItem,
  StudioStatus,
} from '@snapprint/contracts';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';
import { toPlatformStudioItem } from './platform-admin.repository.js';

export const AUDIT_LOGS_COLLECTION = 'platform_audit_logs';

export interface PlatformAuditLogDocument {
  id: string;
  timestamp: Date;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function updateStudioStatusWithAudit(
  db: Db,
  studioId: string,
  newStatus: StudioStatus,
  actorId: string,
  reason?: string
): Promise<PlatformStudioItem | null> {
  const existing = (await db
    .collection(STUDIOS_COLLECTION)
    .findOne({ id: studioId }, { projection: { _id: 0 } })) as unknown as StudioDocument | null;

  if (!existing) return null;

  const now = new Date();
  await db
    .collection(STUDIOS_COLLECTION)
    .updateOne({ id: studioId }, { $set: { status: newStatus, updatedAt: now } });

  const auditEntry: PlatformAuditLogDocument = {
    id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    timestamp: now,
    actorId,
    action: 'studio.status_change',
    targetType: 'studio',
    targetId: studioId,
    reason: reason || undefined,
    metadata: { previousStatus: existing.status, newStatus },
  };

  await db.collection(AUDIT_LOGS_COLLECTION).insertOne(auditEntry);
  return toPlatformStudioItem({ ...existing, status: newStatus, updatedAt: now });
}

function pickMetaLabel(metadata?: Record<string, unknown>): string | undefined {
  if (!metadata) return undefined;
  for (const key of ['studioName', 'name', 'email', 'newEmail', 'planName', 'printerName']) {
    const val = metadata[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return undefined;
}

export async function listPlatformAuditLogs(
  db: Db,
  queryInput: number | Partial<ListPlatformAuditLogsQuery> = {}
): Promise<ListPlatformAuditLogsResponse> {
  const normalized = typeof queryInput === 'number' ? { limit: queryInput } : queryInput;
  const query = ListPlatformAuditLogsQuerySchema.parse(normalized);
  const limit = query.limit ?? 50;
  const skip = query.skip ?? 0;

  const filter: Record<string, unknown> = {};
  if (query.action && query.action !== 'all') filter.action = query.action;
  if (query.targetType && query.targetType !== 'all') filter.targetType = query.targetType;
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    filter.$or = [
      { action: regex },
      { targetId: regex },
      { targetType: regex },
      { reason: regex },
      { 'metadata.studioName': regex },
      { 'metadata.name': regex },
      { 'metadata.email': regex },
      { 'metadata.planName': regex },
    ];
  }

  const [logs, total] = await Promise.all([
    db
      .collection(AUDIT_LOGS_COLLECTION)
      .find(filter, { projection: { _id: 0 } })
      .sort({ timestamp: -1, id: 1 })
      .skip(skip)
      .limit(limit)
      .toArray() as unknown as Promise<PlatformAuditLogDocument[]>,
    db.collection(AUDIT_LOGS_COLLECTION).countDocuments(filter),
  ]);

  const userIds = new Set<string>();
  const studioIds = new Set<string>();
  const planIds = new Set<string>();
  for (const doc of logs) {
    if (doc.actorId && doc.actorId !== 'system') userIds.add(doc.actorId);
    if (doc.targetId && !pickMetaLabel(doc.metadata)) {
      if (doc.targetType === 'user') userIds.add(doc.targetId);
      else if (doc.targetType === 'studio') studioIds.add(doc.targetId);
      else if (doc.targetType === 'subscription_plan' || doc.targetType === 'plan') {
        planIds.add(doc.targetId);
      }
    }
  }

  const [users, studios, plans] = await Promise.all([
    userIds.size > 0
      ? db
          .collection('users')
          .find(
            { id: { $in: Array.from(userIds) } },
            { projection: { _id: 0, id: 1, name: 1, email: 1 } }
          )
          .toArray()
      : Promise.resolve([]),
    studioIds.size > 0
      ? db
          .collection(STUDIOS_COLLECTION)
          .find({ id: { $in: Array.from(studioIds) } }, { projection: { _id: 0, id: 1, name: 1 } })
          .toArray()
      : Promise.resolve([]),
    planIds.size > 0
      ? db
          .collection('subscription_plans')
          .find({ id: { $in: Array.from(planIds) } }, { projection: { _id: 0, id: 1, name: 1 } })
          .toArray()
      : Promise.resolve([]),
  ]);

  const userMap = new Map<string, string>();
  for (const u of users) {
    const label =
      typeof u.name === 'string' && u.name.trim()
        ? u.name.trim()
        : typeof u.email === 'string'
          ? u.email.trim()
          : undefined;
    if (label) userMap.set(u.id as string, label);
  }
  const studioMap = new Map<string, string>();
  for (const s of studios) {
    if (typeof s.name === 'string' && s.name.trim()) studioMap.set(s.id as string, s.name.trim());
  }
  const planMap = new Map<string, string>();
  for (const p of plans) {
    if (typeof p.name === 'string' && p.name.trim()) planMap.set(p.id as string, p.name.trim());
  }

  const auditLogs: PlatformAuditEntry[] = logs.map((doc) => {
    const actorMeta =
      typeof doc.metadata?.actorName === 'string' && doc.metadata.actorName.trim()
        ? doc.metadata.actorName.trim()
        : typeof doc.metadata?.actorEmail === 'string' && doc.metadata.actorEmail.trim()
          ? doc.metadata.actorEmail.trim()
          : undefined;
    const liveActor = userMap.get(doc.actorId);
    const actorLabel =
      doc.actorId === 'system'
        ? 'System'
        : (actorMeta ?? (liveActor ? `${liveActor} (current)` : 'Unknown Actor'));
    const metaLabel = pickMetaLabel(doc.metadata);
    const liveTarget =
      doc.targetType === 'studio'
        ? studioMap.get(doc.targetId)
        : doc.targetType === 'user'
          ? userMap.get(doc.targetId)
          : doc.targetType === 'subscription_plan' || doc.targetType === 'plan'
            ? planMap.get(doc.targetId)
            : undefined;
    const targetLabel =
      metaLabel ??
      (liveTarget ? `${liveTarget} (current)` : `Unavailable ${doc.targetType.replace(/_/g, ' ')}`);

    return {
      id: doc.id,
      timestamp: toIsoString(doc.timestamp),
      actorId: doc.actorId,
      actorLabel,
      action: doc.action,
      targetType: doc.targetType,
      targetId: doc.targetId,
      targetLabel,
      reason: doc.reason,
      metadata: doc.metadata,
    };
  });

  return ListPlatformAuditLogsResponseSchema.parse({ auditLogs, total });
}

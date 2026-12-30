import { Db } from 'mongodb';
import {
  ADMIN_STUDIO_OPTIONS_MAX,
  ListPlatformStudioOptionsQuery,
  ListPlatformStudioOptionsQuerySchema,
  ListPlatformStudioOptionsResponse,
  ListPlatformStudioOptionsResponseSchema,
} from '@snapprint/contracts';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function buildStudioDirectoryFilter(
  db: Db,
  query: { status?: string; search?: string }
): Promise<Record<string, unknown>> {
  const filter: Record<string, unknown> = {};
  if (query.status === 'pending_onboarding') {
    filter.status = { $in: ['onboarding', 'pending_review'] };
  } else if (query.status) {
    filter.status = query.status;
  }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
    const owners = await db
      .collection('users')
      .find({ $or: [{ name: regex }, { email: regex }] }, { projection: { _id: 0, id: 1 } })
      .limit(200)
      .toArray();
    const ownerIds = owners.map((u) => u.id as string).filter(Boolean);
    filter.$or = [
      { name: regex },
      { slug: regex },
      { contactEmail: regex },
      { 'settings.contactEmail': regex },
      ...(ownerIds.length > 0 ? [{ ownerUserId: { $in: ownerIds } }] : []),
    ];
  }
  return filter;
}

export async function listPlatformStudioOptions(
  db: Db,
  queryInput: Partial<ListPlatformStudioOptionsQuery> = {}
): Promise<ListPlatformStudioOptionsResponse> {
  const query = ListPlatformStudioOptionsQuerySchema.parse(queryInput);
  const limit = Math.min(query.limit ?? ADMIN_STUDIO_OPTIONS_MAX, ADMIN_STUDIO_OPTIONS_MAX);
  const skip = Math.max(0, query.skip ?? 0);
  const filter: Record<string, unknown> = {};

  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    filter.$or = [{ name: regex }, { slug: regex }];
  }

  const [studios, total] = await Promise.all([
    db
      .collection<StudioDocument>(STUDIOS_COLLECTION)
      .find(filter, { projection: { _id: 0, id: 1, slug: 1, name: 1, status: 1 } })
      .sort({ name: 1, id: 1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    db.collection(STUDIOS_COLLECTION).countDocuments(filter),
  ]);

  const sIds = studios.map((s) => s.id);
  const printers =
    sIds.length > 0
      ? await db
          .collection('studio_printers')
          .find({ studioId: { $in: sIds } }, { projection: { _id: 0, studioId: 1 } })
          .toArray()
      : [];

  const printerMap = new Map<string, number>();
  for (const p of printers) {
    const sId = (p as { studioId?: string }).studioId;
    if (sId) printerMap.set(sId, (printerMap.get(sId) ?? 0) + 1);
  }

  return ListPlatformStudioOptionsResponseSchema.parse({
    studios: studios.map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      status: s.status,
      printerCount: printerMap.get(s.id) ?? 0,
    })),
    total,
  });
}

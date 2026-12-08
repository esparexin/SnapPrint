import crypto from 'node:crypto';
import { Db } from 'mongodb';
import {
  AdminStudioPrintSettingsRequest,
  CreateCustomPaperSizeRequest,
  CustomPaperSize,
  UpdateCustomPaperSizeRequest,
} from '@snapprint/contracts';
import {
  createCustomPaperSize,
  deleteCustomPaperSize,
  updateCustomPaperSize,
} from './custom-paper-size.repository.js';
import { AUDIT_LOGS_COLLECTION } from './platform-admin-audit.repository.js';
import {
  findStudioPrinterById,
  PRINTERS_COLLECTION,
  StudioPrinterDocument,
} from './printer.repository.js';
import { omitLegacyQuotaSetting } from './printer-allowance.repository.js';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';

export async function recordAdminAudit(
  db: Db,
  actorId: string,
  action: string,
  targetType: string,
  targetId: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  await db.collection(AUDIT_LOGS_COLLECTION).insertOne({
    id: `audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    timestamp: new Date(),
    actorId,
    action,
    targetType,
    targetId,
    metadata,
  });
}

export async function markStudioAdminManaged(db: Db, studioId: string): Promise<void> {
  const studio = (await db
    .collection(STUDIOS_COLLECTION)
    .findOne({ id: studioId }, { projection: { _id: 0, settings: 1 } })) as StudioDocument | null;
  if (!studio) return;
  await db.collection(STUDIOS_COLLECTION).updateOne(
    { id: studioId },
    {
      $set: {
        settings: { ...studio.settings, adminManagedConfig: true },
        updatedAt: new Date(),
      },
    }
  );
}

export async function adminCreateCustomPaperSizeWithAudit(
  db: Db,
  studioId: string,
  printerId: string,
  input: Omit<CreateCustomPaperSizeRequest, 'printerId'>,
  actorId: string
): Promise<CustomPaperSize | null> {
  const printer = await findStudioPrinterById(db, studioId, printerId);
  if (!printer) return null;

  const created = await createCustomPaperSize(db, studioId, { ...input, printerId });
  await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).updateOne(
    { studioId, id: printerId },
    {
      $set: {
        configLock: {
          managedByAdmin: true,
          paperSizesLocked: true,
          capabilitiesLocked: Boolean(printer.configLock?.capabilitiesLocked),
          updatedBy: actorId,
          updatedAt: new Date().toISOString(),
        },
        updatedAt: new Date(),
      },
    }
  );
  await markStudioAdminManaged(db, studioId);
  await recordAdminAudit(db, actorId, 'paper_size.created', 'studio', studioId, {
    printerId,
    paperSizeId: created.id,
    name: created.name,
  });
  return created;
}

export async function adminUpdateCustomPaperSizeWithAudit(
  db: Db,
  studioId: string,
  id: string,
  updates: UpdateCustomPaperSizeRequest,
  actorId: string
): Promise<CustomPaperSize | null> {
  const updated = await updateCustomPaperSize(db, studioId, id, updates);
  if (!updated) return null;

  await markStudioAdminManaged(db, studioId);
  await recordAdminAudit(db, actorId, 'paper_size.updated', 'studio', studioId, {
    paperSizeId: id,
    printerId: updated.printerId,
    isEnabled: updated.isEnabled,
  });
  return updated;
}

export async function adminDeleteCustomPaperSizeWithAudit(
  db: Db,
  studioId: string,
  id: string,
  actorId: string
): Promise<boolean> {
  const deleted = await deleteCustomPaperSize(db, studioId, id);
  if (!deleted) return false;
  await recordAdminAudit(db, actorId, 'paper_size.deleted', 'studio', studioId, {
    paperSizeId: id,
  });
  return true;
}

export async function adminUpdateStudioPrintSettingsWithAudit(
  db: Db,
  studioId: string,
  patch: AdminStudioPrintSettingsRequest,
  actorId: string
): Promise<StudioDocument | null> {
  const current = (await db
    .collection(STUDIOS_COLLECTION)
    .findOne({ id: studioId }, { projection: { _id: 0 } })) as StudioDocument | null;
  if (!current) return null;

  const hasEffectiveUpdate =
    patch.autoApproveOrders !== undefined ||
    patch.isAcceptingOrders !== undefined ||
    patch.adminManagedConfig !== undefined ||
    patch.printRates !== undefined;

  if (!hasEffectiveUpdate) {
    return {
      ...current,
      settings: omitLegacyQuotaSetting(current.settings),
    };
  }

  const nextSettings = { ...current.settings };
  if (patch.autoApproveOrders !== undefined)
    nextSettings.autoApproveOrders = patch.autoApproveOrders;
  if (patch.isAcceptingOrders !== undefined)
    nextSettings.isAcceptingOrders = patch.isAcceptingOrders;
  if (patch.adminManagedConfig !== undefined)
    nextSettings.adminManagedConfig = patch.adminManagedConfig;
  if (patch.printRates !== undefined) nextSettings.printRates = patch.printRates;

  await db
    .collection(STUDIOS_COLLECTION)
    .updateOne({ id: studioId }, { $set: { settings: nextSettings, updatedAt: new Date() } });
  await recordAdminAudit(db, actorId, 'studio.print_settings_updated', 'studio', studioId, {
    adminManagedConfig: nextSettings.adminManagedConfig,
  });

  const updated = (await db
    .collection(STUDIOS_COLLECTION)
    .findOne({ id: studioId }, { projection: { _id: 0 } })) as StudioDocument | null;
  if (!updated) return null;
  return {
    ...updated,
    settings: omitLegacyQuotaSetting(updated.settings),
  };
}

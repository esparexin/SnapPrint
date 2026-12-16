import crypto from 'node:crypto';
import { Db } from 'mongodb';
import {
  AdminStudioPrintSettingsRequest,
  CreateCustomPaperSizeRequest,
  CustomPaperSize,
  UpdateCustomPaperSizeRequest,
} from '@snapprint/contracts';
import { mergeAndValidatePrintRatesPatch, normalizeStudioPrintRates } from '@snapprint/domain';
import {
  createCustomPaperSize,
  deleteCustomPaperSize,
  updateCustomPaperSize,
} from './custom-paper-size.repository.js';
import { AUDIT_LOGS_COLLECTION } from './platform-admin-audit.repository.js';
import { findStudioPrinterById } from './printer.repository.js';
import { omitLegacyQuotaSetting } from './printer-allowance.repository.js';
import { PrintRatesValidationError } from './studio-payment-sync.js';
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
    .findOne(
      { id: studioId },
      { projection: { _id: 0, razorpayKeySecret: 0 } }
    )) as StudioDocument | null;
  if (!current) return null;

  const hasEffectiveUpdate =
    patch.autoApproveOrders !== undefined ||
    patch.isAcceptingOrders !== undefined ||
    patch.printRates !== undefined;

  if (!hasEffectiveUpdate) {
    const clean = omitLegacyQuotaSetting(current.settings);
    return {
      ...current,
      settings: {
        ...clean,
        ...(clean?.printRates !== undefined
          ? { printRates: normalizeStudioPrintRates(clean.printRates) }
          : {}),
      },
    };
  }

  const nextSettings = { ...current.settings };
  if (patch.autoApproveOrders !== undefined)
    nextSettings.autoApproveOrders = patch.autoApproveOrders;
  if (patch.isAcceptingOrders !== undefined)
    nextSettings.isAcceptingOrders = patch.isAcceptingOrders;
  if (patch.printRates !== undefined) {
    const merged = mergeAndValidatePrintRatesPatch({
      existingRates: current.settings?.printRates,
      incomingRates: patch.printRates,
    });
    if (!merged.ok) throw new PrintRatesValidationError(merged.message, merged.issues);
    nextSettings.printRates = merged.rates;
  }

  await db
    .collection(STUDIOS_COLLECTION)
    .updateOne({ id: studioId }, { $set: { settings: nextSettings, updatedAt: new Date() } });
  await recordAdminAudit(db, actorId, 'studio.print_settings_updated', 'studio', studioId, {
    autoApproveOrders: nextSettings.autoApproveOrders,
    isAcceptingOrders: nextSettings.isAcceptingOrders,
  });

  const updated = (await db
    .collection(STUDIOS_COLLECTION)
    .findOne(
      { id: studioId },
      { projection: { _id: 0, razorpayKeySecret: 0 } }
    )) as StudioDocument | null;
  if (!updated) return null;
  const clean = omitLegacyQuotaSetting(updated.settings);
  return {
    ...updated,
    settings: {
      ...clean,
      ...(clean?.printRates !== undefined
        ? { printRates: normalizeStudioPrintRates(clean.printRates) }
        : {}),
    },
  };
}

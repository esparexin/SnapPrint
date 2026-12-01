import { Db } from 'mongodb';
import {
  AdminCreatePrinterRequest,
  AdminPrinterConfigItem,
  AdminStudioPrintersResponse,
  AdminStudioPrintersResponseSchema,
  AdminUpdatePrinterRequest,
  CustomPaperSize,
} from '@snapprint/contracts';
import { listCustomPaperSizes } from './custom-paper-size.repository.js';
import {
  markStudioAdminManaged,
  recordAdminAudit,
} from './platform-admin-paper-size.repository.js';
import { createAdminStudioPrinter, updateAdminStudioPrinter } from './printer-config.repository.js';
import {
  deleteStudioPrinter,
  getStudioFleetAllowance,
  listStudioDevices,
  listStudioPrintersWithLiveness,
  StudioPrinterDocument,
} from './printer.repository.js';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';

export {
  adminCreateCustomPaperSizeWithAudit,
  adminDeleteCustomPaperSizeWithAudit,
  adminUpdateCustomPaperSizeWithAudit,
  adminUpdateStudioPrintSettingsWithAudit,
} from './platform-admin-paper-size.repository.js';

function normalizeRole(
  role: unknown,
  isColorSupported: boolean
): 'active_bw' | 'active_color' | 'standby' {
  if (role === 'active_bw' || role === 'active_color' || role === 'standby') return role;
  if (role === 'primary') return isColorSupported ? 'active_color' : 'active_bw';
  return 'standby';
}

function toAdminPrinterItem(
  p: StudioPrinterDocument,
  customSizes: CustomPaperSize[]
): AdminPrinterConfigItem {
  const isColor = Boolean(p.isColorSupported);
  return {
    id: p.id,
    studioId: p.studioId,
    deviceId: p.deviceId,
    name: p.name || p.id,
    driverName: p.driverName || p.name || 'Generic Driver',
    role: normalizeRole(p.role, isColor),
    isColorSupported: isColor,
    supportedPaperSizes: p.supportedPaperSizes?.length ? p.supportedPaperSizes : ['A4'],
    duplexSupport: p.duplexSupport || 'unknown',
    supportedDuplexSizes: p.supportedDuplexSizes || [],
    capabilityProvenance: p.capabilityProvenance || 'unverified',
    status: p.status || 'offline',
    isDefaultOsPrinter: Boolean(p.isDefaultOsPrinter),
    isEnabled: p.isEnabled !== false,
    assignmentType: p.assignmentType || 'agent_discovered',
    configLock: p.configLock,
    printRates: p.printRates,
    customPaperSizes: customSizes.filter((c) => c.printerId === p.id),
    lastSeenAt: new Date(p.lastSeenAt || Date.now()).toISOString(),
  };
}

export async function getAdminStudioPrintersView(
  db: Db,
  studioId: string
): Promise<AdminStudioPrintersResponse | null> {
  const studio = (await db
    .collection(STUDIOS_COLLECTION)
    .findOne({ id: studioId }, { projection: { _id: 0 } })) as StudioDocument | null;
  if (!studio) return null;

  const [printers, allowance, customSizes, devices] = await Promise.all([
    listStudioPrintersWithLiveness(db, studioId),
    getStudioFleetAllowance(db, studioId),
    listCustomPaperSizes(db, studioId),
    listStudioDevices(db, studioId),
  ]);

  const now = Date.now();
  return AdminStudioPrintersResponseSchema.parse({
    studio: {
      id: studio.id,
      slug: studio.slug,
      name: studio.name,
      status: studio.status,
      currency: studio.settings?.currency || 'INR',
      maxActivePrinters: studio.settings?.maxActivePrinters,
      autoApproveOrders: studio.settings?.autoApproveOrders ?? false,
      isAcceptingOrders: studio.settings?.isAcceptingOrders ?? true,
      adminManagedConfig: studio.settings?.adminManagedConfig ?? false,
      printRates: studio.settings?.printRates,
    },
    allowance: {
      registeredCount: allowance.registeredCount,
      activeCount: allowance.activeCount,
      maxActivePrinters: allowance.maxActivePrinters,
      remainingActiveCapacity: allowance.remainingActiveCapacity,
      isLimitReached: allowance.isLimitReached,
    },
    printers: printers.map((p) => toAdminPrinterItem(p, customSizes)),
    devices: devices.map((d) => ({
      deviceId: d.deviceId,
      hostname: d.hostname,
      osPlatform: d.osPlatform,
      agentVersion: d.agentVersion,
      status: d.status,
      isOnline: now - new Date(d.lastHeartbeatAt).getTime() < 120_000 && d.status === 'active',
      lastHeartbeatAt: new Date(d.lastHeartbeatAt).toISOString(),
    })),
  });
}

export async function adminCreatePrinterWithAudit(
  db: Db,
  studioId: string,
  input: AdminCreatePrinterRequest,
  actorId: string
): Promise<AdminPrinterConfigItem | null> {
  const studio = await db
    .collection(STUDIOS_COLLECTION)
    .findOne({ id: studioId }, { projection: { _id: 0, id: 1 } });
  if (!studio) return null;

  const created = await createAdminStudioPrinter(db, studioId, input, actorId);
  await markStudioAdminManaged(db, studioId);
  await recordAdminAudit(db, actorId, 'printer.assigned', 'studio', studioId, {
    printerId: created.id,
    name: created.name,
    role: created.role,
  });
  return toAdminPrinterItem(created, []);
}

export async function adminUpdatePrinterWithAudit(
  db: Db,
  studioId: string,
  printerId: string,
  patch: AdminUpdatePrinterRequest,
  actorId: string
): Promise<AdminPrinterConfigItem | null> {
  const updated = await updateAdminStudioPrinter(db, studioId, printerId, patch, actorId);
  if (!updated) return null;

  await markStudioAdminManaged(db, studioId);
  const customSizes = await listCustomPaperSizes(db, studioId, printerId);
  await recordAdminAudit(db, actorId, 'printer.config_updated', 'studio', studioId, {
    printerId,
    isEnabled: updated.isEnabled,
    role: updated.role,
    supportedPaperSizes: updated.supportedPaperSizes,
  });
  return toAdminPrinterItem(updated, customSizes);
}

export async function adminDeletePrinterWithAudit(
  db: Db,
  studioId: string,
  printerId: string,
  actorId: string
): Promise<boolean> {
  const deleted = await deleteStudioPrinter(db, studioId, printerId);
  if (!deleted) return false;
  await recordAdminAudit(db, actorId, 'printer.deleted', 'studio', studioId, { printerId });
  return true;
}

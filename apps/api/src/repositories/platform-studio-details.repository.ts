import { Db } from 'mongodb';
import {
  PlatformStudioDetailsResponse,
  PlatformStudioDetailsResponseSchema,
} from '@snapprint/contracts';
import { listCustomPaperSizes } from './custom-paper-size.repository.js';
import { computeStudioFleetAllowance } from './printer-allowance.repository.js';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';
import { normalizeOptionalString, toPlatformStudioItem } from './platform-admin.repository.js';
import { getAdminStudioPrintReportSummary } from './platform-admin-reports.repository.js';

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return new Date(val).toISOString();
  return new Date().toISOString();
}

function normalizeStudioLocation(location: StudioDocument['location']): StudioDocument['location'] {
  if (!location) return undefined;
  const state = normalizeOptionalString(location.state);
  const pincode = normalizeOptionalString(location.pincode);
  const addressLine = normalizeOptionalString(location.addressLine);
  return {
    city: location.city,
    ...(state ? { state } : {}),
    ...(pincode ? { pincode } : {}),
    ...(addressLine ? { addressLine } : {}),
  };
}

export async function getPlatformStudioDetails(
  db: Db,
  studioId: string
): Promise<PlatformStudioDetailsResponse | null> {
  const doc = (await db
    .collection(STUDIOS_COLLECTION)
    .findOne(
      { id: studioId },
      { projection: { _id: 0, razorpayKeySecret: 0 } }
    )) as unknown as StudioDocument | null;

  if (!doc) {
    return null;
  }

  const [owner, rawPrinters, rawDevices, rawSub, report, customSizes] = await Promise.all([
    doc.ownerUserId
      ? db
          .collection('users')
          .findOne(
            { id: doc.ownerUserId },
            { projection: { _id: 0, id: 1, name: 1, email: 1, phone: 1, status: 1, createdAt: 1 } }
          )
      : Promise.resolve(null),
    db
      .collection('studio_printers')
      .find(
        { studioId },
        {
          projection: {
            _id: 0,
            id: 1,
            name: 1,
            driverName: 1,
            role: 1,
            isColorSupported: 1,
            supportedPaperSizes: 1,
            duplexSupport: 1,
            supportedDuplexSizes: 1,
            capabilityProvenance: 1,
            isEnabled: 1,
            status: 1,
            isDefaultOsPrinter: 1,
            lastSeenAt: 1,
          },
        }
      )
      .toArray(),
    db
      .collection('agent_devices')
      .find(
        { studioId },
        {
          projection: {
            _id: 0,
            deviceId: 1,
            hostname: 1,
            osPlatform: 1,
            agentVersion: 1,
            status: 1,
            lastHeartbeatAt: 1,
            createdAt: 1,
          },
        }
      )
      .toArray(),
    db.collection('subscriptions').findOne({ studioId }, { projection: { _id: 0 } }),
    getAdminStudioPrintReportSummary(db, studioId),
    listCustomPaperSizes(db, studioId),
  ]);

  const isSubActive = rawSub?.expiresAt
    ? new Date(rawSub.expiresAt).getTime() > Date.now()
    : rawSub?.status === 'active';
  const subscription = rawSub
    ? {
        plan: rawSub.plan,
        status: (isSubActive ? 'active' : 'expired') as 'active' | 'expired',
        startsAt: rawSub.startsAt ? toIsoString(rawSub.startsAt) : undefined,
        expiresAt: rawSub.expiresAt ? toIsoString(rawSub.expiresAt) : undefined,
      }
    : null;

  const colorPrints = report?.pages.colorJobs ?? 0;
  const bwPrints = report?.pages.bwJobs ?? 0;
  const printStats = {
    totalCompletedPrints: report?.jobs.completed ?? 0,
    colorPrints,
    bwPrints,
    totalPagesPrinted: report?.pages.totalPagesPrinted ?? 0,
    singleSidedPrints: report?.pages.singleSidedJobs ?? 0,
    duplexPrints: report?.pages.duplexJobs ?? 0,
    totalChargesMinor: report?.financials.totalChargesMinor ?? 0,
    totalPaidMinor: report?.financials.totalPaidMinor ?? 0,
    pendingPaymentMinor: report?.financials.pendingPaymentsMinor ?? 0,
  };

  const studioItem = toPlatformStudioItem(
    doc,
    owner ? { name: owner.name, email: owner.email } : undefined,
    rawPrinters.length
  );

  const tagline = normalizeOptionalString(doc.tagline);
  const location = normalizeStudioLocation(doc.location);

  return PlatformStudioDetailsResponseSchema.parse({
    studio: {
      ...studioItem,
      tagline,
      location,
      currency: doc.settings?.currency || 'INR',
      maxActivePrinters: computeStudioFleetAllowance([]).maxActivePrinters,
      autoApproveOrders: doc.settings?.autoApproveOrders ?? false,
      payment: studioItem.payment,
    },
    owner: owner
      ? {
          id: owner.id || doc.ownerUserId || 'unknown',
          name: owner.name,
          email: owner.email,
          phone: normalizeOptionalString(owner.phone),
          status: owner.status || 'active',
          createdAt: toIsoString(owner.createdAt),
        }
      : null,
    subscription,
    printStats,
    printers: rawPrinters.map((p) => ({
      id: p.id,
      name: p.name || 'Unknown Printer',
      driverName: p.driverName || p.name || 'Generic Driver',
      role: p.role || 'standby',
      isColorSupported: Boolean(p.isColorSupported),
      supportedPaperSizes: Array.isArray(p.supportedPaperSizes) ? p.supportedPaperSizes : ['A4'],
      duplexSupport: p.duplexSupport,
      supportedDuplexSizes: Array.isArray(p.supportedDuplexSizes) ? p.supportedDuplexSizes : [],
      capabilityProvenance: p.capabilityProvenance,
      isEnabled: p.isEnabled !== false,
      status: p.status || 'online',
      isDefaultOsPrinter: Boolean(p.isDefaultOsPrinter),
      lastSeenAt: toIsoString(p.lastSeenAt),
      customPaperSizes: customSizes.filter((c) => c.printerId === p.id),
    })),
    devices: rawDevices.map((d) => ({
      deviceId: d.deviceId,
      hostname: d.hostname || 'Unknown Host',
      osPlatform: d.osPlatform || 'win32',
      agentVersion: d.agentVersion || '0.1.0',
      status: d.status || 'active',
      lastHeartbeatAt: toIsoString(d.lastHeartbeatAt),
      createdAt: toIsoString(d.createdAt),
    })),
  });
}

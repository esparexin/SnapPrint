import { Db } from 'mongodb';
import {
  CreateShopRequest,
  ShopPaymentSettings,
  StudioOnboardingProfile,
  StudioOnboardingProfileSchema,
  UpdateShopProfileRequest,
} from '@snapprint/contracts';
import { resolveStudioPaymentFlags } from '@snapprint/domain';
import { createUserMembership } from './membership.repository.js';
import { buildSyncedPaymentAndSettingsForProfile } from './studio-payment-sync.js';
import { STUDIOS_COLLECTION, StudioDocument, toStudioContract } from './studio.repository.js';

function cleanOpt(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function toStudioOnboardingProfile(
  doc: StudioDocument,
  readiness?: { canActivate: boolean; errors: string[] }
): StudioOnboardingProfile {
  const base = toStudioContract(doc);
  const contactPhone = cleanOpt(doc.contactPhone) ?? base.settings.contactPhone;
  const contactEmail = cleanOpt(doc.contactEmail) ?? base.settings.contactEmail;
  const city = cleanOpt(doc.location?.city);
  const location =
    doc.location && city && city.length >= 2
      ? {
          city,
          ...(cleanOpt(doc.location.state) ? { state: cleanOpt(doc.location.state) } : {}),
          ...(cleanOpt(doc.location.pincode) ? { pincode: cleanOpt(doc.location.pincode) } : {}),
          ...(cleanOpt(doc.location.addressLine)
            ? { addressLine: cleanOpt(doc.location.addressLine) }
            : {}),
        }
      : undefined;

  return StudioOnboardingProfileSchema.parse({
    ...base,
    ...(contactPhone ? { contactPhone } : {}),
    ...(contactEmail ? { contactEmail } : {}),
    ...(location ? { location } : {}),
    ...(doc.workingHours ? { workingHours: doc.workingHours } : {}),
    ...(doc.capabilities ? { capabilities: doc.capabilities } : {}),
    ...(readiness ? { readiness } : {}),
  });
}

export async function createStudioWithOnboarding(
  db: Db,
  input: CreateShopRequest,
  ownerUserId: string
): Promise<StudioOnboardingProfile> {
  const now = new Date();
  const id = `studio_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

  const initialFlags = resolveStudioPaymentFlags({ payment: input.payment });
  const doc: StudioDocument = {
    id,
    slug: input.slug,
    name: input.name,
    status: 'onboarding',
    ownerUserId,
    tagline: input.tagline,
    contactPhone: input.contactPhone,
    contactEmail: input.contactEmail,
    location: input.location,
    workingHours: input.workingHours,
    capabilities: input.capabilities,
    payment: input.payment,
    settings: {
      currency: 'INR',
      autoApproveOrders: false,
      counterPaymentEnabled: initialFlags.enableCounterPayment,
      onlinePaymentEnabled: initialFlags.enableOnlinePayment,
      paymentPolicy: initialFlags.paymentPolicy,
    },
    createdAt: now,
    updatedAt: now,
  };

  await db.collection<StudioDocument>(STUDIOS_COLLECTION).insertOne(doc);
  await createUserMembership(db, {
    userId: ownerUserId,
    studioId: id,
    role: 'studio_owner',
    status: 'active',
  });

  return toStudioOnboardingProfile(doc);
}

export async function findStudioDocumentById(db: Db, id: string): Promise<StudioDocument | null> {
  return db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .findOne({ id }, { projection: { _id: 0 } });
}

export async function findStudiosByOwnerUserId(
  db: Db,
  ownerUserId: string
): Promise<StudioOnboardingProfile[]> {
  const docs = await db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .find({ ownerUserId }, { projection: { _id: 0, razorpayKeySecret: 0 } })
    .toArray();
  return docs.map((d) => toStudioOnboardingProfile(d));
}

export async function updateStudioOnboardingProfile(
  db: Db,
  id: string,
  updates: UpdateShopProfileRequest
): Promise<StudioOnboardingProfile | null> {
  const current = await findStudioDocumentById(db, id);
  if (!current) return null;

  const now = new Date();
  const setPayload: Partial<StudioDocument> = {
    updatedAt: now,
  };
  const unsetPayload: Record<string, ''> = {};

  if (updates.name) setPayload.name = updates.name;
  if (updates.slug) setPayload.slug = updates.slug;
  if (updates.tagline !== undefined) {
    const cleanTagline = updates.tagline.trim();
    if (cleanTagline) setPayload.tagline = cleanTagline;
    else unsetPayload.tagline = '';
  }
  if (updates.contactPhone !== undefined) {
    const cleanPhone = updates.contactPhone.trim();
    if (cleanPhone) setPayload.contactPhone = cleanPhone;
    else {
      unsetPayload.contactPhone = '';
      if (current.settings?.contactPhone !== undefined) {
        unsetPayload['settings.contactPhone'] = '';
      }
    }
  }
  if (updates.contactEmail !== undefined) setPayload.contactEmail = updates.contactEmail;
  if (updates.location) {
    setPayload.location = { ...current.location, ...updates.location } as NonNullable<
      StudioDocument['location']
    >;
  }
  if (updates.workingHours) {
    setPayload.workingHours = {
      ...current.workingHours,
      ...updates.workingHours,
    } as NonNullable<StudioDocument['workingHours']>;
  }
  if (updates.capabilities) {
    setPayload.capabilities = {
      ...current.capabilities,
      ...updates.capabilities,
    } as NonNullable<StudioDocument['capabilities']>;
  }
  if (updates.payment) {
    const synced = buildSyncedPaymentAndSettingsForProfile(current, updates.payment);
    setPayload.payment = synced.payment;
    setPayload.settings = synced.settings;
  }

  const updateOps: { $set: Partial<StudioDocument>; $unset?: Record<string, ''> } = {
    $set: setPayload,
  };
  if (Object.keys(unsetPayload).length > 0) {
    updateOps.$unset = unsetPayload;
  }

  await db.collection<StudioDocument>(STUDIOS_COLLECTION).updateOne({ id }, updateOps);

  const updated = await db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .findOne({ id }, { projection: { _id: 0, razorpayKeySecret: 0 } });
  return updated ? toStudioOnboardingProfile(updated) : null;
}

export async function updateStudioRazorpayVerification(
  db: Db,
  id: string,
  isConfirmed: boolean,
  keyId?: string,
  keySecret?: string
): Promise<boolean> {
  const current = await findStudioDocumentById(db, id);
  if (!current) return false;

  const currentFlags = resolveStudioPaymentFlags({
    payment: current.payment,
    settings: current.settings,
  });

  const payment: ShopPaymentSettings = {
    ...current.payment,
    enableCounterPayment: currentFlags.enableCounterPayment,
    enableOnlinePayment: currentFlags.enableOnlinePayment,
    isRazorpayConfirmed: isConfirmed,
    ...(keyId ? { razorpayKeyId: keyId } : {}),
  };

  const updateFields: Record<string, unknown> = {
    payment,
    settings: {
      ...current.settings,
      currency: current.settings?.currency ?? 'INR',
      autoApproveOrders: current.settings?.autoApproveOrders ?? false,
      paymentPolicy: currentFlags.paymentPolicy,
      onlinePaymentEnabled: currentFlags.enableOnlinePayment,
      counterPaymentEnabled: currentFlags.enableCounterPayment,
    },
    updatedAt: new Date(),
  };
  if (keySecret) {
    updateFields.razorpayKeySecret = keySecret;
  }

  const result = await db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .updateOne({ id }, { $set: updateFields });

  return result.matchedCount > 0;
}

export async function activateStudio(db: Db, id: string): Promise<boolean> {
  const result = await db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .updateOne({ id }, { $set: { status: 'active', updatedAt: new Date() } });

  return result.matchedCount > 0;
}

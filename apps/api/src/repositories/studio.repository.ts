import { Db } from 'mongodb';
import {
  ShopCapabilitiesConfig,
  ShopLocation,
  ShopPaymentSettings,
  ShopWorkingHours,
  Studio,
  StudioIdSchema,
  StudioNameSchema,
  StudioSchema,
  StudioSettings,
  StudioSettingsSchema,
  StudioSlugSchema,
  StudioStatus,
  StudioStatusSchema,
  UpdateStudioSettingsRequest,
  z,
} from '@snapprint/contracts';
import { normalizeStudioPrintRates } from '@snapprint/domain';
import { omitLegacyQuotaSetting } from './printer-allowance.repository.js';
import { buildStudioProfileUpdateOps, prepareStudioSettingsPatch } from './studio-payment-sync.js';

export const STUDIOS_COLLECTION = 'studios';

export interface StudioDocument {
  id: string;
  slug: string;
  name: string;
  status: StudioStatus;
  settings: StudioSettings;
  ownerUserId?: string;
  tagline?: string;
  contactPhone?: string;
  contactEmail?: string;
  location?: ShopLocation;
  workingHours?: ShopWorkingHours;
  capabilities?: ShopCapabilitiesConfig;
  payment?: ShopPaymentSettings;
  razorpayKeySecret?: string;
  createdAt: Date;
  updatedAt: Date;
}

export const CreateStudioInputSchema = z.object({
  id: StudioIdSchema,
  slug: StudioSlugSchema,
  name: StudioNameSchema,
  status: StudioStatusSchema.optional().default('active'),
  settings: StudioSettingsSchema.optional().default({
    currency: 'INR',
    autoApproveOrders: false,
  }),
});

export type CreateStudioInput = z.input<typeof CreateStudioInputSchema>;

export function pickValidPhone(phone?: string): string | undefined {
  const trimmed = phone?.trim();
  return trimmed && trimmed.length >= 5 && trimmed.length <= 20 ? trimmed : undefined;
}

export function toStudioContract(doc: StudioDocument): Studio {
  const resolvedPhone =
    pickValidPhone(doc.settings?.contactPhone) ?? pickValidPhone(doc.contactPhone);
  const c = doc.capabilities;
  const capabilities = c
    ? {
        ...(typeof c.autoPrintMaxPages === 'number'
          ? { autoPrintMaxPages: c.autoPrintMaxPages }
          : {}),
        ...(typeof c.isAutoPrintEnabled === 'boolean'
          ? { isAutoPrintEnabled: c.isAutoPrintEnabled }
          : {}),
      }
    : undefined;
  return StudioSchema.parse({
    id: doc.id,
    slug: doc.slug,
    name: doc.name,
    status: doc.status,
    tagline: doc.tagline?.trim() || undefined,
    address: doc.location?.addressLine?.trim() || undefined,
    settings: doc.settings
      ? {
          ...omitLegacyQuotaSetting(doc.settings),
          ...(doc.settings.printRates !== undefined
            ? { printRates: normalizeStudioPrintRates(doc.settings.printRates) }
            : {}),
          contactPhone: resolvedPhone,
        }
      : doc.settings,
    ...(capabilities && Object.keys(capabilities).length > 0 ? { capabilities } : {}),
    payment: doc.payment
      ? {
          enableCounterPayment: Boolean(doc.payment.enableCounterPayment),
          enableOnlinePayment: Boolean(doc.payment.enableOnlinePayment),
          isRazorpayConfirmed: Boolean(doc.payment.isRazorpayConfirmed),
          ...(doc.payment.razorpayKeyId?.trim()
            ? { razorpayKeyId: doc.payment.razorpayKeyId.trim() }
            : {}),
        }
      : undefined,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  });
}

export async function createStudio(db: Db, input: CreateStudioInput): Promise<Studio> {
  const validated = CreateStudioInputSchema.parse(input);
  const now = new Date();
  const doc: StudioDocument = { ...validated, createdAt: now, updatedAt: now };
  await db.collection<StudioDocument>(STUDIOS_COLLECTION).insertOne(doc);
  return toStudioContract(doc);
}

export async function findStudioDocumentById(db: Db, id: string): Promise<StudioDocument | null> {
  return db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .findOne({ id }, { projection: { _id: 0 } });
}

export async function findStudioById(db: Db, id: string): Promise<Studio | null> {
  const doc = await findStudioDocumentById(db, id);
  return doc ? toStudioContract(doc) : null;
}

export async function findStudioDocumentBySlug(
  db: Db,
  slug: string
): Promise<StudioDocument | null> {
  const parsedSlug = StudioSlugSchema.safeParse(slug);
  if (!parsedSlug.success) return null;
  return db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .findOne({ slug: parsedSlug.data }, { projection: { _id: 0 } });
}

export async function findStudioBySlug(db: Db, slug: string): Promise<Studio | null> {
  const doc = await findStudioDocumentBySlug(db, slug);
  return doc ? toStudioContract(doc) : null;
}

export async function findStudiosByIds(db: Db, ids: string[]): Promise<Studio[]> {
  if (ids.length === 0) return [];
  const docs = await db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .find({ id: { $in: ids } }, { projection: { _id: 0 } })
    .toArray();
  return docs.map(toStudioContract);
}

export async function updateStudioSettings(
  db: Db,
  id: string,
  settings: UpdateStudioSettingsRequest
): Promise<Studio | null> {
  const currentDoc = await findStudioDocumentById(db, id);
  if (!currentDoc) return null;

  const synced = prepareStudioSettingsPatch(currentDoc, settings);
  if (!synced) return toStudioContract(currentDoc);
  await db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .updateOne({ id }, { $set: { ...synced, updatedAt: new Date() } });
  return findStudioById(db, id);
}

export async function updateStudioStatus(
  db: Db,
  id: string,
  status: StudioStatus
): Promise<boolean> {
  const result = await db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .updateOne({ id }, { $set: { status, updatedAt: new Date() } });
  return result.matchedCount > 0;
}

export interface UpdateStudioProfileFields {
  tagline?: string;
  contactPhone?: string;
  address?: string;
  isAcceptingOrders?: boolean;
  status?: StudioStatus;
  autoPrintMaxPages?: number;
  isAutoPrintEnabled?: boolean;
}

export async function updateStudioProfile(
  db: Db,
  id: string,
  fields: UpdateStudioProfileFields
): Promise<Studio | null> {
  const current = await findStudioDocumentById(db, id);
  if (!current) return null;
  const updateOps = buildStudioProfileUpdateOps(current, fields);
  await db.collection<StudioDocument>(STUDIOS_COLLECTION).updateOne({ id }, updateOps);
  return findStudioById(db, id);
}

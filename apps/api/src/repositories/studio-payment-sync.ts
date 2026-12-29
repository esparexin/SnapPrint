import {
  ShopPaymentSettings,
  StudioSettings,
  StudioSettingsSchema,
  UpdateStudioSettingsRequest,
} from '@snapprint/contracts';
import {
  mergeAndValidatePrintRatesPatch,
  normalizeStudioPrintRates,
  resolveStudioPaymentFlags,
} from '@snapprint/domain';
import { omitLegacyQuotaSetting } from './printer-allowance.repository.js';
import type { StudioDocument } from './studio.repository.js';

export class PrintRatesValidationError extends Error {
  constructor(
    message: string,
    public readonly issues: unknown[] = []
  ) {
    super(message);
    this.name = 'PrintRatesValidationError';
  }
}

export function buildSyncedPaymentAndSettingsForProfile(
  current: StudioDocument,
  incomingPayment: ShopPaymentSettings
): { payment: ShopPaymentSettings; settings: StudioSettings } {
  const isConfirmed = Boolean(current.payment?.isRazorpayConfirmed);
  const resolved = resolveStudioPaymentFlags({
    payment: {
      enableCounterPayment: incomingPayment.enableCounterPayment,
      enableOnlinePayment: Boolean(incomingPayment.enableOnlinePayment) && isConfirmed,
      isRazorpayConfirmed: isConfirmed,
    },
  });

  return {
    payment: {
      ...current.payment,
      enableCounterPayment: resolved.enableCounterPayment,
      enableOnlinePayment: resolved.enableOnlinePayment,
      isRazorpayConfirmed: isConfirmed,
      ...((incomingPayment.razorpayKeyId ?? current.payment?.razorpayKeyId)
        ? { razorpayKeyId: incomingPayment.razorpayKeyId ?? current.payment?.razorpayKeyId }
        : {}),
    },
    settings: {
      ...current.settings,
      currency: current.settings?.currency ?? 'INR',
      autoApproveOrders: current.settings?.autoApproveOrders ?? false,
      counterPaymentEnabled: resolved.enableCounterPayment,
      onlinePaymentEnabled: resolved.enableOnlinePayment,
      paymentPolicy: resolved.paymentPolicy,
    },
  };
}

export function buildSyncedPaymentAndSettingsOnSettingsPatch(
  currentDoc: StudioDocument,
  patch: Partial<StudioSettings>
): { settings: StudioSettings; payment?: ShopPaymentSettings } {
  const baseSettings = {
    ...currentDoc.settings,
    ...(currentDoc.settings?.printRates !== undefined
      ? { printRates: normalizeStudioPrintRates(currentDoc.settings.printRates) }
      : {}),
  };
  const baseNext = StudioSettingsSchema.parse({ ...baseSettings, ...patch });
  if (
    patch.counterPaymentEnabled === undefined &&
    patch.onlinePaymentEnabled === undefined &&
    patch.paymentPolicy === undefined
  ) {
    return { settings: baseNext };
  }

  const curFlags = resolveStudioPaymentFlags(currentDoc);
  const counterEnabled = patch.counterPaymentEnabled ?? curFlags.enableCounterPayment;
  const onlineEnabled = patch.onlinePaymentEnabled ?? curFlags.enableOnlinePayment;
  const resolved = resolveStudioPaymentFlags({
    payment: currentDoc.payment
      ? {
          ...currentDoc.payment,
          enableCounterPayment: counterEnabled,
          enableOnlinePayment: onlineEnabled,
        }
      : undefined,
    settings: {
      ...baseNext,
      counterPaymentEnabled: counterEnabled,
      onlinePaymentEnabled: onlineEnabled,
    },
  });

  return {
    settings: {
      ...baseNext,
      counterPaymentEnabled: resolved.enableCounterPayment,
      onlinePaymentEnabled: resolved.enableOnlinePayment,
      paymentPolicy: patch.paymentPolicy ?? resolved.paymentPolicy,
    },
    ...(currentDoc.payment
      ? {
          payment: {
            ...currentDoc.payment,
            enableCounterPayment: resolved.enableCounterPayment,
            enableOnlinePayment: resolved.enableOnlinePayment,
          },
        }
      : {}),
  };
}

export function prepareStudioSettingsPatch(
  currentDoc: StudioDocument,
  settings: UpdateStudioSettingsRequest
): { settings: StudioSettings; payment?: ShopPaymentSettings } | null {
  const { clearFirstPrintPrices, ...restSettings } = settings;
  const patch = omitLegacyQuotaSetting(restSettings);
  if (patch.printRates !== undefined || (clearFirstPrintPrices?.length ?? 0) > 0) {
    const merged = mergeAndValidatePrintRatesPatch({
      existingRates: currentDoc.settings?.printRates,
      incomingRates: patch.printRates,
      clearFirstPrintPrices,
    });
    if (!merged.ok) throw new PrintRatesValidationError(merged.message, merged.issues);
    patch.printRates = merged.rates;
  }
  if (Object.keys(patch).length === 0) return null;
  return buildSyncedPaymentAndSettingsOnSettingsPatch(currentDoc, patch);
}

export function buildStudioProfileUpdateOps(
  current: StudioDocument,
  fields: {
    tagline?: string;
    contactPhone?: string;
    address?: string;
    isAcceptingOrders?: boolean;
    status?: StudioDocument['status'];
    autoPrintMaxPages?: number;
    isAutoPrintEnabled?: boolean;
  }
): { $set: Record<string, unknown>; $unset?: Record<string, ''> } {
  const $set: Record<string, unknown> = { updatedAt: new Date() };
  const $unset: Record<string, ''> = {};
  if (fields.tagline !== undefined) {
    const clean = fields.tagline.trim();
    if (clean) $set.tagline = clean;
    else $unset.tagline = '';
  }
  if (fields.status !== undefined) $set.status = fields.status;
  if (fields.address !== undefined) {
    const cleanAddr = fields.address.trim();
    const loc = { ...current.location };
    if (cleanAddr) loc.addressLine = cleanAddr;
    else delete loc.addressLine;
    $set.location = loc;
  }
  if (fields.contactPhone !== undefined || fields.isAcceptingOrders !== undefined) {
    const nextSettings: StudioSettings = { ...current.settings };
    if (fields.isAcceptingOrders !== undefined) {
      nextSettings.isAcceptingOrders = fields.isAcceptingOrders;
    }
    if (fields.contactPhone !== undefined) {
      const cleanPhone = fields.contactPhone.trim();
      if (cleanPhone) {
        $set.contactPhone = cleanPhone;
        nextSettings.contactPhone =
          cleanPhone.length >= 5 && cleanPhone.length <= 20 ? cleanPhone : undefined;
      } else {
        $unset.contactPhone = '';
        delete nextSettings.contactPhone;
      }
    }
    $set.settings = nextSettings;
  }
  if (fields.autoPrintMaxPages !== undefined || fields.isAutoPrintEnabled !== undefined) {
    $set.capabilities = {
      supportsColor: current.capabilities?.supportsColor ?? true,
      supportsBlackAndWhite: current.capabilities?.supportsBlackAndWhite ?? true,
      supportedPaperSizes: current.capabilities?.supportedPaperSizes?.length
        ? current.capabilities.supportedPaperSizes
        : ['A4'],
      ...(current.capabilities?.autoPrintMaxPages !== undefined
        ? { autoPrintMaxPages: current.capabilities.autoPrintMaxPages }
        : {}),
      ...(current.capabilities?.isAutoPrintEnabled !== undefined
        ? { isAutoPrintEnabled: current.capabilities.isAutoPrintEnabled }
        : {}),
      ...(fields.autoPrintMaxPages !== undefined
        ? { autoPrintMaxPages: fields.autoPrintMaxPages }
        : {}),
      ...(fields.isAutoPrintEnabled !== undefined
        ? { isAutoPrintEnabled: fields.isAutoPrintEnabled }
        : {}),
    };
  }
  return Object.keys($unset).length > 0 ? { $set, $unset } : { $set };
}

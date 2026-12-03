import {
  StudioSubscriptionRecord,
  SubscriptionPlanDefinition,
  SubscriptionPlanDefinitionSchema,
  SubscriptionPlanId,
} from '@snapprint/contracts';
import { ApiClientError, ErrorFactory, requestApiJson } from './api-client.js';
export {
  loadRazorpayCheckoutScript,
  type RazorpayOptions,
  type RazorpayResponse,
} from './razorpay-checkout.js';

export class SubscriptionApiError extends ApiClientError {
  constructor(message: string, statusCode: number, code?: string) {
    super(message, statusCode, code);
    this.name = 'SubscriptionApiError';
  }
}

const createSubscriptionError: ErrorFactory<SubscriptionApiError> = (message, statusCode, code) =>
  new SubscriptionApiError(message, statusCode, code);

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  customFetch: typeof fetch = fetch
): Promise<T> {
  return requestApiJson<T, SubscriptionApiError>(endpoint, {
    method: options.method,
    body: options.body,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    },
    fetchImpl: customFetch,
    createError: createSubscriptionError,
  });
}

export interface PlanTierOption {
  id: SubscriptionPlanId;
  name: string;
  duration: string;
  price: string;
  perMonth: string;
  description?: string;
  popular?: boolean;
}

export function mapCatalogPlansToTierOptions(
  plans: SubscriptionPlanDefinition[]
): PlanTierOption[] {
  const paidPlans = plans
    .filter((p) => p.isActive && p.category === 'paid')
    .sort((a, b) => a.durationDays - b.durationDays);
  const longestId = paidPlans.length > 1 ? paidPlans[paidPlans.length - 1]?.id : undefined;

  return paidPlans.map((plan) => {
    const perMonth = Math.round(plan.priceRupees / Math.max(1, plan.durationDays / 30));
    return {
      id: plan.id,
      name: plan.name,
      duration: `${plan.durationDays} Days`,
      price: `₹${plan.priceRupees.toLocaleString('en-IN')}`,
      perMonth: `₹${perMonth.toLocaleString('en-IN')}/mo`,
      description: plan.description,
      popular: plan.id === longestId || plan.id === 'yearly',
    };
  });
}

export async function fetchStudioSubscription(
  studioId: string,
  customFetch?: typeof fetch
): Promise<{ subscription: StudioSubscriptionRecord | null }> {
  return requestJson<{ subscription: StudioSubscriptionRecord | null }>(
    `/studios/${encodeURIComponent(studioId)}/subscription`,
    { method: 'GET' },
    customFetch
  );
}

export async function fetchStudioSubscriptionPlans(
  studioId: string,
  customFetch?: typeof fetch
): Promise<{ plans: SubscriptionPlanDefinition[] }> {
  const res = await requestJson<{ plans: unknown[] }>(
    `/studios/${encodeURIComponent(studioId)}/subscription/plans`,
    { method: 'GET' },
    customFetch
  );
  return { plans: SubscriptionPlanDefinitionSchema.array().parse(res.plans ?? []) };
}

export async function activateStudioTrial(
  studioId: string,
  customFetch?: typeof fetch
): Promise<{ subscription: StudioSubscriptionRecord }> {
  return requestJson<{ subscription: StudioSubscriptionRecord }>(
    `/studios/${encodeURIComponent(studioId)}/subscription/trial`,
    { method: 'POST' },
    customFetch
  );
}

export interface CreateSubscriptionOrderResponse {
  subscriptionOrderId: string;
  gatewayOrderId: string;
  amountMinor: number;
  currency: string;
  keyId: string;
  plan: SubscriptionPlanId;
  durationDays: number;
}

export async function createSubscriptionOrder(
  studioId: string,
  plan: SubscriptionPlanId,
  customFetch?: typeof fetch
): Promise<CreateSubscriptionOrderResponse> {
  return requestJson<CreateSubscriptionOrderResponse>(
    `/studios/${encodeURIComponent(studioId)}/subscription/order`,
    { method: 'POST', body: JSON.stringify({ plan }) },
    customFetch
  );
}

export async function verifySubscriptionPayment(
  studioId: string,
  payload: { gatewayOrderId: string; gatewayPaymentId: string; gatewaySignature: string },
  customFetch?: typeof fetch
): Promise<{ subscription: StudioSubscriptionRecord }> {
  return requestJson<{ subscription: StudioSubscriptionRecord }>(
    `/studios/${encodeURIComponent(studioId)}/subscription/verify`,
    { method: 'POST', body: JSON.stringify(payload) },
    customFetch
  );
}

import {
  ActivateStudioTrialResponse,
  ActivateStudioTrialResponseSchema,
  ApiValidationIssue,
  CreateSubscriptionOrderResponse,
  CreateSubscriptionOrderResponseSchema,
  StudioSubscriptionResponse,
  StudioSubscriptionResponseSchema,
  SubscriptionPlanDefinition,
  SubscriptionPlanId,
  SubscriptionPlansResponse,
  SubscriptionPlansResponseSchema,
  VerifySubscriptionPaymentResponse,
  VerifySubscriptionPaymentResponseSchema,
} from '@snapprint/contracts';
import { ApiClientError, ErrorFactory, requestApiJson, SchemaParser } from './api-client.js';
export {
  loadRazorpayCheckoutScript,
  type RazorpayOptions,
  type RazorpayResponse,
} from './razorpay-checkout.js';

export class SubscriptionApiError extends ApiClientError {
  constructor(
    message: string,
    statusCode: number,
    code?: string,
    errors?: string[],
    issues?: ApiValidationIssue[]
  ) {
    super(message, statusCode, code, errors, issues);
    this.name = 'SubscriptionApiError';
  }
}

const createSubscriptionError: ErrorFactory<SubscriptionApiError> = (
  message,
  statusCode,
  code,
  errors,
  issues
) => new SubscriptionApiError(message, statusCode, code, errors, issues);

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {},
  customFetch: typeof fetch = fetch,
  schema?: SchemaParser<T>
): Promise<T> {
  return requestApiJson<T, SubscriptionApiError>(endpoint, {
    method: options.method,
    body: options.body,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...((options.headers as Record<string, string>) || {}),
    },
    fetchImpl: customFetch,
    createError: createSubscriptionError,
    schema,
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
): Promise<StudioSubscriptionResponse> {
  return requestJson<StudioSubscriptionResponse>(
    `/studios/${encodeURIComponent(studioId)}/subscription`,
    { method: 'GET' },
    customFetch,
    StudioSubscriptionResponseSchema
  );
}

export async function fetchStudioSubscriptionPlans(
  studioId: string,
  customFetch?: typeof fetch
): Promise<SubscriptionPlansResponse> {
  return requestJson<SubscriptionPlansResponse>(
    `/studios/${encodeURIComponent(studioId)}/subscription/plans`,
    { method: 'GET' },
    customFetch,
    SubscriptionPlansResponseSchema
  );
}

export async function activateStudioTrial(
  studioId: string,
  customFetch?: typeof fetch
): Promise<ActivateStudioTrialResponse> {
  return requestJson<ActivateStudioTrialResponse>(
    `/studios/${encodeURIComponent(studioId)}/subscription/trial`,
    { method: 'POST' },
    customFetch,
    ActivateStudioTrialResponseSchema
  );
}

export type { CreateSubscriptionOrderResponse };

export async function createSubscriptionOrder(
  studioId: string,
  plan: SubscriptionPlanId,
  customFetch?: typeof fetch
): Promise<CreateSubscriptionOrderResponse> {
  return requestJson<CreateSubscriptionOrderResponse>(
    `/studios/${encodeURIComponent(studioId)}/subscription/order`,
    { method: 'POST', body: JSON.stringify({ plan }) },
    customFetch,
    CreateSubscriptionOrderResponseSchema
  );
}

export async function verifySubscriptionPayment(
  studioId: string,
  payload: { gatewayOrderId: string; gatewayPaymentId: string; gatewaySignature: string },
  customFetch?: typeof fetch
): Promise<VerifySubscriptionPaymentResponse> {
  return requestJson<VerifySubscriptionPaymentResponse>(
    `/studios/${encodeURIComponent(studioId)}/subscription/verify`,
    { method: 'POST', body: JSON.stringify(payload) },
    customFetch,
    VerifySubscriptionPaymentResponseSchema
  );
}

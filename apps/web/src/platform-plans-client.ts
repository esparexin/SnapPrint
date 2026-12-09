import {
  CreateSubscriptionPlanRequest,
  SubscriptionNotificationRequest,
  SubscriptionPlanDefinition,
  UpdateSubscriptionPlanRequest,
} from '@snapprint/contracts';
import { adminRequestJson } from './platform-admin-client.js';

let plansCache: {
  timestamp: number;
  promise: Promise<{ plans: SubscriptionPlanDefinition[] }>;
} | null = null;

export function clearPlatformPlansCache(): void {
  plansCache = null;
}

export async function listPlatformSubscriptionPlans(): Promise<{
  plans: SubscriptionPlanDefinition[];
}> {
  const now = Date.now();
  if (plansCache && now - plansCache.timestamp < 10_000) {
    return plansCache.promise;
  }
  const promise = adminRequestJson<{ plans: SubscriptionPlanDefinition[] }>('/admin/plans', {
    method: 'GET',
  }).catch((err) => {
    if (plansCache?.promise === promise) plansCache = null;
    throw err;
  });
  plansCache = { timestamp: now, promise };
  return promise;
}

export async function createPlatformSubscriptionPlan(
  payload: CreateSubscriptionPlanRequest
): Promise<{ plan: SubscriptionPlanDefinition }> {
  clearPlatformPlansCache();
  return adminRequestJson<{ plan: SubscriptionPlanDefinition }>('/admin/plans', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updatePlatformSubscriptionPlan(
  planId: string,
  payload: UpdateSubscriptionPlanRequest
): Promise<{ plan: SubscriptionPlanDefinition }> {
  clearPlatformPlansCache();
  return adminRequestJson<{ plan: SubscriptionPlanDefinition }>(
    `/admin/plans/${encodeURIComponent(planId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
}

export async function deletePlatformSubscriptionPlan(
  planId: string
): Promise<{ success: boolean; deletedId: string }> {
  clearPlatformPlansCache();
  return adminRequestJson<{ success: boolean; deletedId: string }>(
    `/admin/plans/${encodeURIComponent(planId)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function notifyStudioSubscription(
  studioId: string,
  payload?: SubscriptionNotificationRequest
): Promise<{ success: boolean; delivered?: boolean; recipientEmail?: string; message: string }> {
  return adminRequestJson<{
    success: boolean;
    delivered?: boolean;
    recipientEmail?: string;
    message: string;
  }>(`/admin/studios/${encodeURIComponent(studioId)}/subscription/notify`, {
    method: 'POST',
    body: JSON.stringify(payload || { type: 'expiry_reminder' }),
  });
}

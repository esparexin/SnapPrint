import {
  CreateSubscriptionPlanRequest,
  SubscriptionNotificationRequest,
  SubscriptionPlanDefinition,
  SubscriptionPlansResponse,
  SubscriptionPlansResponseSchema,
  UpdateSubscriptionPlanRequest,
} from '@snapprint/contracts';
import { adminRequestJson } from './platform-admin-client.js';

import { adminRequestKey } from './admin-requests.js';

export function listPlatformSubscriptionPlans(
  signal?: AbortSignal
): Promise<SubscriptionPlansResponse> {
  return adminRequestJson(
    '/admin/plans',
    { method: 'GET', signal },
    fetch,
    SubscriptionPlansResponseSchema
  );
}

export async function createPlatformSubscriptionPlan(
  payload: CreateSubscriptionPlanRequest
): Promise<{ plan: SubscriptionPlanDefinition }> {
  return adminRequestJson<{ plan: SubscriptionPlanDefinition }>(
    '/admin/plans',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    fetch,
    undefined,
    [adminRequestKey('plans')]
  );
}

export async function updatePlatformSubscriptionPlan(
  planId: string,
  payload: UpdateSubscriptionPlanRequest
): Promise<{ plan: SubscriptionPlanDefinition }> {
  return adminRequestJson<{ plan: SubscriptionPlanDefinition }>(
    `/admin/plans/${encodeURIComponent(planId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    fetch,
    undefined,
    [adminRequestKey('plans')]
  );
}

export async function deletePlatformSubscriptionPlan(
  planId: string
): Promise<{ success: boolean; deletedId: string }> {
  return adminRequestJson<{ success: boolean; deletedId: string }>(
    `/admin/plans/${encodeURIComponent(planId)}`,
    {
      method: 'DELETE',
    },
    fetch,
    undefined,
    [adminRequestKey('plans')]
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

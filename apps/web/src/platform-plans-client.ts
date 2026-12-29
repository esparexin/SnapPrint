import {
  CreateSubscriptionPlanRequest,
  DeleteSubscriptionPlanResponse,
  DeleteSubscriptionPlanResponseSchema,
  SubscriptionNotificationRequest,
  SubscriptionNotificationResponse,
  SubscriptionNotificationResponseSchema,
  SubscriptionPlanMutationResponse,
  SubscriptionPlanMutationResponseSchema,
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
): Promise<SubscriptionPlanMutationResponse> {
  return adminRequestJson<SubscriptionPlanMutationResponse>(
    '/admin/plans',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    fetch,
    SubscriptionPlanMutationResponseSchema,
    [adminRequestKey('plans')]
  );
}

export async function updatePlatformSubscriptionPlan(
  planId: string,
  payload: UpdateSubscriptionPlanRequest
): Promise<SubscriptionPlanMutationResponse> {
  return adminRequestJson<SubscriptionPlanMutationResponse>(
    `/admin/plans/${encodeURIComponent(planId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    fetch,
    SubscriptionPlanMutationResponseSchema,
    [adminRequestKey('plans')]
  );
}

export async function deletePlatformSubscriptionPlan(
  planId: string
): Promise<DeleteSubscriptionPlanResponse> {
  return adminRequestJson<DeleteSubscriptionPlanResponse>(
    `/admin/plans/${encodeURIComponent(planId)}`,
    {
      method: 'DELETE',
    },
    fetch,
    DeleteSubscriptionPlanResponseSchema,
    [adminRequestKey('plans')]
  );
}

export async function notifyStudioSubscription(
  studioId: string,
  payload?: SubscriptionNotificationRequest
): Promise<SubscriptionNotificationResponse> {
  return adminRequestJson<SubscriptionNotificationResponse>(
    `/admin/studios/${encodeURIComponent(studioId)}/subscription/notify`,
    {
      method: 'POST',
      body: JSON.stringify(payload || { type: 'expiry_reminder' }),
    },
    fetch,
    SubscriptionNotificationResponseSchema
  );
}

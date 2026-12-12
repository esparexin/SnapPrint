'use client';

import { adminRequestKey, ADMIN_STALE_MS } from '../../src/admin-requests';
import { listPlatformSubscriptionPlans } from '../../src/platform-plans-client';
import { useServerRequest } from '../hooks/use-server-request';

export function useAdminPlanCatalog() {
  return useServerRequest(adminRequestKey('plans'), listPlatformSubscriptionPlans, {
    staleMs: ADMIN_STALE_MS,
  });
}

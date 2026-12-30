'use client';

import {
  ADMIN_REFERENCE_STALE_MS,
  ADMIN_RETAIN_MS,
  adminRequestKey,
} from '../../src/admin-requests';
import { listPlatformSubscriptionPlans } from '../../src/platform-plans-client';
import { useServerRequest } from '../hooks/use-server-request';

export function useAdminPlanCatalog() {
  return useServerRequest(adminRequestKey('plans'), listPlatformSubscriptionPlans, {
    staleMs: ADMIN_REFERENCE_STALE_MS,
    retainMs: ADMIN_RETAIN_MS,
  });
}

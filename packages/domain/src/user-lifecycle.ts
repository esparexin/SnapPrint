import type { UserRole } from '@snapprint/contracts';

export interface CanCloseUserAccountParams {
  role: UserRole;
  activeOrdersCount: number;
  activeJobsCount: number;
}

export interface CanCloseUserAccountResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Pure domain guard for validating account closure preconditions.
 * Prevents account deletion if the user is a platform admin (must use admin governance)
 * or if there are active in-flight customer orders or queued print jobs.
 */
export function canCloseUserAccount(params: CanCloseUserAccountParams): CanCloseUserAccountResult {
  if (params.role === 'platform_admin') {
    return {
      allowed: false,
      reason: 'Platform administrators cannot self-delete via operator portal.',
    };
  }

  if (params.activeOrdersCount > 0) {
    return {
      allowed: false,
      reason: `Cannot close account while you have ${params.activeOrdersCount} active or in-flight order(s).`,
    };
  }

  if (params.activeJobsCount > 0) {
    return {
      allowed: false,
      reason: `Cannot close account while you have ${params.activeJobsCount} active print job(s) in queue.`,
    };
  }

  return { allowed: true };
}

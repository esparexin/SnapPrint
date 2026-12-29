'use client';

import React from 'react';
import { FormAlert } from './form';

interface ShopProfileStatusBannersProps {
  studioLoading: boolean;
  studioError: string | null;
  onRetryStudio?: () => void;
  canManageStudio: boolean;
  formError: string | null;
  savedNotice: boolean;
}

export function ShopProfileStatusBanners({
  studioLoading,
  studioError,
  onRetryStudio,
  canManageStudio,
  formError,
  savedNotice,
}: ShopProfileStatusBannersProps) {
  return (
    <>
      {studioLoading && (
        <FormAlert
          variant="info"
          message="Loading shop settings..."
          style={{ marginBottom: '12px' }}
        />
      )}
      <FormAlert
        variant="error"
        message={studioError}
        onRetry={studioError ? onRetryStudio : undefined}
        retryLabel="Retry"
        style={{ marginBottom: '12px' }}
      />
      {!canManageStudio && (
        <FormAlert
          variant="info"
          message="View-only access: only shop owners can update shop profile and order preferences."
          style={{ marginBottom: '12px' }}
        />
      )}
      <FormAlert variant="error" message={formError} style={{ marginBottom: '12px' }} />
      <FormAlert
        variant="success"
        message={savedNotice ? 'Shop settings saved.' : null}
        style={{ marginBottom: '12px' }}
      />
    </>
  );
}

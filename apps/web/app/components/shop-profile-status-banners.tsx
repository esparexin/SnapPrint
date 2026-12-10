'use client';

import React from 'react';
import { getNoticeBoxStyle } from './operator-portal-styles';

interface ShopProfileStatusBannersProps {
  studioLoading: boolean;
  studioError: string | null;
  onRetryStudio?: () => void;
  canManageStudio: boolean;
  formError: string | null;
  savedNotice: boolean;
}

const infoBoxStyle: React.CSSProperties = {
  padding: '8px 12px',
  borderRadius: '6px',
  fontSize: '0.8125rem',
  marginBottom: '12px',
  backgroundColor: '#f1f5f9',
  color: '#475569',
};

const retryBtnStyle: React.CSSProperties = {
  minHeight: '36px',
  padding: '4px 12px',
  borderRadius: '6px',
  border: '1px solid #fecaca',
  backgroundColor: '#ffffff',
  color: '#991b1b',
  fontWeight: 600,
  cursor: 'pointer',
};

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
        <div role="status" style={infoBoxStyle}>
          Loading shop settings...
        </div>
      )}
      {studioError && (
        <div
          role="alert"
          style={{
            ...getNoticeBoxStyle('error'),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <span>{studioError}</span>
          {onRetryStudio && (
            <button type="button" onClick={onRetryStudio} style={retryBtnStyle}>
              Retry
            </button>
          )}
        </div>
      )}
      {!canManageStudio && (
        <div role="status" style={{ ...infoBoxStyle, border: '1px solid #cbd5e1' }}>
          View-only access: only shop owners can update shop profile and order preferences.
        </div>
      )}
      {formError && (
        <div role="alert" style={getNoticeBoxStyle('error')}>
          {formError}
        </div>
      )}
      {savedNotice && (
        <div role="status" style={getNoticeBoxStyle('saved')}>
          ✓ Shop settings saved.
        </div>
      )}
    </>
  );
}

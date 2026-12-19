import React, { CSSProperties } from 'react';
import { DOCUMENT_EXPIRED_PRINT_MESSAGE } from '@snapprint/domain';

export function resolveDocumentPreviewStatus(
  isUnavailable: boolean,
  isCancelled: boolean,
  isDeleted: boolean,
  filename: string,
  isExpired: boolean = false
) {
  if (isDeleted) {
    return {
      title: 'Document was permanently deleted',
      label: 'Deleted',
      iconType: 'lock' as const,
    };
  }
  if (isExpired) {
    return {
      title: DOCUMENT_EXPIRED_PRINT_MESSAGE,
      label: 'Expired',
      iconType: 'lock' as const,
    };
  }
  if (isUnavailable) {
    return {
      title: 'Document preview is unavailable (file not found in storage)',
      label: 'No Preview',
      iconType: 'eye_off' as const,
    };
  }
  if (isCancelled) {
    return {
      title: 'Document preview is unavailable for cancelled orders',
      label: 'Preview',
      iconType: 'eye_off' as const,
    };
  }
  return { title: `Preview ${filename}`, label: 'Preview', iconType: 'eye' as const };
}

export const rowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  fontSize: '12px',
  marginBottom: '2px',
  gap: '6px',
  padding: '2px 0',
};

export const nameWrapStyle: React.CSSProperties = {
  maxWidth: 'min(360px, 100%)',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  display: 'inline-block',
  verticalAlign: 'bottom',
};

export const getPreviewMenuItemStyle = (avail: boolean): React.CSSProperties => ({
  width: '100%',
  minHeight: '34px',
  padding: '0 10px',
  backgroundColor: 'transparent',
  border: 'none',
  borderRadius: '4px',
  fontSize: '12px',
  color: !avail ? '#94a3b8' : '#0369a1',
  fontWeight: 500,
  cursor: !avail ? 'not-allowed' : 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  textAlign: 'left',
  whiteSpace: 'nowrap',
});

export const purgeMenuItemStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '34px',
  padding: '0 10px',
  backgroundColor: 'transparent',
  border: 'none',
  borderRadius: '4px',
  fontSize: '12px',
  color: '#991b1b',
  fontWeight: 500,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  textAlign: 'left',
  whiteSpace: 'nowrap',
};

export const previewBoxStyle = (bg: string, border: string): CSSProperties => ({
  margin: '16px 0',
  padding: '28px 16px',
  textAlign: 'center',
  backgroundColor: bg,
  border: `1px solid ${border}`,
  borderRadius: '8px',
});

export const previewIconWrap = (color: string): CSSProperties => ({
  display: 'flex',
  justifyContent: 'center',
  marginBottom: '8px',
  color,
});

export const previewImgWrapStyle: CSSProperties = {
  margin: '10px 0',
  border: '1px solid #e2e8f0',
  borderRadius: '8px',
  overflow: 'hidden',
  backgroundColor: '#f8fafc',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '260px',
};

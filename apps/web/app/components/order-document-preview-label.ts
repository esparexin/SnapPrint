import React from 'react';

export function resolveDocumentPreviewStatus(
  isUnavailable: boolean,
  isCancelled: boolean,
  isDeleted: boolean,
  filename: string
) {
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
  if (isDeleted) {
    return {
      title: 'Document was permanently deleted',
      label: 'Deleted',
      iconType: 'lock' as const,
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

export const deletedBadgeStyle: React.CSSProperties = {
  padding: '2px 6px',
  backgroundColor: '#f1f5f9',
  color: '#64748b',
  borderRadius: '4px',
  fontSize: '10px',
  fontWeight: 700,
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

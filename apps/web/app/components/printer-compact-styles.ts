import React from 'react';

export const compactSizeGridStyle: React.CSSProperties = {
  flex: '1 1 540px',
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))',
  gap: '6px',
};

export const getCompactSizeBtnStyle = (selected: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '5px 8px',
  borderRadius: '6px',
  cursor: 'pointer',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  alignItems: 'stretch',
  gap: '1px',
  textAlign: 'left',
  transition: 'all 0.12s ease-in-out',
  backgroundColor: selected ? '#e0f2fe' : '#f8fafc',
  border: `1px solid ${selected ? '#0284c7' : '#cbd5e1'}`,
  color: selected ? '#0369a1' : '#475569',
});

export const getCompactSaveBtnStyle = (
  saving: boolean,
  hasChanges: boolean
): React.CSSProperties => ({
  minHeight: '44px',
  padding: '6px 14px',
  borderRadius: '6px',
  border: 'none',
  backgroundColor: saving ? '#94a3b8' : hasChanges ? '#0284c7' : '#0f172a',
  color: '#ffffff',
  fontSize: '0.75rem',
  fontWeight: 600,
  cursor: saving ? 'not-allowed' : 'pointer',
  alignSelf: 'stretch',
  whiteSpace: 'nowrap',
});

export const getPrinterNameBtnStyle = (expanded: boolean): React.CSSProperties => ({
  background: 'none',
  border: 'none',
  padding: '2px 4px 2px 0',
  fontSize: '0.875rem',
  fontWeight: 700,
  color: expanded ? '#0284c7' : '#0f172a',
  cursor: 'pointer',
  textAlign: 'left',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  userSelect: 'none',
});

export const getPrinterRemoveBtnStyle = (disabled: boolean): React.CSSProperties => ({
  fontSize: '11px',
  padding: '2px 8px',
  marginTop: '4px',
  borderRadius: '4px',
  border: `1px solid ${disabled ? '#e2e8f0' : '#fecaca'}`,
  backgroundColor: disabled ? '#f8fafc' : '#fff5f5',
  color: disabled ? '#94a3b8' : '#dc2626',
  cursor: disabled ? 'not-allowed' : 'pointer',
  fontWeight: 500,
});

export const getPrinterStatusSelectStyle = (bg: string, color: string): React.CSSProperties => ({
  padding: '4px 8px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  fontSize: '0.75rem',
  fontWeight: 600,
  backgroundColor: bg,
  color,
  cursor: 'pointer',
});

export const getPrinterStatusDotStyle = (
  status: string,
  enabled: boolean
): React.CSSProperties => ({
  width: 8,
  height: 8,
  borderRadius: '50%',
  flexShrink: 0,
  backgroundColor: !enabled
    ? '#94a3b8'
    : status === 'online'
      ? '#22c55e'
      : status === 'busy'
        ? '#0284c7'
        : status === 'error'
          ? '#ef4444'
          : '#94a3b8',
});

export const compactControlRowStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: '6px',
};

export const getCompactEnableBtnStyle = (
  enabled: boolean,
  disabled: boolean
): React.CSSProperties => ({
  minHeight: '34px',
  padding: '0 10px',
  borderRadius: '6px',
  border: `1px solid ${enabled ? '#bbf7d0' : '#fecaca'}`,
  backgroundColor: enabled ? '#f0fdf4' : '#fef2f2',
  color: enabled ? '#166534' : '#b91c1c',
  fontSize: '0.75rem',
  fontWeight: 600,
  cursor: disabled ? 'not-allowed' : 'pointer',
});

export const customSizeAddToggleStyle = (open: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '5px 10px',
  borderRadius: '6px',
  border: `1px dashed ${open ? '#0284c7' : '#94a3b8'}`,
  backgroundColor: open ? '#f0f9ff' : '#ffffff',
  color: open ? '#0369a1' : '#334155',
  fontSize: '0.75rem',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  whiteSpace: 'nowrap',
});

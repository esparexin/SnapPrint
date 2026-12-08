import React from 'react';

export const inlineCustomBoxStyle: React.CSSProperties = {
  marginTop: '8px',
  padding: '10px 12px',
  borderRadius: '6px',
  border: '1px solid #bae6fd',
  backgroundColor: '#f8fafc',
};

export const inlineCustomFieldStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '44px',
  padding: '0 8px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  fontSize: '0.8125rem',
  backgroundColor: '#fff',
  boxSizing: 'border-box',
};

export const inlineCustomBtnStyle = (primary: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: primary ? '0 12px' : '0 10px',
  borderRadius: '6px',
  border: primary ? 'none' : '1px solid #cbd5e1',
  backgroundColor: primary ? '#0284c7' : '#ffffff',
  color: primary ? '#ffffff' : '#475569',
  fontSize: '0.75rem',
  fontWeight: 600,
  cursor: 'pointer',
});

export const compactSelectedTileShellStyle = (active: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: 0,
  borderRadius: '6px',
  cursor: 'default',
  display: 'flex',
  flexDirection: 'row',
  alignItems: 'stretch',
  overflow: 'hidden',
  transition: 'all 0.12s ease-in-out',
  backgroundColor: active ? '#bae6fd' : '#e0f2fe',
  border: active ? '2px solid #0284c7' : '1px solid #0284c7',
  color: active ? '#0c4a6e' : '#0369a1',
});

export const compactTileBodyBtnStyle: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  background: 'none',
  border: 'none',
  padding: '5px 4px 5px 8px',
  cursor: 'pointer',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  alignItems: 'stretch',
  gap: '1px',
  textAlign: 'left',
  color: 'inherit',
};

export const compactTileRemoveBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  padding: '4px 7px 4px 4px',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: '0.875rem',
  fontWeight: 700,
  color: 'inherit',
  flexShrink: 0,
};

export const compactTileLabelStyle: React.CSSProperties = {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontSize: '0.75rem',
  fontWeight: 700,
  lineHeight: 1.2,
};

export const compactTileUnselectedRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '4px',
  fontSize: '0.75rem',
  fontWeight: 700,
  lineHeight: 1.2,
};

export const compactTileLinkBtnStyle = (color: string): React.CSSProperties => ({
  background: 'none',
  border: 'none',
  padding: '3px 4px',
  minHeight: '24px',
  color,
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: '11px',
});

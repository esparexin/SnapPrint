import React from 'react';

export const editorCardStyle: React.CSSProperties = {
  marginTop: '12px',
  padding: '14px',
  backgroundColor: '#ffffff',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
};

export const headerRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '8px',
  borderBottom: '1px solid #e2e8f0',
  paddingBottom: '10px',
};

export const getBadgeStyle = (active: boolean, colorMode?: boolean): React.CSSProperties => ({
  fontSize: '11px',
  fontWeight: 600,
  padding: '3px 8px',
  borderRadius: '4px',
  backgroundColor: active ? (colorMode ? '#f3e8ff' : '#ccfbf1') : colorMode ? '#f1f5f9' : '#fef3c7',
  color: active ? (colorMode ? '#7e22ce' : '#0f766e') : colorMode ? '#475569' : '#b45309',
});

export const getSaveBtnStyle = (saving: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '8px 20px',
  backgroundColor: saving ? '#9ca3af' : '#0284c7',
  color: '#ffffff',
  border: 'none',
  borderRadius: '6px',
  fontWeight: 600,
  fontSize: '0.875rem',
  cursor: saving ? 'not-allowed' : 'pointer',
});

export const getPrinterTabStyle = (selected: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '8px 14px',
  borderRadius: '6px',
  fontSize: '0.8125rem',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  backgroundColor: selected ? '#0284c7' : '#ffffff',
  color: selected ? '#ffffff' : '#334155',
  border: `1.5px solid ${selected ? '#0284c7' : '#cbd5e1'}`,
  transition: 'all 0.15s ease-in-out',
});

export const cpsInputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '44px',
  padding: '0 8px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  fontSize: '16px',
  backgroundColor: '#fff',
  boxSizing: 'border-box',
};

export const cpsLabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '11px',
  fontWeight: 600,
  color: '#475569',
  marginBottom: '2px',
};

export const cpsFormStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
  alignItems: 'flex-end',
  backgroundColor: '#f8fafc',
  padding: '12px',
  borderRadius: '8px',
  border: '1px solid #e2e8f0',
};

export const getSizeBtnStyle = (active: boolean, busy: boolean): React.CSSProperties => ({
  fontSize: '12px',
  padding: '4px 10px',
  borderRadius: '6px',
  minHeight: '36px',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  cursor: busy ? 'wait' : 'pointer',
  fontWeight: active ? 600 : 400,
  backgroundColor: active ? '#e0f2fe' : '#f8fafc',
  color: active ? '#0369a1' : '#64748b',
  border: active ? '1px solid #7dd3fc' : '1px dashed #cbd5e1',
});

export const fleetTabBtnStyle = (active: boolean): React.CSSProperties => ({
  minHeight: '32px',
  padding: '0 12px',
  borderRadius: '6px',
  border: 'none',
  backgroundColor: active ? '#0284c7' : '#f1f5f9',
  color: active ? '#ffffff' : '#475569',
  fontSize: '0.75rem',
  fontWeight: 600,
  cursor: 'pointer',
});

export const fleetTabBarStyle: React.CSSProperties = {
  display: 'flex',
  gap: '8px',
  borderBottom: '1px solid #e2e8f0',
  paddingBottom: '10px',
  marginBottom: '16px',
};

export const adminSyncBadgeStyle: React.CSSProperties = {
  fontSize: '0.75rem',
  fontWeight: 600,
  padding: '4px 10px',
  borderRadius: '9999px',
  backgroundColor: '#eff6ff',
  color: '#1d4ed8',
  border: '1px solid #bfdbfe',
};

export const cpsDeleteBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: '#0369a1',
  fontWeight: 700,
  cursor: 'pointer',
  padding: '0 2px',
  fontSize: '14px',
};

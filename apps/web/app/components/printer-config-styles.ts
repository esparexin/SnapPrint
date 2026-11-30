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

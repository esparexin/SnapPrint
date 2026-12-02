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

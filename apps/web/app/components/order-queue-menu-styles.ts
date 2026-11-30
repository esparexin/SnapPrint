import { CSSProperties } from 'react';

export const moreMenuContainerStyle: CSSProperties = {
  position: 'relative',
  display: 'inline-block',
};

export const moreMenuTriggerBtnStyle = (isOpen: boolean, disabled: boolean): CSSProperties => ({
  minHeight: '32px',
  minWidth: '32px',
  padding: '0 6px',
  borderRadius: '6px',
  border: `1px solid ${isOpen ? '#0284c7' : '#cbd5e1'}`,
  backgroundColor: isOpen ? '#f0f9ff' : '#ffffff',
  color: isOpen ? '#0284c7' : '#475569',
  cursor: disabled ? 'not-allowed' : 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: '14px',
});

export const moreMenuDropdownStyle: CSSProperties = {
  position: 'absolute',
  right: 0,
  top: 'calc(100% + 4px)',
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '6px',
  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
  zIndex: 50,
  minWidth: '150px',
  display: 'flex',
  flexDirection: 'column',
  padding: '4px',
  gap: '2px',
};

export const moreMenuItemStyle = (color = '#0f172a'): CSSProperties => ({
  minHeight: '34px',
  padding: '0 10px',
  border: 'none',
  backgroundColor: 'transparent',
  color,
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  fontSize: '12px',
  fontWeight: 500,
  cursor: 'pointer',
  borderRadius: '4px',
  textAlign: 'left',
  width: '100%',
  whiteSpace: 'nowrap',
});

import React from 'react';

export const getCompactEnableSwitchStyles = (
  enabled: boolean,
  disabled: boolean
): Record<
  'wrapper' | 'label' | 'button' | 'track' | 'thumb' | 'stateText',
  React.CSSProperties
> => ({
  wrapper: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    minHeight: '34px',
    padding: '0 8px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#f8fafc',
    opacity: disabled ? 0.65 : 1,
  },
  label: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#0f172a',
    whiteSpace: 'nowrap',
    cursor: disabled ? 'not-allowed' : 'pointer',
  },
  button: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    minHeight: '30px',
    minWidth: '64px',
    padding: '2px',
    border: 'none',
    background: 'transparent',
    cursor: disabled ? 'not-allowed' : 'pointer',
  },
  track: {
    display: 'inline-flex',
    alignItems: 'center',
    width: '36px',
    height: '20px',
    padding: '2px',
    borderRadius: '9999px',
    flexShrink: 0,
    backgroundColor: enabled ? '#15803d' : '#64748b',
    transition: 'background-color 0.15s ease',
  },
  thumb: {
    width: '16px',
    height: '16px',
    borderRadius: '50%',
    backgroundColor: '#ffffff',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.25)',
    transform: enabled ? 'translateX(16px)' : 'translateX(0px)',
    transition: 'transform 0.15s ease',
  },
  stateText: {
    fontSize: '0.75rem',
    fontWeight: 700,
    minWidth: '22px',
    textAlign: 'left',
    color: enabled ? '#166534' : '#334155',
  },
});

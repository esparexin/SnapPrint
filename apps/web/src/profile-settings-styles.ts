import { CSSProperties } from 'react';

export type ProfileSettingsSection = 'shop' | 'account';

export const PROFILE_SETTINGS_SECTIONS: { id: ProfileSettingsSection; label: string }[] = [
  { id: 'shop', label: 'Shop Profile' },
  { id: 'account', label: 'Account & Security' },
];

export function getNextProfileSectionIndex(key: string, idx: number, len: number): number | null {
  if (key === 'ArrowRight') return idx === len - 1 ? 0 : idx + 1;
  if (key === 'ArrowLeft') return idx === 0 ? len - 1 : idx - 1;
  if (key === 'Home') return 0;
  if (key === 'End') return len - 1;
  return null;
}

export const settingsHeaderStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '12px',
  paddingBottom: '14px',
  marginBottom: '18px',
  borderBottom: '1px solid #e2e8f0',
};

export const segmentedBarStyle: CSSProperties = {
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: '4px',
  padding: '4px',
  backgroundColor: '#f1f5f9',
  borderRadius: '8px',
  border: '1px solid #e2e8f0',
};

export const getSegmentedBtnStyle = (active: boolean): CSSProperties => ({
  minHeight: '36px',
  padding: '6px 14px',
  borderRadius: '6px',
  border: 'none',
  backgroundColor: active ? '#ffffff' : 'transparent',
  color: active ? '#0f172a' : '#475569',
  boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
  fontSize: '0.8125rem',
  fontWeight: 600,
  cursor: 'pointer',
});

export const shopCardStyle: CSSProperties = {
  padding: '16px',
  backgroundColor: '#ffffff',
  borderRadius: '8px',
  border: '1px solid #e2e8f0',
};

export const shopPrefsCardStyle: CSSProperties = {
  padding: '16px',
  background: '#f8fafc',
  borderRadius: '8px',
  border: '1px solid #e2e8f0',
};

import type React from 'react';
import type { DuplexSupport, PrinterRole } from '@snapprint/contracts';

export const adminPrinterInputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '44px',
  padding: '0 10px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  fontSize: '16px',
  backgroundColor: '#ffffff',
  boxSizing: 'border-box',
};

export const adminPrinterLabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.75rem',
  fontWeight: 600,
  color: '#475569',
  marginBottom: '4px',
};

export const adminChipBtnStyle = (active: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '6px 12px',
  borderRadius: '6px',
  fontSize: '0.8125rem',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  backgroundColor: active ? '#e0f2fe' : '#f8fafc',
  border: `1.5px solid ${active ? '#0284c7' : '#cbd5e1'}`,
  color: active ? '#0369a1' : '#64748b',
});

export const adminCardStyle: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  padding: '14px',
  minWidth: 0,
};

export const adminGridStyle = (minPx: number): React.CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minPx}px), 1fr))`,
  gap: '10px',
});

export const adminBtnPrimary = (busy?: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '0 16px',
  borderRadius: '6px',
  border: 'none',
  backgroundColor: busy ? '#94a3b8' : '#0284c7',
  color: '#ffffff',
  fontWeight: 600,
  fontSize: '0.875rem',
  cursor: busy ? 'wait' : 'pointer',
});

export const adminBtnDanger: React.CSSProperties = {
  minHeight: '44px',
  padding: '0 12px',
  borderRadius: '6px',
  border: '1px solid #fecaca',
  backgroundColor: '#fff5f5',
  color: '#b91c1c',
  fontWeight: 600,
  fontSize: '0.8125rem',
  cursor: 'pointer',
};

export const adminTabBtn = (active: boolean): React.CSSProperties => ({
  minHeight: '44px',
  padding: '0 14px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: active ? '#0284c7' : '#f8fafc',
  color: active ? '#ffffff' : '#334155',
  fontWeight: 600,
  fontSize: '0.8125rem',
  cursor: 'pointer',
});

export const adminThStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '8px 10px',
  fontSize: '0.75rem',
  fontWeight: 700,
  color: '#475569',
  borderBottom: '1px solid #e2e8f0',
  whiteSpace: 'nowrap',
};

export const adminTdStyle: React.CSSProperties = {
  padding: '8px 10px',
  fontSize: '0.8125rem',
  color: '#0f172a',
  borderBottom: '1px solid #f1f5f9',
  whiteSpace: 'nowrap',
};

export const adminNoticeStyle = (kind: 'error' | 'success'): React.CSSProperties => ({
  padding: '10px 14px',
  backgroundColor: kind === 'error' ? '#fef2f2' : '#f0fdf4',
  color: kind === 'error' ? '#b91c1c' : '#166534',
  border: `1px solid ${kind === 'error' ? '#fecaca' : '#bbf7d0'}`,
  borderRadius: '8px',
  fontSize: '0.875rem',
});

export const adminMiniBtnStyle = (danger?: boolean): React.CSSProperties => ({
  minHeight: '32px',
  padding: '0 8px',
  borderRadius: '4px',
  border: `1px solid ${danger ? '#fecaca' : '#94a3b8'}`,
  background: danger ? '#fff5f5' : '#ffffff',
  color: danger ? '#dc2626' : '#0f172a',
  fontSize: '0.75rem',
  fontWeight: 600,
  cursor: 'pointer',
});

export const adminSectionTitleStyle: React.CSSProperties = {
  fontSize: '0.875rem',
  fontWeight: 700,
  color: '#0f172a',
  marginBottom: '6px',
};

export const adminReportRowLineStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: '8px',
  borderBottom: '1px solid #f1f5f9',
  paddingBottom: '4px',
};

export const adminReportColStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  fontSize: '0.8125rem',
};

export const adminFormStackStyle: React.CSSProperties = {
  ...adminCardStyle,
  borderColor: '#cbd5e1',
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
};

export const adminHeaderBetweenStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  flexWrap: 'wrap',
  gap: '10px',
};

export const adminPrinterHeadingStyle: React.CSSProperties = {
  margin: 0,
  fontSize: '1rem',
  fontWeight: 700,
  color: '#0f172a',
};

export interface AdminPrinterCapsState {
  isEnabled: boolean;
  role: PrinterRole;
  isColor: boolean;
  duplexSupport: DuplexSupport;
}

export interface AdminPrinterSelectDef {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  opts: Array<{ v: string; l: string; disabled?: boolean }>;
}

export function buildAdminPrinterSelects(
  printerId: string,
  caps: AdminPrinterCapsState,
  onChange: (patch: Partial<AdminPrinterCapsState>) => void
): AdminPrinterSelectDef[] {
  return [
    {
      id: `prn-status-${printerId}`,
      label: 'Assignment Status',
      value: caps.isEnabled ? 'enabled' : 'disabled',
      onChange: (v: string) => onChange({ isEnabled: v === 'enabled' }),
      opts: [
        { v: 'enabled', l: 'Enabled (Active in Fleet)' },
        { v: 'disabled', l: 'Disabled (Hidden from Customers)' },
      ],
    },
    {
      id: `prn-role-${printerId}`,
      label: 'Routing Role',
      value: caps.role,
      onChange: (v: string) => onChange({ role: v as PrinterRole }),
      opts: [
        { v: 'active_bw', l: 'Active B&W (Primary)' },
        { v: 'active_color', l: 'Active Color (Primary)', disabled: !caps.isColor },
        { v: 'standby', l: 'Standby (Backup)' },
      ],
    },
    {
      id: `prn-color-${printerId}`,
      label: 'Color Capability',
      value: caps.isColor ? 'color' : 'mono',
      onChange: (v: string) => onChange({ isColor: v === 'color' }),
      opts: [
        { v: 'mono', l: 'Monochrome Only (B&W)' },
        { v: 'color', l: 'Color + Monochrome' },
      ],
    },
    {
      id: `prn-duplex-${printerId}`,
      label: 'Duplex Capability',
      value: caps.duplexSupport,
      onChange: (v: string) => onChange({ duplexSupport: v as DuplexSupport }),
      opts: [
        { v: 'unsupported', l: 'Single-Sided Only' },
        { v: 'supported', l: 'Duplex Supported (Two-Sided)' },
        { v: 'unknown', l: 'Unverified' },
      ],
    },
  ];
}

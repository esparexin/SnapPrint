'use client';

import React from 'react';
import { ownerLoginOtpStyles as s } from './owner-login-otp-styles';

interface OwnerAuthShellProps {
  title: string;
  subtitle?: string;
  otpStatus?: {
    prefix: string;
    email: string;
    editLabel: string;
    onEdit: () => void;
  };
  errorMessage: string | null;
  errorExtra?: React.ReactNode;
  footerPrompt: string;
  footerActionLabel: string;
  onFooterAction: () => void;
  children: React.ReactNode;
}

export function OwnerAuthShell({
  title,
  subtitle,
  otpStatus,
  errorMessage,
  errorExtra,
  footerPrompt,
  footerActionLabel,
  onFooterAction,
  children,
}: OwnerAuthShellProps) {
  return (
    <div style={{ width: '100%', margin: '0 auto' }}>
      <span className="portal-brand-mark" style={{ marginBottom: '0.875rem' }}>
        <img src="/brand/snapprint-icon.png" alt="SnapPrint" style={s.logo} />
      </span>
      <h2 style={s.title}>{title}</h2>
      {otpStatus ? (
        <div role="status" style={s.statusLine}>
          <span style={s.checkMark} aria-hidden="true">
            ✓
          </span>
          <span>
            {otpStatus.prefix} <strong style={{ color: '#0f172a' }}>{otpStatus.email}</strong>
          </span>
          <button
            type="button"
            onClick={otpStatus.onEdit}
            title={otpStatus.editLabel}
            aria-label={otpStatus.editLabel}
            style={s.editBtn}
          >
            ✎
          </button>
        </div>
      ) : (
        subtitle && <p style={s.emailSubtitle}>{subtitle}</p>
      )}

      {errorMessage && (
        <div role="alert" style={s.alert}>
          <div>{errorMessage}</div>
          {errorExtra}
        </div>
      )}

      {children}

      <div style={s.footer}>
        <span style={{ color: '#64748b' }}>{footerPrompt}</span>
        <button type="button" onClick={onFooterAction} style={s.footerBtn}>
          {footerActionLabel}
        </button>
      </div>
    </div>
  );
}

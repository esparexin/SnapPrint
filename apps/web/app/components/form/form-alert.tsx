'use client';

import React from 'react';

export type FormAlertVariant = 'error' | 'warning' | 'success' | 'info';

export interface FormAlertProps {
  variant?: FormAlertVariant;
  message?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

export function FormAlert({
  variant = 'error',
  message,
  children,
  action,
  onRetry,
  retryLabel = 'Retry',
  onDismiss,
  className,
  style,
}: FormAlertProps) {
  const content = message ?? children;
  if (!content) return null;

  const isAssertive = variant === 'error' || variant === 'warning';
  const classes = ['sp-alert', `sp-alert--${variant}`, className ?? ''].filter(Boolean).join(' ');

  return (
    <div
      role={isAssertive ? 'alert' : 'status'}
      aria-live={isAssertive ? 'assertive' : 'polite'}
      className={classes}
      style={style}
    >
      <div className="sp-alert-row">
        <div className="sp-alert-content">
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="sp-alert-icon"
          >
            {variant === 'success' ? (
              <>
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </>
            ) : (
              <>
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </>
            )}
          </svg>
          <div style={{ minWidth: 0, flex: '1 1 auto' }}>{content}</div>
        </div>
        {(onRetry || action || onDismiss) && (
          <div className="sp-alert-actions">
            {onRetry && (
              <button type="button" onClick={onRetry} className="sp-alert-btn">
                {retryLabel}
              </button>
            )}
            {action}
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss message"
                className="sp-alert-dismiss"
              >
                ✕
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

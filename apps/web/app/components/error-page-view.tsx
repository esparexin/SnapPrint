import React from 'react';
import Link from 'next/link';
import type { ErrorBadgeTone, ErrorIllustrationKind } from '../../src/error-presentation';
import { ErrorPrinterIllustration } from './error-illustrations';
import { ErrorFooter, ErrorHeader } from './error-shell';

export type ErrorAction =
  | {
      kind: 'link';
      label: string;
      href: string;
      external?: boolean;
    }
  | {
      kind: 'button';
      label: string;
      onClick: () => void;
      disabled?: boolean;
      busy?: boolean;
      busyLabel?: string;
    };

export interface ErrorPageViewProps {
  statusLabel: string;
  title: string;
  description: string;
  contextNote?: string;
  illustration: ErrorIllustrationKind;
  badgeTone?: ErrorBadgeTone;
  digest?: string;
  digestLabel?: string;
  primaryAction?: ErrorAction;
  secondaryAction?: ErrorAction;
  embedded?: boolean;
  headingLevel?: 'h1' | 'h2';
  headerActionHref?: string;
  headerActionText?: string;
  isRawHtml?: boolean;
  testId?: string;
}

function renderAction(action: ErrorAction, variant: 'primary' | 'secondary', isRawHtml: boolean) {
  const className = `sp-error-btn sp-error-btn--${variant}`;
  if (action.kind === 'button') {
    const isBlocked = Boolean(action.disabled || action.busy);
    return (
      <button
        type="button"
        onClick={() => {
          if (!isBlocked) action.onClick();
        }}
        disabled={isBlocked}
        aria-busy={action.busy ? 'true' : undefined}
        className={className}
      >
        {action.busy && action.busyLabel ? action.busyLabel : action.label}
      </button>
    );
  }
  if (action.external) {
    return (
      <a href={action.href} target="_blank" rel="noopener noreferrer" className={className}>
        {action.label}
      </a>
    );
  }
  if (isRawHtml) {
    return (
      <a href={action.href} className={className}>
        {action.label}
      </a>
    );
  }
  return (
    <Link href={action.href} className={className}>
      {action.label}
    </Link>
  );
}

export function ErrorPageView({
  statusLabel,
  title,
  description,
  contextNote,
  illustration,
  badgeTone = 'error',
  digest,
  digestLabel = 'Error Reference ID',
  primaryAction,
  secondaryAction,
  embedded = false,
  headingLevel = 'h1',
  headerActionHref,
  headerActionText,
  isRawHtml = false,
  testId,
}: ErrorPageViewProps) {
  const HeadingTag = headingLevel;
  const card = (
    <div
      className="sp-error-card"
      data-testid={testId}
      role={badgeTone === 'error' ? 'alert' : 'status'}
    >
      <div className={`sp-error-badge sp-error-badge--${badgeTone}`}>{statusLabel}</div>
      <div className="sp-error-illustration">
        <ErrorPrinterIllustration kind={illustration} />
      </div>
      <HeadingTag className="sp-error-title">{title}</HeadingTag>
      <p className="sp-error-desc">{description}</p>
      {contextNote && <div className="sp-error-context">{contextNote}</div>}
      {digest && (
        <div className="sp-error-digest">
          {digestLabel}: {digest}
        </div>
      )}
      {(primaryAction || secondaryAction) && (
        <div className="sp-error-actions">
          {primaryAction && renderAction(primaryAction, 'primary', isRawHtml)}
          {secondaryAction && renderAction(secondaryAction, 'secondary', isRawHtml)}
        </div>
      )}
    </div>
  );

  if (embedded) {
    return <div className="sp-error-embedded-wrap">{card}</div>;
  }

  return (
    <div className="sp-error-page">
      <ErrorHeader
        actionHref={headerActionHref}
        actionText={headerActionText}
        isRawHtml={isRawHtml}
      />
      <main className="sp-error-main">{card}</main>
      <ErrorFooter isRawHtml={isRawHtml} />
    </div>
  );
}

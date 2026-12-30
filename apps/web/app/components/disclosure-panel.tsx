'use client';

import React, { useId } from 'react';

export interface DisclosurePanelProps {
  expanded: boolean;
  onToggle: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badges?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function DisclosurePanel({
  expanded,
  onToggle,
  title,
  subtitle,
  badges,
  children,
  className,
}: DisclosurePanelProps) {
  const panelId = useId();
  const rootClass = ['sp-disclosure', expanded ? 'sp-disclosure--expanded' : '', className ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rootClass}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
        className="sp-disclosure-trigger"
      >
        <span className="sp-disclosure-leading">
          <svg
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.25}
            aria-hidden="true"
            className="sp-disclosure-chevron"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
          </svg>
          <span className="sp-disclosure-heading">
            <span className="sp-disclosure-title">{title}</span>
            {subtitle && <span className="sp-disclosure-subtitle">{subtitle}</span>}
          </span>
        </span>
        {badges && <span className="sp-disclosure-badges">{badges}</span>}
      </button>
      <div id={panelId} hidden={!expanded} className="sp-disclosure-body">
        {children}
      </div>
    </div>
  );
}

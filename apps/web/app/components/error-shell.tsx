import React from 'react';
import Link from 'next/link';

function NavTarget({
  href,
  isRawHtml,
  className,
  children,
}: {
  href: string;
  isRawHtml: boolean;
  className: string;
  children: React.ReactNode;
}) {
  if (isRawHtml) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function ErrorHeader({
  actionHref,
  actionText,
  isRawHtml = false,
}: {
  actionHref?: string;
  actionText?: string;
  isRawHtml?: boolean;
}) {
  return (
    <header className="sp-error-header">
      <div className="sp-error-header-inner">
        <NavTarget href="/" isRawHtml={isRawHtml} className="sp-error-brand">
          <img src="/favicon.png" alt="SnapPrint" className="sp-error-brand-logo" />
          <span className="sp-error-brand-name">SnapPrint</span>
        </NavTarget>

        <nav aria-label="Error navigation" className="sp-error-nav">
          <NavTarget href="/" isRawHtml={isRawHtml} className="sp-error-nav-link">
            Home
          </NavTarget>
          {actionHref && actionText && (
            <NavTarget href={actionHref} isRawHtml={isRawHtml} className="sp-error-nav-cta">
              {actionText}
            </NavTarget>
          )}
        </nav>
      </div>
    </header>
  );
}

export function ErrorFooter({ isRawHtml = false }: { isRawHtml?: boolean }) {
  return (
    <footer className="sp-error-footer">
      <div className="sp-error-footer-inner">
        <span>© 2026 SnapPrint Technologies</span>
        <div className="sp-error-footer-links">
          <NavTarget href="/" isRawHtml={isRawHtml} className="sp-error-nav-link">
            Home
          </NavTarget>
          <a
            href="https://www.palnadu.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="sp-error-footer-credit"
          >
            Developed by Palnadu.dev
          </a>
        </div>
      </div>
    </footer>
  );
}

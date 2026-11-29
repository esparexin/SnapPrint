'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AuthResponse } from '@snapprint/contracts';
import { publicNavStyles as s } from './public-nav-styles';
import { PublicMobileNav } from './public-mobile-nav';

export interface PublicHeaderProps {
  auth?: AuthResponse | null;
  onLogout?: () => void;
}

export function PublicHeader({ auth, onLogout }: PublicHeaderProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isSuper = Boolean(
    auth?.memberships.some((m) => m.role === 'platform_admin' && m.status === 'active')
  );

  return (
    <header style={s.header}>
      <div style={s.headerInner}>
        {/* Brand */}
        <Link href="/" style={s.brand}>
          <img src="/favicon.png" alt="SnapPrint" style={s.brandImg} />
          <span style={s.brandText}>SnapPrint</span>
          <span style={s.brandBadge}>Cloud Xerox</span>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="public-desktop-only" style={s.desktopNav}>
          <Link href="/#workflow" style={s.navLink}>
            How It Works
          </Link>
          <Link href="/#comparison" style={s.navLink}>
            Why SnapPrint
          </Link>
          <Link href="/about" style={s.navLink}>
            About Us
          </Link>
        </nav>

        {/* Desktop Actions */}
        <div className="public-desktop-only" style={s.desktopActions}>
          {auth ? (
            <>
              <Link href={isSuper ? '/admin' : '/portal'} style={s.loginBtn}>
                {isSuper ? 'Admin Hub' : 'Shop Portal'}
              </Link>
              <button
                type="button"
                onClick={onLogout}
                style={{
                  ...s.loginBtn,
                  backgroundColor: '#fee2e2',
                  color: '#dc2626',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link href="/portal" style={s.loginBtn}>
                Shop Login
              </Link>
              <Link href="/portal?action=register" style={s.primaryBtn}>
                Register Shop (Free)
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger Trigger */}
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="public-mobile-only"
          style={s.hamburgerBtn}
          aria-label="Open mobile menu"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          >
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
      </div>

      <PublicMobileNav
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        isLoggedIn={Boolean(auth)}
        onLogout={onLogout}
      />
    </header>
  );
}

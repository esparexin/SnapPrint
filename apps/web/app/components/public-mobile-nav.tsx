'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { publicNavStyles as s } from './public-nav-styles';

export interface PublicMobileNavProps {
  isOpen: boolean;
  onClose: () => void;
  isLoggedIn?: boolean;
  onLogout?: () => void;
}

const navLinks = [
  { label: 'Home', href: '/' },
  { label: 'How It Works', href: '/#workflow' },
  { label: 'Why SnapPrint', href: '/#comparison' },
  { label: 'About Us', href: '/about' },
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Terms & Conditions', href: '/terms' },
];

export function PublicMobileNav({ isOpen, onClose, isLoggedIn, onLogout }: PublicMobileNavProps) {
  useEffect(() => {
    if (!isOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Navigation Menu"
      style={{ position: 'fixed', inset: 0, zIndex: 999, display: 'flex' }}
    >
      <div onClick={onClose} style={s.drawerBackdrop} />
      <div style={s.drawerPane}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <img
              src="/favicon.png"
              alt="SnapPrint"
              style={{ width: '28px', height: '28px', borderRadius: '6px' }}
            />
            <span style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>SnapPrint</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Close menu" style={s.hamburgerBtn}>
            ✕
          </button>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              style={{
                display: 'flex',
                alignItems: 'center',
                minHeight: '44px',
                padding: '8px 12px',
                fontSize: '15px',
                fontWeight: 600,
                color: '#1e293b',
                borderRadius: '8px',
                textDecoration: 'none',
              }}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div
          style={{
            paddingTop: '20px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          {isLoggedIn ? (
            <>
              <Link href="/portal" onClick={onClose} style={s.loginBtn}>
                Go to Portal
              </Link>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout?.();
                }}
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
              <Link href="/portal" onClick={onClose} style={s.loginBtn}>
                Shop Portal Login
              </Link>
              <Link href="/portal?action=register" onClick={onClose} style={s.primaryBtn}>
                Register Shop (Free)
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

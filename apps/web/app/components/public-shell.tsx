import React from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { PublicHeader } from './public-header';
import { PublicFooter } from './public-footer';

export interface PublicShellProps {
  children: React.ReactNode;
  auth?: AuthResponse | null;
  onLogout?: () => void;
  maxWidth?: string;
  padding?: string;
}

export function PublicShell({ children, auth, onLogout, maxWidth, padding }: PublicShellProps) {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#f8fafc',
        color: '#0f172a',
      }}
    >
      <PublicHeader auth={auth} onLogout={onLogout} />
      <main
        className="public-main-content"
        style={{
          flex: 1,
          width: '100%',
          maxWidth: maxWidth ?? '100%',
          margin: maxWidth ? '0 auto' : undefined,
          padding: padding ?? undefined,
        }}
      >
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}

import { CSSProperties } from 'react';

export const adminLayoutStyles: Record<string, CSSProperties> = {
  centeredScreen: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    padding: '1rem',
    fontFamily: 'var(--font-family)',
  },
  spinner: {
    width: '2rem',
    height: '2rem',
    border: '4px solid var(--color-primary)',
    borderTopColor: 'transparent',
    borderRadius: '50%',
    margin: '0 auto 0.75rem',
  },
  header: {
    backgroundColor: 'var(--color-bg)',
    borderBottom: '1px solid #e2e8f0',
    position: 'sticky',
    top: 0,
    zIndex: 30,
    boxShadow: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
    paddingTop: 'env(safe-area-inset-top, 0px)',
  },
  userSubtext: {
    fontSize: '0.75rem',
    color: 'var(--color-muted)',
    margin: '0.15rem 0 0',
  },
  errorBanner: {
    padding: '0.75rem 1rem',
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: '0.5rem',
    color: '#b91c1c',
    marginBottom: '1rem',
    fontSize: '0.8125rem',
  },
  modalTitle: {
    fontSize: '1.125rem',
    fontWeight: 700,
    margin: 0,
    color: '#0f172a',
  },
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '0.75rem',
    paddingTop: '0.5rem',
  },
};

import React from 'react';

export const orderSummaryStyles = {
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '10px',
  } as React.CSSProperties,
  title: {
    margin: 0,
    fontSize: '14px',
    fontWeight: 600,
    color: '#0f172a',
  } as React.CSSProperties,
  recalculating: {
    fontSize: '11.5px',
    color: '#0284c7',
    fontWeight: 500,
  } as React.CSSProperties,
  errorBox: {
    padding: '8px 10px',
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: '6px',
    color: '#b91c1c',
    fontSize: '12px',
    marginBottom: '10px',
  } as React.CSSProperties,
  totalRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: '8px',
    borderTop: '1px solid #e2e8f0',
  } as React.CSSProperties,
  totalLabel: {
    fontSize: '12.5px',
    fontWeight: 600,
    color: '#334155',
  } as React.CSSProperties,
  totalSheets: {
    fontSize: '11px',
    color: '#64748b',
  } as React.CSSProperties,
  totalAmount: {
    fontSize: '17px',
    fontWeight: 700,
    color: '#0284c7',
  } as React.CSSProperties,
};

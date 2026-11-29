import React from 'react';
import { PaperSize, PaperSizeSchema } from '@snapprint/contracts';

export const parseSizes = (s: string[]) =>
  s.filter((k) => PaperSizeSchema.safeParse(k).success) as PaperSize[];

export const GRID_STYLE: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
  gap: '8px',
  marginBottom: '10px',
};

export const SELECT_STYLE: React.CSSProperties = {
  width: '100%',
  padding: '6px 10px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  fontSize: '13px',
  color: '#1e293b',
  cursor: 'pointer',
  height: '34px',
};

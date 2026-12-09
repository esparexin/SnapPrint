'use client';

import React, { useState } from 'react';

export type AddToLayoutMode = 'same_page' | 'different_page';

interface Props {
  activePageNumber: number;
  title?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (mode: AddToLayoutMode) => void;
}

export function SmartPaperAddPrompt({
  activePageNumber,
  title = 'Add Photo or Document',
  confirmLabel = 'Add Photo / Add Document',
  onCancel,
  onConfirm,
}: Props) {
  const [selected, setSelected] = useState<AddToLayoutMode | null>(null);

  return (
    <div
      role="region"
      aria-label={title}
      style={{
        padding: 12,
        background: '#f8fafc',
        border: '1px solid #cbd5e1',
        borderRadius: 8,
        marginBottom: 12,
      }}
    >
      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{title}</div>
      <p style={{ margin: '0 0 10px', fontSize: 13, color: '#475569' }}>
        Choose where to place the file you are adding:
      </p>
      <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
        <button
          type="button"
          aria-pressed={selected === 'same_page'}
          onClick={() => setSelected('same_page')}
          style={{
            minHeight: 44,
            padding: '10px 12px',
            textAlign: 'left',
            borderRadius: 6,
            background: selected === 'same_page' ? '#e0f2fe' : '#ffffff',
            border: `2px solid ${selected === 'same_page' ? '#0284c7' : '#cbd5e1'}`,
            cursor: 'pointer',
          }}
        >
          <div style={{ fontWeight: 600, fontSize: 13 }}>Same Page</div>
          <div style={{ fontSize: 12, color: '#475569' }}>
            Place on Page {activePageNumber} alongside the existing items without changing them.
          </div>
        </button>
        <button
          type="button"
          aria-pressed={selected === 'different_page'}
          onClick={() => setSelected('different_page')}
          style={{
            minHeight: 44,
            padding: '10px 12px',
            textAlign: 'left',
            borderRadius: 6,
            background: selected === 'different_page' ? '#e0f2fe' : '#ffffff',
            border: `2px solid ${selected === 'different_page' ? '#0284c7' : '#cbd5e1'}`,
            cursor: 'pointer',
          }}
        >
          <div style={{ fontWeight: 600, fontSize: 13 }}>Different Page</div>
          <div style={{ fontSize: 12, color: '#475569' }}>
            Create a new printable page in this layout and keep Page {activePageNumber} unchanged.
          </div>
        </button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" onClick={onCancel} className="sf-adjust-btn">
          Cancel
        </button>
        <button
          type="button"
          disabled={!selected}
          onClick={() => selected && onConfirm(selected)}
          className="sf-adjust-btn--primary"
          style={{ opacity: selected ? 1 : 0.5, cursor: selected ? 'pointer' : 'not-allowed' }}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

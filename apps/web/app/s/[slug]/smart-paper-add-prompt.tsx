'use client';

import React, { useId, useState } from 'react';
import { SELECT_STYLE } from './document-options-helpers';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import { ModalSheetShell } from '../../components/modal-sheet-shell';

export type AddToLayoutMode = 'same_page' | 'different_page';

interface Props {
  activePageNumber: number;
  title?: string;
  confirmLabel?: string;
  initialMode?: AddToLayoutMode;
  availablePhotos?: readonly UploadedDocInfo[];
  onCancel: () => void;
  onConfirm: (mode: AddToLayoutMode, assetId?: string) => void;
}

export function SmartPaperAddPrompt({
  activePageNumber,
  title = 'Add Photo / Document',
  confirmLabel = 'Continue',
  initialMode,
  availablePhotos,
  onCancel,
  onConfirm,
}: Props) {
  const [selected, setSelected] = useState<AddToLayoutMode | null>(initialMode ?? null);
  const [assetId, setAssetId] = useState('');
  const sourceId = useId();

  return (
    <ModalSheetShell
      isOpen
      onClose={onCancel}
      title={title}
      titleId="sp-add-prompt-title"
      maxWidth="440px"
    >
      <div className="sf-add-prompt-body">
        {availablePhotos && availablePhotos.length > 0 && (
          <div>
            <label htmlFor={sourceId} className="sf-field-label">
              Photo
            </label>
            <select
              id={sourceId}
              value={assetId}
              onChange={(event) => setAssetId(event.target.value)}
              style={SELECT_STYLE}
              className="sf-select-control"
            >
              <option value="">Upload a new photo</option>
              {availablePhotos.map((doc) => (
                <option key={doc.assetId} value={doc.assetId}>
                  {doc.filename}
                </option>
              ))}
            </select>
          </div>
        )}
        <p className="sf-add-prompt-desc">
          Choose where to place the file you are adding to this layout:
        </p>
        <div className="sf-add-option-list">
          <button
            type="button"
            aria-pressed={selected === 'same_page'}
            onClick={() => setSelected('same_page')}
            className={
              selected === 'same_page'
                ? 'sf-add-option-card sf-add-option-card--active'
                : 'sf-add-option-card'
            }
          >
            <span className="sf-add-option-title">Same Page</span>
            <span className="sf-add-option-sub">
              Add to Page {activePageNumber} alongside existing items without changing them.
            </span>
          </button>
          <button
            type="button"
            aria-pressed={selected === 'different_page'}
            onClick={() => setSelected('different_page')}
            className={
              selected === 'different_page'
                ? 'sf-add-option-card sf-add-option-card--active'
                : 'sf-add-option-card'
            }
          >
            <span className="sf-add-option-title">Different Page</span>
            <span className="sf-add-option-sub">
              Create a new printable page and keep Page {activePageNumber} unchanged.
            </span>
          </button>
        </div>
        <div className="sf-add-prompt-actions">
          <button type="button" onClick={onCancel} className="sf-adjust-btn">
            Cancel
          </button>
          <button
            type="button"
            disabled={!selected}
            onClick={() => selected && onConfirm(selected, assetId || undefined)}
            className="sf-adjust-btn--primary"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </ModalSheetShell>
  );
}

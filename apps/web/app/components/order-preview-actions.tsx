'use client';

import React, { useState } from 'react';
import { OrderDocumentPurgeModal } from './order-document-purge-modal';
import { TrashIcon } from './order-queue-icons';

interface OrderPreviewActionsProps {
  isCompleted: boolean;
  isDeleted: boolean;
  filename: string;
  orderId: string;
  assetId: string;
  onClose: () => void;
  onDeleteDocument: (orderId: string, assetId: string) => Promise<void>;
}

export function OrderPreviewActions({
  isCompleted,
  isDeleted,
  filename,
  orderId,
  assetId,
  onClose,
  onDeleteDocument,
}: OrderPreviewActionsProps) {
  const [showPurgeModal, setShowPurgeModal] = useState(false);
  const [purging, setPurging] = useState(false);

  const handlePurge = async () => {
    setPurging(true);
    try {
      await onDeleteDocument(orderId, assetId);
      setShowPurgeModal(false);
    } finally {
      setPurging(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px',
        marginTop: '10px',
      }}
    >
      <div>
        {isCompleted && !isDeleted && (
          <button
            type="button"
            onClick={() => setShowPurgeModal(true)}
            style={{
              minHeight: '44px',
              padding: '10px 14px',
              backgroundColor: '#fee2e2',
              color: '#991b1b',
              border: '1px solid #fecaca',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <TrashIcon size={13} style={{ marginRight: '6px' }} />
            Delete Now
          </button>
        )}
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            minHeight: '44px',
            padding: '10px 16px',
            backgroundColor: '#f1f5f9',
            color: '#334155',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Close
        </button>
      </div>

      {showPurgeModal && (
        <OrderDocumentPurgeModal
          filename={filename}
          purging={purging}
          onConfirm={handlePurge}
          onClose={() => !purging && setShowPurgeModal(false)}
        />
      )}
    </div>
  );
}

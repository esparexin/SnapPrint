'use client';

import React from 'react';

interface ShopProfileModalFooterProps {
  saving: boolean;
  disabled?: boolean;
  onClose?: () => void;
}

export function ShopProfileModalFooter({
  saving,
  disabled = false,
  onClose,
}: ShopProfileModalFooterProps) {
  const isBlocked = saving || disabled;
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'flex-end',
        gap: '8px',
        marginTop: '4px',
        flexWrap: 'wrap',
      }}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          style={{
            minHeight: '44px',
            padding: '8px 16px',
            backgroundColor: '#f1f5f9',
            color: '#334155',
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            fontWeight: 600,
            fontSize: '0.875rem',
            cursor: saving ? 'not-allowed' : 'pointer',
          }}
        >
          Cancel
        </button>
      )}
      <button
        type="submit"
        disabled={isBlocked}
        style={{
          minHeight: '44px',
          padding: '8px 20px',
          backgroundColor: '#0284c7',
          color: '#ffffff',
          border: 'none',
          borderRadius: '6px',
          fontWeight: 600,
          fontSize: '0.875rem',
          cursor: isBlocked ? 'not-allowed' : 'pointer',
          opacity: isBlocked ? 0.7 : 1,
        }}
      >
        {saving ? 'Saving…' : 'Save Changes'}
      </button>
    </div>
  );
}

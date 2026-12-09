'use client';

import React from 'react';
import { adminLayoutStyles } from './admin-layout-styles';

interface AdminStatusActionsProps {
  submitting: boolean;
  onClose: () => void;
}

export function AdminStatusActions({ submitting, onClose }: AdminStatusActionsProps) {
  return (
    <div style={adminLayoutStyles.modalActions}>
      <button
        type="button"
        onClick={onClose}
        disabled={submitting}
        className="admin-btn admin-btn--secondary"
      >
        Cancel
      </button>
      <button type="submit" disabled={submitting} className="admin-btn admin-btn--primary">
        {submitting ? 'Updating...' : 'Save Status'}
      </button>
    </div>
  );
}

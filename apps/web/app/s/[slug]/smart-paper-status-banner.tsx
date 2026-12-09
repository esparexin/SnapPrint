'use client';

import React from 'react';

interface Props {
  message: string;
  hasUnplaced: boolean;
  canRetrySamePage: boolean;
  onRetrySamePage: () => void;
  onMoveDifferentPage: () => void;
}

export function SmartPaperStatusBanner({
  message,
  hasUnplaced,
  canRetrySamePage,
  onRetrySamePage,
  onMoveDifferentPage,
}: Props) {
  return (
    <div role="alert" style={{ color: '#b91c1c', fontSize: 13, marginTop: 8 }}>
      <p style={{ margin: '0 0 6px' }}>{message}</p>
      {hasUnplaced && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {canRetrySamePage && (
            <button type="button" onClick={onRetrySamePage} className="sf-adjust-btn">
              Retry Same Page
            </button>
          )}
          <button type="button" onClick={onMoveDifferentPage} className="sf-adjust-btn--primary">
            Move to Different Page
          </button>
        </div>
      )}
    </div>
  );
}

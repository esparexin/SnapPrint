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
    <div role="alert" className="sf-adjust-error-banner">
      <p className="sf-adjust-error-text">{message}</p>
      {hasUnplaced && (
        <div className="sf-adjust-action-group">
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

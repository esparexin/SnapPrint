'use client';

import React from 'react';

interface Props {
  uploadingCount?: number;
  message: string | null;
  hasUnplaced: boolean;
  canRetrySamePage: boolean;
  onRetrySamePage: () => void;
  onMoveDifferentPage: () => void;
}

export function SmartPaperStatusBanner({
  uploadingCount = 0,
  message,
  hasUnplaced,
  canRetrySamePage,
  onRetrySamePage,
  onMoveDifferentPage,
}: Props) {
  return (
    <>
      {uploadingCount > 0 && (
        <div role="status" className="sf-upload-inline-note">
          Uploading file to session...
        </div>
      )}
      {message && (
        <div role="alert" className="sf-adjust-error-banner">
          <p className="sf-adjust-error-text">{message}</p>
          {hasUnplaced && (
            <div className="sf-adjust-action-group">
              {canRetrySamePage && (
                <button type="button" onClick={onRetrySamePage} className="sf-adjust-btn">
                  Retry Same Page
                </button>
              )}
              <button
                type="button"
                onClick={onMoveDifferentPage}
                className="sf-adjust-btn--primary"
              >
                Move to Different Page
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

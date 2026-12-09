'use client';

import React from 'react';
import { QrStandPreset } from '../../src/qr-stand-card';
import { StudioQrStandCard } from './studio-qr-stand-card';

interface StudioQrPreviewBoxProps {
  preset: QrStandPreset;
  shopName: string;
  svgMarkup: string;
  canonicalUrl: string;
  isLoading: boolean;
  unavailableReason: string | null;
}

export function StudioQrPreviewBox({
  preset,
  shopName,
  svgMarkup,
  canonicalUrl,
  isLoading,
  unavailableReason,
}: StudioQrPreviewBoxProps) {
  const showCard = Boolean(svgMarkup && canonicalUrl && shopName);

  return (
    <>
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: '#f1f5f9',
          padding: '14px 12px',
          borderRadius: '10px',
          marginBottom: '12px',
          border: '1px solid #e2e8f0',
        }}
      >
        {showCard ? (
          <StudioQrStandCard
            preset={preset}
            shopName={shopName}
            svgMarkup={svgMarkup}
            mode="preview"
          />
        ) : (
          <div
            role="status"
            style={{
              width: '210px',
              minHeight: '220px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: '16px',
              fontSize: '13px',
              lineHeight: 1.5,
              color: unavailableReason ? '#b91c1c' : '#64748b',
            }}
          >
            {unavailableReason || (isLoading ? 'Generating QR...' : 'Generating QR...')}
          </div>
        )}
      </div>

      {unavailableReason && showCard && (
        <div
          role="alert"
          style={{
            marginBottom: '12px',
            padding: '8px 10px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '6px',
            fontSize: '12px',
            color: '#b91c1c',
          }}
        >
          {unavailableReason}
        </div>
      )}

      <div
        style={{
          marginBottom: '14px',
          padding: '10px 12px',
          backgroundColor: '#f1f5f9',
          borderRadius: '6px',
          fontSize: '12px',
        }}
      >
        <div style={{ color: '#64748b', marginBottom: '4px' }}>Permanent URL:</div>
        <div style={{ fontWeight: 600, color: '#0f172a', wordBreak: 'break-all' }}>
          {canonicalUrl || 'Unavailable'}
        </div>
      </div>
    </>
  );
}

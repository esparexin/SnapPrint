'use client';

import React from 'react';
import { QR_STAND_BRANDING, QrStandPreset } from '../../src/qr-stand-card';
import { getStandCardStyles } from '../../src/qr-stand-styles';

interface StudioQrStandCardProps {
  preset: QrStandPreset;
  shopName: string;
  svgMarkup: string;
  mode: 'preview' | 'print';
}

export function StudioQrStandCard({ preset, shopName, svgMarkup, mode }: StudioQrStandCardProps) {
  const s = getStandCardStyles(preset, mode, shopName);

  return (
    <div data-stand-card-mode={mode} data-stand-card-size={preset.id} style={s.card}>
      <div style={s.accentBar} />
      <div style={s.body}>
        <div style={s.headerStack}>
          <img src={QR_STAND_BRANDING.logoPath} alt="SnapPrint" style={s.logo} />
          <div style={s.headline}>{QR_STAND_BRANDING.headline}</div>
        </div>
        <div style={s.qrFrame}>
          <div
            className="qr-stand-qr-slot"
            style={s.qrSlot}
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        </div>
        <div style={s.identityStack}>
          <div data-testid="qr-stand-shop-name" style={s.shopNameStyle}>
            {s.lines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
          <div style={s.instruction}>{QR_STAND_BRANDING.instruction}</div>
        </div>
        <div data-testid="qr-stand-footer" style={s.footer}>
          {QR_STAND_BRANDING.footerPrefix}
          <strong style={{ color: QR_STAND_BRANDING.inkColor, fontWeight: 700 }}>
            {QR_STAND_BRANDING.parentBrand}
          </strong>
        </div>
      </div>
    </div>
  );
}

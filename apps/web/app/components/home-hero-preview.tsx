import React from 'react';
import { previewStyles as s } from './home-hero-preview-styles';

export function HomeHeroPreview() {
  return (
    <div style={s.container}>
      <div style={s.grid}>
        {/* Mobile Customer Counter Session Mockup */}
        <div style={s.mobileCard}>
          <div>
            <div style={s.headerRow}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    backgroundColor: '#10b981',
                  }}
                />
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                  Counter QR Session
                </span>
              </div>
              <span style={{ fontSize: '11px', color: '#64748b' }}>No Account Required</span>
            </div>

            <div style={s.fileItem}>
              <div style={s.fileRow}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#0f172a' }}>
                  Project_Thesis_Final.pdf
                </span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#0284c7' }}>₹24.00</span>
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                16 Pages • A4 • Black &amp; White • Back-to-Back
              </div>
            </div>
          </div>

          <div style={s.confirmedBanner}>Quotation Confirmed • Direct Cloud Spool</div>
        </div>

        {/* Windows Desktop Agent Hardware Spooler Mockup */}
        <div style={s.desktopCard}>
          <div>
            <div style={s.desktopHeaderRow}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    backgroundColor: '#0284c7',
                  }}
                />
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#f8fafc' }}>
                  SnapPrint Desktop Agent
                </span>
              </div>
              <span style={s.versionTag}>v0.1.0 CONNECTED</span>
            </div>

            <div style={s.metaList}>
              <div style={s.metaRow}>
                <span style={{ color: '#94a3b8' }}>Target Hardware:</span>
                <span style={{ fontWeight: 600 }}>Canon iR2525 (USB Direct)</span>
              </div>
              <div style={s.metaRow}>
                <span style={{ color: '#94a3b8' }}>Active Job:</span>
                <span style={{ color: '#4ade80', fontWeight: 600 }}>Spooling 8 Duplex Sheets</span>
              </div>
              <div style={s.metaRow}>
                <span style={{ color: '#94a3b8' }}>Ephemeral Purge:</span>
                <span style={{ color: '#e2e8f0' }}>Auto-purge in 120 mins</span>
              </div>
            </div>
          </div>

          <div style={s.statusFooter}>Zero WhatsApp Sharing • Direct Windows Print Queue</div>
        </div>
      </div>
    </div>
  );
}

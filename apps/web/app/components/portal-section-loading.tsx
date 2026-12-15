import React from 'react';

export function PortalSectionLoading() {
  return (
    <div
      className="portal-section-card"
      role="status"
      style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}
    >
      Loading section...
    </div>
  );
}

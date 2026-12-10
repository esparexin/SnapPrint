'use client';

import React from 'react';
import { profileStyles } from './user-profile-styles';

export interface UserProfileFieldsProps {
  name: string;
  setName: (v: string) => void;
  email: string;
  phone: string;
  setPhone: (v: string) => void;
  saving: boolean;
  allowAccountClosure?: boolean;
  onStartEmailChange: () => void;
  onOpenCloseModal: () => void;
  formActions?: React.ReactNode;
}

export function UserProfileFields(props: UserProfileFieldsProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={profileStyles.sectionCard}>
        <h3 style={profileStyles.sectionTitle}>Personal Details</h3>
        <div className="portal-account-grid-3">
          <div style={{ minWidth: 0 }}>
            <label htmlFor="user-profile-name" style={profileStyles.label}>
              Full Name *
            </label>
            <input
              id="user-profile-name"
              type="text"
              value={props.name}
              onChange={(e) => props.setName(e.target.value)}
              required
              style={profileStyles.input}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <label htmlFor="user-profile-phone" style={profileStyles.label}>
              Mobile Number (+91)
            </label>
            <input
              id="user-profile-phone"
              type="tel"
              value={props.phone}
              onChange={(e) => props.setPhone(e.target.value)}
              placeholder="+919876543210"
              style={profileStyles.input}
            />
          </div>
          {props.formActions}
        </div>
      </div>

      <div style={profileStyles.securityBox}>
        <h3 style={profileStyles.sectionTitle}>Login &amp; Security</h3>
        <label htmlFor="user-profile-email" style={profileStyles.label}>
          Login Email
        </label>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            id="user-profile-email"
            type="email"
            value={props.email}
            readOnly
            style={{
              ...profileStyles.input,
              flex: '1 1 220px',
              backgroundColor: '#ffffff',
              color: '#475569',
            }}
          />
          <button
            type="button"
            disabled={props.saving}
            onClick={props.onStartEmailChange}
            style={{
              minHeight: '44px',
              padding: '8px 14px',
              backgroundColor: '#ffffff',
              color: '#0284c7',
              border: '1px solid #0284c7',
              borderRadius: '6px',
              fontWeight: 600,
              fontSize: '0.8125rem',
              cursor: props.saving ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Change Login Email
          </button>
        </div>
        <p style={{ margin: '6px 0 0', fontSize: '0.75rem', color: '#64748b' }}>
          Changing your login email requires OTP verification and signs out all active sessions.
        </p>
      </div>

      {props.allowAccountClosure !== false && (
        <div style={profileStyles.dangerZone}>
          <div>
            <h4 style={profileStyles.dangerZoneHeading}>Danger Zone</h4>
            <p style={profileStyles.dangerZoneText}>
              Permanently close your operator account and suspend all associated shops.
            </p>
          </div>
          <button
            type="button"
            disabled={props.saving}
            onClick={props.onOpenCloseModal}
            style={profileStyles.dangerOutlineBtn}
          >
            Close Account
          </button>
        </div>
      )}
    </div>
  );
}

'use client';

import React from 'react';
import type { FieldErrorMap } from '../../src/form-validation';
import type { UserProfileFieldKey } from '../../src/user-profile-validation';
import { MobileNumberInput, TextInputField } from './form';
import { profileStyles } from './user-profile-styles';

export interface UserProfileFieldsProps {
  name: string;
  setName: (v: string) => void;
  email: string;
  phone: string;
  setPhone: (v: string) => void;
  fieldErrors?: FieldErrorMap<UserProfileFieldKey>;
  fieldRefs?: Partial<Record<UserProfileFieldKey, React.RefObject<HTMLInputElement | null>>>;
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
          <TextInputField
            id="user-profile-name"
            type="text"
            label="Full Name"
            autoComplete="name"
            enterKeyHint="next"
            maxLength={120}
            value={props.name}
            onChange={(e) => props.setName(e.target.value)}
            error={props.fieldErrors?.name}
            inputRef={props.fieldRefs?.name}
            required
            disabled={props.saving}
          />
          <MobileNumberInput
            id="user-profile-phone"
            label="Mobile Number"
            optional
            disabled={props.saving}
            value={props.phone}
            onChange={props.setPhone}
            error={props.fieldErrors?.phone}
            inputRef={props.fieldRefs?.phone}
            enterKeyHint="done"
          />
          {props.formActions}
        </div>
      </div>

      <div style={profileStyles.securityBox}>
        <h3 style={profileStyles.sectionTitle}>Login &amp; Security</h3>
        <label
          htmlFor="user-profile-email"
          className="sp-field-label"
          style={{ marginBottom: '4px' }}
        >
          Login Email
        </label>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            id="user-profile-email"
            type="email"
            value={props.email}
            readOnly
            className="sp-control"
            style={{ flex: '1 1 220px' }}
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
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: '0.8125rem',
              cursor: props.saving ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Change Login Email
          </button>
        </div>
        <p className="sp-field-hint" style={{ marginTop: '6px' }}>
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

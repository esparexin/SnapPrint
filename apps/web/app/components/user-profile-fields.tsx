'use client';

import React from 'react';
import { UserProfileAddressFields } from './user-profile-address-fields';
import { profileStyles } from './user-profile-styles';

export interface UserProfileFieldsProps {
  name: string;
  setName: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  addressLine1: string;
  setAddressLine1: (v: string) => void;
  addressLine2: string;
  setAddressLine2: (v: string) => void;
  city: string;
  setCity: (v: string) => void;
  state: string;
  setState: (v: string) => void;
  pincode: string;
  setPincode: (v: string) => void;
  saving: boolean;
  onOpenCloseModal: () => void;
}

export function UserProfileFields(props: UserProfileFieldsProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div>
        <h3 style={profileStyles.sectionTitle}>Personal Details</h3>
        <div style={profileStyles.gridPersonal}>
          <div>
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
          <div>
            <label htmlFor="user-profile-email" style={profileStyles.label}>
              Email Address *
            </label>
            <input
              id="user-profile-email"
              type="email"
              value={props.email}
              onChange={(e) => props.setEmail(e.target.value)}
              required
              style={profileStyles.input}
            />
          </div>
          <div>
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
        </div>
      </div>

      <UserProfileAddressFields
        addressLine1={props.addressLine1}
        setAddressLine1={props.setAddressLine1}
        addressLine2={props.addressLine2}
        setAddressLine2={props.setAddressLine2}
        city={props.city}
        setCity={props.setCity}
        state={props.state}
        setState={props.setState}
        pincode={props.pincode}
        setPincode={props.setPincode}
      />

      <div style={profileStyles.dangerZone}>
        <h4 style={profileStyles.dangerZoneHeading}>Danger Zone</h4>
        <p style={profileStyles.dangerZoneText}>
          Permanently close your operator account and suspend all associated shops.
        </p>
        <button
          type="button"
          disabled={props.saving}
          onClick={props.onOpenCloseModal}
          style={profileStyles.dangerOutlineBtn}
        >
          Close Account
        </button>
      </div>
    </div>
  );
}

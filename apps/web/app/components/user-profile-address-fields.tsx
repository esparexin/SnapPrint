'use client';

import React from 'react';
import { profileStyles } from './user-profile-styles';

interface UserProfileAddressFieldsProps {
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
}

export function UserProfileAddressFields(props: UserProfileAddressFieldsProps) {
  return (
    <div>
      <h3 style={profileStyles.sectionTitle}>Operator Address</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div>
          <label htmlFor="user-profile-address1" style={profileStyles.label}>
            Address Line 1
          </label>
          <input
            id="user-profile-address1"
            type="text"
            value={props.addressLine1}
            onChange={(e) => props.setAddressLine1(e.target.value)}
            placeholder="Shop number, street name"
            style={profileStyles.input}
          />
        </div>
        <div>
          <label htmlFor="user-profile-address2" style={profileStyles.label}>
            Address Line 2 (Optional)
          </label>
          <input
            id="user-profile-address2"
            type="text"
            value={props.addressLine2}
            onChange={(e) => props.setAddressLine2(e.target.value)}
            placeholder="Landmark, area"
            style={profileStyles.input}
          />
        </div>
        <div style={profileStyles.gridCityState}>
          <div>
            <label htmlFor="user-profile-city" style={profileStyles.label}>
              City
            </label>
            <input
              id="user-profile-city"
              type="text"
              value={props.city}
              onChange={(e) => props.setCity(e.target.value)}
              style={profileStyles.input}
            />
          </div>
          <div>
            <label htmlFor="user-profile-state" style={profileStyles.label}>
              State
            </label>
            <input
              id="user-profile-state"
              type="text"
              value={props.state}
              onChange={(e) => props.setState(e.target.value)}
              style={profileStyles.input}
            />
          </div>
          <div>
            <label htmlFor="user-profile-pincode" style={profileStyles.label}>
              PIN Code
            </label>
            <input
              id="user-profile-pincode"
              type="text"
              value={props.pincode}
              onChange={(e) => props.setPincode(e.target.value)}
              placeholder="6 digits"
              maxLength={6}
              style={profileStyles.input}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

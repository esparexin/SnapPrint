'use client';

import React from 'react';
import { TextInputField } from './form';

export interface StaffInviteFormProps {
  email: string;
  setEmail: (val: string) => void;
  name: string;
  setName: (val: string) => void;
  emailError?: string | null;
  nameError?: string | null;
  emailRef?: React.Ref<HTMLInputElement>;
  nameRef?: React.Ref<HTMLInputElement>;
  inviting: boolean;
  onInvite: (e: React.FormEvent) => void;
}

export function StaffInviteForm({
  email,
  setEmail,
  name,
  setName,
  emailError,
  nameError,
  emailRef,
  nameRef,
  inviting,
  onInvite,
}: StaffInviteFormProps) {
  return (
    <form
      onSubmit={onInvite}
      noValidate
      style={{
        marginBottom: '20px',
        padding: '12px',
        backgroundColor: '#f8fafc',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
      }}
    >
      <span
        style={{
          fontSize: '0.8125rem',
          fontWeight: 700,
          color: '#334155',
          display: 'block',
          marginBottom: '8px',
        }}
      >
        + Invite Team Member by Email
      </span>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <TextInputField
          id="staff-invite-email"
          type="email"
          label="Staff Email Address"
          srOnlyLabel
          compact
          maxLength={255}
          inputMode="email"
          autoComplete="email"
          enterKeyHint="next"
          placeholder="staff@example.com"
          value={email}
          error={emailError}
          inputRef={emailRef}
          disabled={inviting}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <TextInputField
          id="staff-invite-name"
          type="text"
          label="Staff Member Name (Optional)"
          srOnlyLabel
          compact
          maxLength={120}
          autoComplete="name"
          enterKeyHint="done"
          placeholder="Name (Optional)"
          value={name}
          error={nameError}
          inputRef={nameRef}
          disabled={inviting}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <button
        type="submit"
        disabled={inviting}
        style={{
          width: '100%',
          minHeight: '44px',
          padding: '8px 12px',
          backgroundColor: '#0284c7',
          color: '#ffffff',
          border: 'none',
          borderRadius: '8px',
          fontWeight: 600,
          fontSize: '0.8125rem',
          cursor: inviting ? 'not-allowed' : 'pointer',
          opacity: inviting ? 0.7 : 1,
        }}
      >
        {inviting ? 'Inviting...' : 'Send Staff Invitation'}
      </button>
    </form>
  );
}

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { StaffMember } from '@snapprint/contracts';
import {
  extractStaffInviteApiError,
  type FieldErrorMap,
  focusFirstInvalidField,
  type InviteFieldKey,
  validateStaffInviteDraft,
} from '../../src/form-validation';
import { fetchStudioStaff, inviteStudioStaff, revokeStudioStaff } from '../../src/workspace-client';
import { FormAlert } from './form';
import { ModalSheetShell } from './modal-sheet-shell';
import { StaffInviteForm } from './staff-invite-form';
import { StaffManagementHeader } from './staff-management-header';
import { StaffRosterList } from './staff-roster-list';

export function StaffManagementModal({
  studioId,
  studioName,
  onClose,
  inShell = false,
}: {
  studioId: string;
  studioName?: string;
  onClose: () => void;
  inShell?: boolean;
}) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<InviteFieldKey>>({});
  const [inviting, setInviting] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const fieldRefs = {
    email: useRef<HTMLInputElement | null>(null),
    name: useRef<HTMLInputElement | null>(null),
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchStudioStaff(studioId)
      .then((data) => active && setStaff(data))
      .catch(
        (err) =>
          active && setError(err instanceof Error ? err.message : 'Failed to load staff roster')
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [studioId]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const checked = validateStaffInviteDraft(email, name);
    if (!checked.ok) {
      setFieldErrors(checked.fieldErrors);
      setError(checked.formError);
      focusFirstInvalidField(['email', 'name'], checked.fieldErrors, fieldRefs);
      return;
    }
    setFieldErrors({});
    setInviting(true);
    try {
      const res = await inviteStudioStaff(studioId, checked.data);
      setStaff((prev) => [...prev.filter((s) => s.userId !== res.staff.userId), res.staff]);
      setEmail('');
      setName('');
    } catch (err) {
      const mapped = extractStaffInviteApiError(err);
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(['email', 'name'], mapped.fieldErrors, fieldRefs);
      }
      setError(mapped.formError);
    } finally {
      setInviting(false);
    }
  };

  const handleRevoke = async (memberId: string) => {
    setRevokingId(memberId);
    setError(null);
    try {
      await revokeStudioStaff(studioId, memberId);
      setStaff((prev) => prev.filter((s) => s.id !== memberId && s.userId !== memberId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke staff access');
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <ModalSheetShell
      onClose={onClose}
      titleId="staff-modal-title"
      maxWidth="520px"
      inShell={inShell}
      hideCloseButton
      contentStyle={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
    >
      <StaffManagementHeader studioName={studioName} onClose={inShell ? undefined : onClose} />
      <div style={{ padding: '20px', overflowY: inShell ? 'visible' : 'auto' }}>
        <FormAlert message={error} style={{ marginBottom: '16px' }} />
        <StaffInviteForm
          email={email}
          name={name}
          emailError={fieldErrors.email}
          nameError={fieldErrors.name}
          emailRef={fieldRefs.email}
          nameRef={fieldRefs.name}
          inviting={inviting}
          onInvite={handleInvite}
          setEmail={(v) => (
            setEmail(v), fieldErrors.email && setFieldErrors((p) => ({ ...p, email: undefined }))
          )}
          setName={(v) => (
            setName(v), fieldErrors.name && setFieldErrors((p) => ({ ...p, name: undefined }))
          )}
        />
        <span
          style={{
            fontSize: '0.8125rem',
            fontWeight: 700,
            color: '#334155',
            display: 'block',
            marginBottom: '8px',
          }}
        >
          Active Staff Roster ({staff.length})
        </span>
        <StaffRosterList
          staff={staff}
          loading={loading}
          revokingId={revokingId}
          onRevoke={handleRevoke}
        />
      </div>
    </ModalSheetShell>
  );
}

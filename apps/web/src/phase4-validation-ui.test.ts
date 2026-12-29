import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRender } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AdminCreateUserModal } from '../app/admin/admin-create-user-modal.js';
import { AdminPlanForm } from '../app/admin/admin-plan-form.js';
import { AdminStatusModal } from '../app/admin/admin-status-modal.js';
import { AdminSubscriptionNotifyModals } from '../app/admin/admin-subscription-notify-modals.js';
import { AdminSubscriptionOverrideForm } from '../app/admin/admin-subscription-override-form.js';
import { CustomSizeInlineForm } from '../app/components/custom-size-inline-form.js';
import { ShopRateFieldCard } from '../app/components/shop-rate-field-card.js';
import { StaffInviteForm } from '../app/components/staff-invite-form.js';
import { validateAdminPlanDraft, validateCreateAdminDraft } from './admin-form-validation.js';
import { validateCustomSizeFields, validateStaffInviteDraft } from './form-validation.js';

const renderHtml = untypedRender as (el: React.ReactElement) => string;

describe('Phase 4 Operator, Admin & Storefront Validation Regressions', () => {
  it('validates custom size name, width, and height independently for per-field errors', () => {
    const res = validateCustomSizeFields('  ', '0', '3000');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.fieldErrors.name).toBe('Enter a format name.');
      expect(res.fieldErrors.width).toBeTruthy();
      expect(res.fieldErrors.height).toBeTruthy();
    }
    expect(validateCustomSizeFields('12x18 Poster', '12', '18')).toEqual({
      ok: true,
      data: { name: '12x18 Poster', width: 12, height: 18 },
    });
  });

  it('validates staff invite email via schema and keeps submit clickable for inline validation', () => {
    expect(validateStaffInviteDraft('', '').ok).toBe(false);
    expect(validateStaffInviteDraft('not-an-email', '').ok).toBe(false);
    expect(validateStaffInviteDraft('staff@print.in', 'Asha')).toEqual({
      ok: true,
      data: { email: 'staff@print.in', name: 'Asha', role: 'studio_staff' },
    });

    const html = renderHtml(
      React.createElement(StaffInviteForm, {
        email: '',
        setEmail: vi.fn(),
        name: '',
        setName: vi.fn(),
        emailError: 'Please enter a valid email address.',
        inviting: false,
        onInvite: vi.fn(),
      })
    );
    expect(html).toContain('id="staff-invite-email-error"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).not.toContain('disabled=""');
  });

  it('wires accessible aria-describedby and non-color FieldErrorMessage icons on ShopRateFieldCard', () => {
    const html = renderHtml(
      React.createElement(ShopRateFieldCard, {
        id: 'rate-a4-bw',
        label: 'B&W Single',
        ariaLabel: 'B&W Single price',
        regularMinor: 300,
        firstPrintMinor: 100,
        showFirstPrint: true,
        onChangeRegular: vi.fn(),
        onChangeFirstPrint: vi.fn(),
      })
    );
    expect(html).toContain('id="rate-a4-bw-first-error"');
    expect(html).toContain('aria-describedby="rate-a4-bw-first-error"');
    expect(html).toContain('sp-field-error-icon');
  });

  it('renders custom size inline form without top alert banner', () => {
    const html = renderHtml(
      React.createElement(CustomSizeInlineForm, { onCancel: vi.fn(), onSubmit: vi.fn() })
    );
    expect(html).not.toContain('sp-alert--error');
  });

  it('maps admin create-user and plan validation errors per field and eliminates notification error modal', () => {
    const adminErr = validateCreateAdminDraft('', 'bad', '123');
    expect(adminErr.ok).toBe(false);
    if (!adminErr.ok) {
      expect(adminErr.fieldErrors.name).toBeTruthy();
      expect(adminErr.fieldErrors.email).toBeTruthy();
      expect(adminErr.fieldErrors.phone).toBeTruthy();
    }

    const planErr = validateAdminPlanDraft({
      isEditing: false,
      id: '',
      name: '',
      durationDays: '0',
      priceRupees: '-5',
      category: 'paid',
      intervalMonths: '1',
      isActive: true,
    });
    expect(planErr.ok).toBe(false);
    if (!planErr.ok) {
      expect(planErr.fieldErrors.id).toBeTruthy();
      expect(planErr.fieldErrors.name).toBeTruthy();
      expect(planErr.fieldErrors.durationDays).toBeTruthy();
      expect(planErr.fieldErrors.priceRupees).toBeTruthy();
    }

    const notifyHtml = renderHtml(
      React.createElement(AdminSubscriptionNotifyModals, {
        pendingStudio: null,
        notifying: false,
        notifyError: 'SMTP failed',
        onConfirmNotify: vi.fn(),
        onCancelNotify: vi.fn(),
        onClearError: vi.fn(),
      })
    );
    expect(notifyHtml).toBe('');

    const createHtml = renderHtml(
      React.createElement(AdminCreateUserModal, { isOpen: true, onClose: vi.fn() })
    );
    const planHtml = renderHtml(
      React.createElement(AdminPlanForm, { plan: null, onClose: vi.fn(), onSaved: vi.fn() })
    );
    const overrideHtml = renderHtml(
      React.createElement(AdminSubscriptionOverrideForm, {
        studioId: 'std_1',
        onSuccess: vi.fn(),
        onCancel: vi.fn(),
      })
    );
    const statusHtml = renderHtml(
      React.createElement(AdminStatusModal, {
        studio: {
          id: 'std_1',
          slug: 'shop-1',
          name: 'Shop 1',
          status: 'active',
          ownerUserId: 'usr_1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        isOpen: true,
        onClose: vi.fn(),
      })
    );
    expect(createHtml).toContain('admin-create-name');
    expect(planHtml).toContain('admin-plan-id');
    expect(overrideHtml).toContain('override-audit-reason');
    expect(statusHtml).toContain('admin-studio-status-reason');
  });
});

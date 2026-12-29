import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  CheckboxField,
  FormAlert,
  MobileNumberInput,
  NumericInputField,
  SelectField,
  TextInputField,
  TextareaField,
} from '../app/components/form';
import { ApiClientError } from './api-client';
import {
  extractFormApiError,
  focusFirstInvalidField,
  mapIssuesToFieldErrors,
} from './form-validation';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Centralized Form Primitives', () => {
  it('renders TextInputField with bound label, identifier attributes, hint, and conditional error aria-describedby', () => {
    const cleanHtml = renderToStaticMarkup(
      React.createElement(TextInputField, {
        id: 'biz-email',
        type: 'email',
        label: 'Business Email',
        required: true,
        hint: 'Use your active shop email.',
        value: '',
        onChange: vi.fn(),
      })
    );
    expect(cleanHtml).toContain('for="biz-email"');
    expect(cleanHtml).toContain('id="biz-email"');
    expect(cleanHtml).toContain('aria-invalid="false"');
    expect(cleanHtml).toContain('aria-describedby="biz-email-hint"');
    expect(cleanHtml).toContain('autoCapitalize="none"');
    expect(cleanHtml).toContain('sp-field-req');

    const errorHtml = renderToStaticMarkup(
      React.createElement(TextInputField, {
        id: 'biz-email',
        type: 'email',
        label: 'Business Email',
        required: true,
        hint: 'Use your active shop email.',
        error: 'Enter a valid email.',
        value: 'bad',
        onChange: vi.fn(),
      })
    );
    expect(errorHtml).toContain('aria-invalid="true"');
    expect(errorHtml).toContain('aria-describedby="biz-email-hint biz-email-error"');
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Enter a valid email.');
  });

  it('renders MobileNumberInput with +91 prefix, numeric keyboard hints, and +91 display normalization', () => {
    const html = renderToStaticMarkup(
      React.createElement(MobileNumberInput, {
        id: 'mobile-test',
        label: 'Mobile Number',
        optional: true,
        value: '+919876512340',
        error: 'Invalid mobile.',
        onChange: vi.fn(),
      })
    );
    expect(html).toContain('for="mobile-test"');
    expect(html).toContain('id="mobile-test"');
    expect(html).toContain('+91');
    expect(html).toContain('value="9876512340"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('maxLength="10"');
    expect(html).toContain('autoComplete="tel-national"');
    expect(html).toContain('(Optional)');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('Invalid mobile.');
  });

  it('renders SelectField, TextareaField, NumericInputField, and CheckboxField with shared classes and bindings', () => {
    const selectHtml = renderToStaticMarkup(
      React.createElement(
        SelectField,
        { id: 'unit-sel', label: 'Unit', value: 'mm', onChange: vi.fn() },
        React.createElement('option', { value: 'mm' }, 'mm')
      )
    );
    expect(selectHtml).toContain('for="unit-sel"');
    expect(selectHtml).toContain('sp-control sp-select');

    const taHtml = renderToStaticMarkup(
      React.createElement(TextareaField, {
        id: 'reason-ta',
        label: 'Audit Reason',
        required: true,
        value: '',
        onChange: vi.fn(),
      })
    );
    expect(taHtml).toContain('for="reason-ta"');
    expect(taHtml).toContain('sp-control sp-textarea');

    const numHtml = renderToStaticMarkup(
      React.createElement(NumericInputField, {
        id: 'days-num',
        label: 'Duration',
        value: 30,
        onChange: vi.fn(),
      })
    );
    expect(numHtml).toContain('id="days-num"');
    expect(numHtml).toContain('inputMode="numeric"');

    const chkHtml = renderToStaticMarkup(
      React.createElement(CheckboxField, {
        id: 'agree-chk',
        label: 'I agree',
        checked: true,
        onChange: vi.fn(),
      })
    );
    expect(chkHtml).toContain('for="agree-chk"');
    expect(chkHtml).toContain('id="agree-chk"');
    expect(chkHtml).toContain('sp-check-row');
    expect(chkHtml).toContain('sp-check-input');
    expect(chkHtml).toContain('aria-invalid="false"');

    const chkErrHtml = renderToStaticMarkup(
      React.createElement(CheckboxField, {
        id: 'agree-err',
        label: 'I agree',
        checked: false,
        error: 'Consent is required.',
        onChange: vi.fn(),
      })
    );
    expect(chkErrHtml).toContain('aria-invalid="true"');
    expect(chkErrHtml).toContain('aria-describedby="agree-err-error"');
    expect(chkErrHtml).toContain('sp-check-row--invalid');
    expect(chkErrHtml).toContain('Consent is required.');

    const alertHtml = renderToStaticMarkup(
      React.createElement(FormAlert, {
        variant: 'error',
        message: 'Network error occurred.',
        onRetry: vi.fn(),
        onDismiss: vi.fn(),
      })
    );
    expect(alertHtml).toContain('role="alert"');
    expect(alertHtml).toContain('sp-alert--error');
    expect(alertHtml).toContain('Retry');
    expect(alertHtml).toContain('Dismiss message');

    const successAlertHtml = renderToStaticMarkup(
      React.createElement(FormAlert, {
        variant: 'success',
        message: 'Saved successfully.',
      })
    );
    expect(successAlertHtml).toContain('role="status"');
    expect(successAlertHtml).toContain('sp-alert--success');
  });

  it('maps API issues and focuses the first invalid field', () => {
    const mapped = mapIssuesToFieldErrors(
      [
        { path: ['email'], message: 'Enter a valid email.' },
        { path: ['location', 'city'], message: 'City is required.' },
        { path: ['unknown'], message: 'General failure.' },
      ],
      { email: 'email', 'location.city': 'city' }
    );
    expect(mapped.fieldErrors).toEqual({
      email: 'Enter a valid email.',
      city: 'City is required.',
    });
    expect(mapped.formError).toBe('General failure.');

    const apiErr = new ApiClientError('Validation failed', 400, 'VALIDATION_ERROR', undefined, [
      { path: ['email'], message: 'Email already invalid.' },
    ]);
    expect(extractFormApiError(apiErr, 'Fallback', { fieldMap: { email: 'email' } })).toEqual({
      fieldErrors: { email: 'Email already invalid.' },
      formError: null,
    });

    const slugErr = new ApiClientError('Slug already taken.', 409, 'SLUG_ALREADY_EXISTS');
    expect(
      extractFormApiError(slugErr, 'Fallback', { codeToField: { SLUG_ALREADY_EXISTS: 'slug' } })
    ).toEqual({
      fieldErrors: { slug: 'Slug already taken.' },
      formError: null,
    });

    const nameFocus = vi.fn();
    const emailFocus = vi.fn();
    focusFirstInvalidField(
      ['name', 'email'],
      { email: 'Invalid email' },
      {
        name: { current: { focus: nameFocus } as unknown as HTMLElement },
        email: { current: { focus: emailFocus } as unknown as HTMLElement },
      }
    );
    expect(nameFocus).not.toHaveBeenCalled();
    expect(emailFocus).toHaveBeenCalledTimes(1);
  });
});

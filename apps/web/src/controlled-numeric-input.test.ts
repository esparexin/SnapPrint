import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  ControlledNumericInput,
  finalizeNumericInputBlur,
  parseNumericInputChange,
} from '../app/components/controlled-numeric-input.js';
import { ShopRateFieldCard } from '../app/components/shop-rate-field-card.js';
import { DocumentRateSelector } from '../app/s/[slug]/document-rate-selector.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('ControlledNumericInput Component', () => {
  it('renders initial numeric value as text input with decimal inputmode', () => {
    const html = renderToStaticMarkup(
      React.createElement(ControlledNumericInput, {
        value: 2.5,
        onChange: vi.fn(),
        allowDecimals: true,
      })
    );
    expect(html).toContain('type="text"');
    expect(html).toContain('inputMode="decimal"');
    expect(html).toContain('value="2.5"');
  });

  it('renders integer numeric mode when allowDecimals is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(ControlledNumericInput, {
        value: 30,
        onChange: vi.fn(),
      })
    );
    expect(html).toContain('type="text"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('value="30"');
  });

  it('renders placeholder, required and aria labels properly', () => {
    const html = renderToStaticMarkup(
      React.createElement(ControlledNumericInput, {
        value: '',
        onChange: vi.fn(),
        placeholder: 'e.g. 5',
        required: true,
        'aria-label': 'Duration in days',
      })
    );
    expect(html).toContain('placeholder="e.g. 5"');
    expect(html).toContain('required');
    expect(html).toContain('aria-label="Duration in days"');
  });

  it('renders disabled attribute when disabled', () => {
    const html = renderToStaticMarkup(
      React.createElement(ControlledNumericInput, {
        value: 10,
        onChange: vi.fn(),
        disabled: true,
      })
    );
    expect(html).toContain('disabled');
  });

  it('enforces leading-zero normalization, decimal limit, negative/text rejection and empty blur', () => {
    expect(parseNumericInputChange('2.50', true, 2)).toEqual({
      accepted: true,
      text: '2.50',
      emitted: 2.5,
    });
    expect(parseNumericInputChange('1.20', true, 2)).toEqual({
      accepted: true,
      text: '1.20',
      emitted: 1.2,
    });
    expect(parseNumericInputChange('0.50', true, 2)).toEqual({
      accepted: true,
      text: '0.50',
      emitted: 0.5,
    });
    expect(parseNumericInputChange('02.50', true, 2)).toEqual({
      accepted: true,
      text: '2.50',
      emitted: 2.5,
    });
    expect(parseNumericInputChange('050', false)).toEqual({
      accepted: true,
      text: '50',
      emitted: 50,
    });
    expect(parseNumericInputChange('10', true, 2)).toEqual({
      accepted: true,
      text: '10',
      emitted: 10,
    });
    expect(parseNumericInputChange('0', true, 2)).toEqual({
      accepted: true,
      text: '0',
      emitted: 0,
    });
    expect(parseNumericInputChange('2.', true, 2)).toEqual({
      accepted: true,
      text: '2.',
      emitted: 2,
    });
    expect(parseNumericInputChange('.', true, 2)).toEqual({ accepted: true, text: '.' });
    expect(parseNumericInputChange('', true, 2)).toEqual({
      accepted: true,
      text: '',
      emitted: '',
    });

    // Rejections
    expect(parseNumericInputChange('-1', true, 2)).toEqual({ accepted: false });
    expect(parseNumericInputChange('2.555', true, 2)).toEqual({ accepted: false });
    expect(parseNumericInputChange('abc', true, 2)).toEqual({ accepted: false });
    expect(parseNumericInputChange('1.2.3', true, 2)).toEqual({ accepted: false });

    // Blur behavior: preserves empty input instead of silently substituting 0
    expect(finalizeNumericInputBlur('', true, 0)).toEqual({ text: '', emitted: '' });
    expect(finalizeNumericInputBlur('.', true, 0)).toEqual({ text: '', emitted: '' });
    expect(finalizeNumericInputBlur('2.', true, 0)).toEqual({ text: '2', emitted: 2 });
    expect(finalizeNumericInputBlur('0.50', true, 0)).toEqual({ text: '0.5', emitted: 0.5 });
  });

  it('shows inline error on ShopRateFieldCard when regular price is empty', () => {
    const html = renderToStaticMarkup(
      React.createElement(ShopRateFieldCard, {
        id: 'rate-bw-single',
        label: 'B&W Single (₹/page)',
        ariaLabel: 'Black and white single-sided rate in Rupees',
        regularMinor: undefined,
        onChangeRegular: vi.fn(),
        onChangeFirstPrint: vi.fn(),
      })
    );
    expect(html).toContain('Enter a price (0 or more).');
    expect(html).toContain('aria-invalid="true"');
  });

  it('aligns DocumentRateSelector non-A4 fallback rates with backend domain defaults', () => {
    const html = renderToStaticMarkup(
      React.createElement(DocumentRateSelector, {
        colorMode: 'black_and_white',
        sides: 'single_sided',
        paperSize: 'A3',
        printRates: { A4: { black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 } } },
        capabilities: {
          supportsColor: true,
          supportsBlackAndWhite: true,
          supportsDuplex: true,
          supportedDuplexSizes: ['A4', 'A3'],
          supportedPaperSizes: ['A4', 'A3'],
          paperSizeCapabilities: {
            A3: {
              supportsBw: true,
              supportsColor: true,
              supportsDuplex: true,
              supportsBwDuplex: true,
              supportsColorDuplex: true,
            },
          },
        },
        isSinglePage: false,
        onSelect: vi.fn(),
      })
    );
    // Domain A3 B&W defaults are 500 paise (₹5) / 800 paise (₹8), NOT A4 fallback 250 / ₹2.50
    expect(html).toContain('₹5');
    expect(html).toContain('₹8');
    expect(html).not.toContain('₹2.50');
  });
});

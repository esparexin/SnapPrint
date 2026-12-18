import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { resolveRadioGroupKeyIndex } from '../app/s/[slug]/document-options-helpers.js';
import { DocumentOrientationSelect } from '../app/s/[slug]/document-orientation-select.js';
import { DocumentScalingSelect } from '../app/s/[slug]/document-scaling-select.js';
import { SmartPaperAddPrompt } from '../app/s/[slug]/smart-paper-add-prompt.js';
import { VisualOptionGroup } from '../app/s/[slug]/visual-option-group.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Phase 2: Shared Visual Orientation & Selection Controls', () => {
  it('renders Portrait, Landscape, and Auto with paper symbols and no native select in standalone orientation', () => {
    const html = renderToStaticMarkup(
      React.createElement(DocumentOrientationSelect, {
        value: 'landscape',
        onChange: vi.fn(),
      })
    );

    expect(html).not.toContain('<select');
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Orientation"');
    expect(html).toContain('data-orientation-symbol="portrait"');
    expect(html).toContain('data-orientation-symbol="landscape"');
    expect(html).toContain('data-orientation-symbol="auto"');
    expect(html).toContain('Portrait');
    expect(html).toContain('Landscape');
    expect(html).toContain('Auto');
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>.*?Landscape/);
    expect(html).toMatch(/role="radio" aria-checked="false"[^>]*>.*?Portrait/);
  });

  it('hides Auto and supports disabled state when photoEditor is active', () => {
    const html = renderToStaticMarkup(
      React.createElement(DocumentOrientationSelect, {
        value: 'portrait',
        photoEditor: true,
        disabled: true,
        onChange: vi.fn(),
      })
    );

    expect(html).toContain('aria-label="Print orientation"');
    expect(html).toContain('data-orientation-symbol="portrait"');
    expect(html).toContain('data-orientation-symbol="landscape"');
    expect(html).not.toContain('data-orientation-symbol="auto"');
    expect(html).not.toContain('>Auto<');
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });

  it('renders Scaling as accessible radio cards and disables exact modes when physical size is unavailable', () => {
    const html = renderToStaticMarkup(
      React.createElement(DocumentScalingSelect, {
        value: 'actual_size',
        allowExactScaling: false,
        onChange: vi.fn(),
      })
    );

    expect(html).not.toContain('<select');
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Scaling"');
    expect(html).toContain('Fit to Page');
    expect(html).toContain('Shrink to Fit');
    expect(html).toContain('Actual Size');
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>.*?Fit to Page/);
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });

  it('renders VisualOptionGroup in-shell without native select and sets proper roving tabIndex', () => {
    const html = renderToStaticMarkup(
      React.createElement(VisualOptionGroup, {
        label: 'Photo',
        value: 'asset_1',
        columns: 'stack',
        onChange: vi.fn(),
        options: [
          { value: '', label: 'Upload a new photo' },
          { value: 'asset_1', label: 'passport.jpg' },
        ],
      })
    );

    expect(html).not.toContain('<select');
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('passport.jpg');
  });

  it('exposes SmartPaperAddPrompt without breaking SSR import', () => {
    expect(typeof SmartPaperAddPrompt).toBe('function');
  });

  it('supports keyboard Arrow/Home/End navigation while skipping disabled options', () => {
    expect(resolveRadioGroupKeyIndex('ArrowRight', 0, [false, false, false])).toBe(1);
    expect(resolveRadioGroupKeyIndex('ArrowRight', 0, [false, true, false])).toBe(2);
    expect(resolveRadioGroupKeyIndex('ArrowLeft', 0, [false, true, false])).toBe(2);
    expect(resolveRadioGroupKeyIndex('Home', 2, [true, false, false])).toBe(1);
    expect(resolveRadioGroupKeyIndex('End', 0, [false, false, true])).toBe(1);
    expect(resolveRadioGroupKeyIndex('Enter', 0, [false, false])).toBe(-1);
  });
});

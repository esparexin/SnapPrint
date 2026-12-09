import React from 'react';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { PrinterRowStatusControls } from '../app/components/printer-row-status-controls.js';
import { StudioPrinter } from './printer-client.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

function findSwitchElement(
  node: React.ReactNode
): React.ReactElement<Record<string, unknown>> | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = findSwitchElement(child);
      if (match) return match;
    }
    return null;
  }
  const el = node as React.ReactElement<Record<string, unknown>>;
  if (el.props?.role === 'switch') return el;
  return findSwitchElement(el.props?.children as React.ReactNode);
}

const basePrinter: StudioPrinter = {
  id: 'prn_switch_1',
  studioId: 'std_test',
  deviceId: 'dev_1',
  deviceHostname: 'DESK-01',
  name: 'Epson L805',
  driverName: 'Epson L805 Series',
  role: 'primary',
  isColorSupported: true,
  supportedPaperSizes: ['A4', '4x6'],
  duplexSupport: 'unsupported',
  status: 'online',
  isEnabled: true,
  lastSeenAt: new Date().toISOString(),
};

describe('PrinterRowStatusControls Printer enabled switch (#200)', () => {
  it('renders accessible On switch linked by htmlFor/id when isEnabled is true', () => {
    const html = renderToStaticMarkup(
      React.createElement(PrinterRowStatusControls, {
        printer: { ...basePrinter, isEnabled: true },
        isOnline: true,
        isLocked: false,
        isUpdating: false,
        onConfigPatch: vi.fn(),
      })
    );
    expect(html).toContain('for="printer-enabled-prn_switch_1"');
    expect(html).toContain('id="printer-enabled-prn_switch_1"');
    expect(html).toContain('Printer enabled');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('aria-label="Printer enabled for Epson L805"');
    expect(html).toContain('>On<');
    expect(html).not.toContain('translateX(0px)');
  });

  it('renders accessible Off switch and distinct thumb position when isEnabled is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(PrinterRowStatusControls, {
        printer: { ...basePrinter, isEnabled: false },
        isOnline: true,
        isLocked: false,
        isUpdating: false,
        onConfigPatch: vi.fn(),
      })
    );
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain('>Off<');
    expect(html).toContain('translateX(0px)');
  });

  it('calls existing onConfigPatch with { isEnabled: false } when turning Off and { isEnabled: true } when turning On', () => {
    const onConfigPatch = vi.fn();
    const enabledTree = PrinterRowStatusControls({
      printer: { ...basePrinter, isEnabled: true },
      isOnline: true,
      isLocked: false,
      isUpdating: false,
      onConfigPatch,
    });
    const enabledBtn = findSwitchElement(enabledTree);
    expect(enabledBtn).not.toBeNull();
    expect(enabledBtn!.props.type).toBe('button');
    expect(enabledBtn!.props.disabled).toBe(false);
    (enabledBtn!.props.onClick as () => void)();
    expect(onConfigPatch).toHaveBeenCalledTimes(1);
    expect(onConfigPatch).toHaveBeenCalledWith('prn_switch_1', { isEnabled: false });

    const disabledTree = PrinterRowStatusControls({
      printer: { ...basePrinter, isEnabled: false },
      isOnline: true,
      isLocked: false,
      isUpdating: false,
      onConfigPatch,
    });
    const disabledBtn = findSwitchElement(disabledTree);
    (disabledBtn!.props.onClick as () => void)();
    expect(onConfigPatch).toHaveBeenCalledTimes(2);
    expect(onConfigPatch).toHaveBeenNthCalledWith(2, 'prn_switch_1', { isEnabled: true });
  });

  it('disables the switch and prevents duplicate patches while updating, locked, or missing handler', () => {
    const onConfigPatch = vi.fn();
    for (const flags of [
      { isUpdating: true, isLocked: false, passHandler: true },
      { isUpdating: false, isLocked: true, passHandler: true },
      { isUpdating: false, isLocked: false, passHandler: false },
    ]) {
      const tree = PrinterRowStatusControls({
        printer: basePrinter,
        isOnline: true,
        isLocked: flags.isLocked,
        isUpdating: flags.isUpdating,
        onConfigPatch: flags.passHandler ? onConfigPatch : undefined,
      });
      const btn = findSwitchElement(tree);
      expect(btn!.props.disabled).toBe(true);
      (btn!.props.onClick as () => void)();
    }
    expect(onConfigPatch).not.toHaveBeenCalled();
  });
});

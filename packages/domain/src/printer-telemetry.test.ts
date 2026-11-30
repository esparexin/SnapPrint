import { describe, expect, it } from 'vitest';
import {
  formatJobProgressLabel,
  resolveHardwareAlertLabel,
  resolveHardwareAlertSeverity,
  resolveTroubleshootingHint,
} from './printer-telemetry.js';

describe('Printer Telemetry Domain Logic', () => {
  it('correctly maps all known hardware alert codes to readable labels and severities', () => {
    expect(resolveHardwareAlertLabel('none')).toBe('Ready');
    expect(resolveHardwareAlertSeverity('none')).toBe('none');

    expect(resolveHardwareAlertLabel('paper_jam')).toBe('Paper Jam');
    expect(resolveHardwareAlertSeverity('paper_jam')).toBe('error');

    expect(resolveHardwareAlertLabel('toner_low')).toBe('Toner / Ink Low');
    expect(resolveHardwareAlertSeverity('toner_low')).toBe('warning');

    expect(resolveHardwareAlertLabel('door_open')).toBe('Cover / Door Open');
    expect(resolveHardwareAlertSeverity('door_open')).toBe('error');
  });

  it('provides actionable troubleshooting hints for hardware errors', () => {
    const jamHint = resolveTroubleshootingHint('paper_jam');
    expect(jamHint).toContain('remove jammed sheets');

    const outHint = resolveTroubleshootingHint('paper_out');
    expect(outHint).toContain('Load appropriate paper');
  });

  it('formats job progress accurately into readable label and percentage', () => {
    expect(formatJobProgressLabel(5, 10)).toBe('Printing page 5 of 10 (50%)');
    expect(formatJobProgressLabel(0, 10)).toBe('Printing page 0 of 10 (0%)');
    expect(formatJobProgressLabel(10, 10)).toBe('Printing page 10 of 10 (100%)');
    expect(formatJobProgressLabel(undefined, undefined)).toBe('Processing print job');
  });
});

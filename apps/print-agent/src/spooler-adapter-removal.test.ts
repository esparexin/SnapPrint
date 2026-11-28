import { describe, expect, it } from 'vitest';
import { createSystemSpoolerAdapter } from './spooler-adapter.js';

describe('Spooler Adapter - Zero Physical Printers', () => {
  it('returns empty array when only virtual printers exist and allowVirtual is false', async () => {
    const mockExec = async () => ({
      stdout: JSON.stringify([
        { Name: 'Microsoft Print to PDF', DriverName: 'Microsoft Print To PDF', Default: true },
        { Name: 'OneNote (Desktop)', DriverName: 'OneNote', Default: false },
      ]),
      stderr: '',
    });

    const adapter = createSystemSpoolerAdapter({ platform: 'win32', execAsync: mockExec });
    const printers = await adapter.getPrinters();
    expect(printers).toEqual([]);
  });

  it('returns virtual printer when allowVirtual option is explicitly enabled', async () => {
    const mockExec = async () => ({
      stdout: JSON.stringify([
        { Name: 'Microsoft Print to PDF', DriverName: 'Microsoft Print To PDF', Default: true },
      ]),
      stderr: '',
    });

    const adapter = createSystemSpoolerAdapter({
      platform: 'win32',
      execAsync: mockExec,
      allowVirtualPrinters: true,
    });
    const printers = await adapter.getPrinters();
    expect(printers).toHaveLength(1);
    expect(printers[0].name).toBe('Microsoft Print to PDF');
  });
});

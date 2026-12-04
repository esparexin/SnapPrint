import { describe, expect, it } from 'vitest';
import {
  AGENT_PENDING_JOBS_MAX_WAIT_MS,
  AgentJobStatusUpdateRequestSchema,
  AgentPendingJobsQuerySchema,
  AgentPendingJobsResponseSchema,
  AgentRegisteredPrintersResponseSchema,
  PrintJobRecordSchema,
  PrintJobStatusSchema,
} from './index.js';

describe('PrintJob Contracts', () => {
  it('validates print job status enum', () => {
    expect(PrintJobStatusSchema.parse('pending')).toBe('pending');
    expect(PrintJobStatusSchema.parse('processing')).toBe('processing');
    expect(PrintJobStatusSchema.parse('completed')).toBe('completed');
    expect(PrintJobStatusSchema.parse('failed')).toBe('failed');
    expect(() => PrintJobStatusSchema.parse('unknown')).toThrow();
  });

  it('parses valid print job record with optional paperSizeMeta', () => {
    const now = new Date().toISOString();
    const job = PrintJobRecordSchema.parse({
      jobId: 'job_123456',
      studioId: 'std_test',
      orderId: 'ord_987654',
      itemId: 'item_1',
      assetId: 'asset_pdf_01',
      targetPrinterId: 'prn_hp_01',
      printerName: 'HP LaserJet Pro M126nw',
      colorMode: 'bw',
      paperSize: 'cps_custom_1',
      paperSizeMeta: { name: 'Custom Flyer', widthMm: 210, heightMm: 297 },
      sides: 'single',
      copies: 2,
      filename: 'invoice.pdf',
      createdAt: now,
    });

    expect(job.status).toBe('pending');
    expect(job.copies).toBe(2);
    expect(job.paperSizeMeta?.widthMm).toBe(210);
  });

  it('parses agent pending jobs response', () => {
    const now = new Date().toISOString();
    const res = AgentPendingJobsResponseSchema.parse({
      jobs: [
        {
          jobId: 'job_1',
          studioId: 'std_test',
          orderId: 'ord_1',
          itemId: 'itm_1',
          assetId: 'ast_1',
          targetPrinterId: 'prn_epson',
          printerName: 'Epson L3150',
          colorMode: 'color',
          paperSize: 'A4',
          sides: 'single',
          copies: 1,
          filename: 'photo.jpg',
          createdAt: now,
        },
      ],
    });
    expect(res.jobs).toHaveLength(1);
    expect(res.jobs[0].colorMode).toBe('color');
  });

  it('parses agent job status update request', () => {
    const req = AgentJobStatusUpdateRequestSchema.parse({ status: 'completed' });
    expect(req.status).toBe('completed');

    const failedReq = AgentJobStatusUpdateRequestSchema.parse({
      status: 'failed',
      errorMessage: 'Paper jam in tray 1',
    });
    expect(failedReq.errorMessage).toBe('Paper jam in tray 1');
  });

  it('validates agent registered printers response shape', () => {
    const res = AgentRegisteredPrintersResponseSchema.parse({
      deviceId: 'dev_win_01',
      studioId: 'std_sel_test',
      printers: [
        {
          id: 'epson_usb',
          name: 'EPSON L3250',
          driverName: 'EPSON L3250 Series',
          role: 'primary',
          printMode: 'both',
          status: 'online',
          isEnabled: true,
          isOsInstalled: true,
          isColorSupported: true,
          duplexSupport: 'unsupported',
          supportedPaperSizes: ['A4'],
          isDefaultOsPrinter: true,
          deviceId: 'dev_win_01',
          isOwnedByCurrentDevice: true,
          assignmentType: 'agent_discovered',
          lastSeenAt: new Date().toISOString(),
        },
      ],
    });
    expect(res.printers[0].isOwnedByCurrentDevice).toBe(true);
  });

  it('parses and clamps agent pending jobs long-poll query parameters', () => {
    expect(AgentPendingJobsQuerySchema.parse({}).waitMs).toBe(0);
    expect(AgentPendingJobsQuerySchema.parse({ waitMs: '-50' }).waitMs).toBe(0);
    expect(AgentPendingJobsQuerySchema.parse({ waitMs: 'invalid' }).waitMs).toBe(0);
    expect(AgentPendingJobsQuerySchema.parse({ waitMs: '15000' }).waitMs).toBe(15000);
    expect(AgentPendingJobsQuerySchema.parse({ waitMs: '999999' }).waitMs).toBe(
      AGENT_PENDING_JOBS_MAX_WAIT_MS
    );
  });
});

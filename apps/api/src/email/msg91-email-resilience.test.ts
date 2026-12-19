import { afterEach, describe, expect, it, vi } from 'vitest';
import { Msg91EmailError, Msg91EmailService } from './msg91-email-service.js';
import { createEmailService } from './email-service.js';
import { loadConfig, type AppConfig } from '../config.js';

describe('Msg91EmailService Validation, Non-Retry Safety, Concurrency & Log Redaction', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects invalid configuration and invalid email payloads before making HTTP calls', async () => {
    expect(
      () =>
        new Msg91EmailService({
          authKey: '  ',
          domain: 'snap.palnadu.dev',
          fromEmail: 'otp@snap.palnadu.dev',
        })
    ).toThrow('MSG91 configuration missing');
    expect(
      () =>
        new Msg91EmailService({
          authKey: 'key',
          domain: 'snap.palnadu.dev',
          fromEmail: 'not-an-email',
        })
    ).toThrow('fromEmail must be a valid email');

    const mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);
    const service = new Msg91EmailService({
      authKey: 'key',
      domain: 'snap.palnadu.dev',
      fromEmail: 'otp@snap.palnadu.dev',
    });

    await expect(
      service.sendEmail({ to: { email: 'invalid' }, subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' })
    ).rejects.toThrow('recipient email is required');
    await expect(
      service.sendEmail({
        to: { email: 'ok@example.com' },
        subject: 'Code',
        html: '<p>Hi</p>',
        text: 'Hi',
        kind: 'otp',
      })
    ).rejects.toThrow('OTP code is required');
    await expect(
      service.sendEmail({
        to: { email: 'ok@example.com' },
        subject: '   ',
        html: '<p>Hi</p>',
        text: 'Hi',
        kind: 'notification',
      })
    ).rejects.toThrow('subject is required');
    await expect(
      service.sendEmail({
        to: { email: 'ok@example.com' },
        subject: 'Hi',
        html: '',
        text: '  ',
        kind: 'notification',
      })
    ).rejects.toThrow('html or text body content is required');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('does not retry HTTP 422 validation errors and never leaks credentials or OTPs in logs/errors', async () => {
    const authKey = '430568SecretAuthKeyValue';
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      statusText: 'Unprocessable Entity',
      text: async () =>
        JSON.stringify({
          template_id: ['The template id field is required.'],
          'body.data': ['The body.data field is required when template id is not present.'],
          'body.type': ['The body.type field is required when template id is not present.'],
        }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const service = new Msg91EmailService({
      authKey,
      domain: 'snap.palnadu.dev',
      fromEmail: 'otp@snap.palnadu.dev',
      logger,
    });

    let caught: unknown;
    try {
      await service.sendEmail({
        to: { email: 'owner@example.com' },
        subject: 'Notice 654321',
        html: '<p>Secret body 654321</p>',
        text: 'Secret body 654321',
        kind: 'notification',
      });
    } catch (err) {
      caught = err;
    }

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(caught).toBeInstanceOf(Msg91EmailError);
    const err = caught as Msg91EmailError;
    expect(err.providerStatus).toBe(422);
    expect(err.retryable).toBe(false);
    expect(err.validationFields).toEqual(['template_id', 'body.data', 'body.type']);
    expect(err.message).not.toContain(authKey);
    expect(err.message).not.toContain('654321');
    expect(logger.error).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(logger.error.mock.calls[0]);
    expect(logged).not.toContain(authKey);
    expect(logged).not.toContain('654321');
    expect(logged).not.toContain('Secret body');
  });

  it('does not auto-retry non-idempotent POST on 5xx, network timeout, or MSG91 status=error', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      text: async () => 'Temporarily unavailable',
    });
    vi.stubGlobal('fetch', mockFetch);

    const service = new Msg91EmailService({
      authKey: 'test_auth_key',
      domain: 'snap.palnadu.dev',
      fromEmail: 'otp@snap.palnadu.dev',
      templateId: 'snap_otp',
    });

    await expect(
      service.sendEmail({
        to: { email: 'owner@example.com' },
        subject: 'SnapPrint Login Code: 445566',
        html: '<p>445566</p>',
        text: '445566',
        otp: '445566',
        kind: 'otp',
      })
    ).rejects.toMatchObject({ providerStatus: 503, retryable: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const netFetch = vi.fn().mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
    vi.stubGlobal('fetch', netFetch);
    await expect(
      service.sendEmail({
        to: { email: 'owner@example.com' },
        subject: 'SnapPrint Login Code: 445566',
        html: '<p>445566</p>',
        text: '445566',
        otp: '445566',
        kind: 'otp',
      })
    ).rejects.toMatchObject({ retryable: true });
    expect(netFetch).toHaveBeenCalledTimes(1);

    const errFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'error', message: 'Invalid domain' }),
    });
    vi.stubGlobal('fetch', errFetch);
    await expect(
      service.sendEmail({
        to: { email: 'bad@example.com' },
        subject: 'Notice',
        html: '<p>Notice</p>',
        text: 'Notice',
        kind: 'notification',
      })
    ).rejects.toThrow('MSG91 rejected email delivery: Invalid domain');
    expect(errFetch).toHaveBeenCalledTimes(1);
  });

  it('coalesces duplicate concurrent requests while allowing sequential resends', async () => {
    let resolveFetch!: () => void;
    const mockFetch = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = () =>
            resolve({ ok: true, status: 200, json: async () => ({ status: 'success' }) });
        })
    );
    vi.stubGlobal('fetch', mockFetch);

    const service = new Msg91EmailService({
      authKey: 'test_auth_key',
      domain: 'snap.palnadu.dev',
      fromEmail: 'otp@snap.palnadu.dev',
      templateId: 'snap_otp',
    });

    const params = {
      to: { email: 'owner@example.com' },
      subject: 'SnapPrint Login Code: 123456',
      html: '<p>123456</p>',
      text: '123456',
      otp: '123456',
      kind: 'otp' as const,
    };
    const p1 = service.sendEmail(params);
    const p2 = service.sendEmail(params);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    resolveFetch();
    await Promise.all([p1, p2]);

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ status: 'success' }),
    });
    await service.sendEmail({ ...params, otp: '654321' });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('trims blank templateId in loadConfig and ignores placeholder authkey in createEmailService', () => {
    const cfg = loadConfig({
      NODE_ENV: 'test',
      MSG91_AUTHKEY: '  your_msg91_authkey  ',
      MSG91_EMAIL_DOMAIN: ' snap.palnadu.dev ',
      MSG91_EMAIL_FROM: ' otp@snap.palnadu.dev ',
      MSG91_EMAIL_TEMPLATE_ID: '   ',
    });
    expect(cfg.msg91EmailTemplateId).toBeUndefined();
    expect(createEmailService(cfg as AppConfig)).not.toBeInstanceOf(Msg91EmailService);
  });
});

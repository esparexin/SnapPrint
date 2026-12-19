import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractOtpCode, Msg91EmailService } from './msg91-email-service.js';
import { createEmailService } from './email-service.js';
import type { AppConfig } from '../config.js';

describe('Msg91EmailService Payload Construction', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('extracts 6-digit OTP code correctly from content', () => {
    expect(extractOtpCode('Verification Code: 492817')).toBe('492817');
    expect(extractOtpCode(undefined, 'Your login OTP is 123456')).toBe('123456');
    expect(extractOtpCode('No code here', 'Still no code')).toBeUndefined();
  });

  it('sends OTP email using template_id and omits inline subject/body', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'success', message: 'Queued' }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const service = new Msg91EmailService({
      authKey: 'test_auth_key',
      domain: 'snap.palnadu.dev',
      fromEmail: 'otp@snap.palnadu.dev',
      fromName: 'SnapPrint Test',
      templateId: 'snap_otp',
    });

    await service.sendEmail({
      to: { email: 'owner@example.com', name: 'Shop Owner' },
      subject: 'SnapPrint Verification Code: 654321',
      html: '<p>Code: 654321</p>',
      text: 'Code: 654321',
      otp: '654321',
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toBe('https://control.msg91.com/api/v5/email/send');
    expect(options.headers.authkey).toBe('test_auth_key');

    const body = JSON.parse(options.body);
    expect(body.domain).toBe('snap.palnadu.dev');
    expect(body.template_id).toBe('snap_otp');
    expect(body.subject).toBeUndefined();
    expect(body.body).toBeUndefined();
    expect(body.from.email).toBe('otp@snap.palnadu.dev');
    expect(body.recipients[0].to[0].email).toBe('owner@example.com');
    expect(body.recipients[0].variables.otp).toBe('654321');
  });

  it('sends non-OTP notification emails with structured body { type, data } and omits template_id and variables', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'success', message: 'Queued' }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const service = new Msg91EmailService({
      authKey: 'test_auth_key',
      domain: 'snap.palnadu.dev',
      fromEmail: 'otp@snap.palnadu.dev',
      fromName: 'SnapPrint Test',
      templateId: 'snap_otp',
    });

    await service.sendEmail({
      to: { email: 'owner@example.com', name: 'Shop Owner' },
      subject: 'SnapPrint Security Notice',
      html: '<p>Your login email was updated.</p>',
      text: 'Your login email was updated.',
      kind: 'notification',
    });

    const [, options] = mockFetch.mock.calls[0];
    const body = JSON.parse(options.body);
    expect(body.template_id).toBeUndefined();
    expect(body.recipients[0].variables).toBeUndefined();
    expect(body.subject).toBe('SnapPrint Security Notice');
    expect(body.body).toEqual({
      type: 'text/html',
      data: '<p>Your login email was updated.</p>',
    });
  });

  it('falls back to text/plain structured body when html is empty and templateId is blank', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'success', message: 'Queued' }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const service = new Msg91EmailService({
      authKey: 'test_auth_key',
      domain: 'snap.palnadu.dev',
      fromEmail: 'otp@snap.palnadu.dev',
      templateId: '   ',
    });

    await service.sendEmail({
      to: { email: 'owner@example.com' },
      subject: 'SnapPrint Login Code: 112233',
      html: '',
      text: 'Your code is 112233',
      otp: '112233',
    });

    const [, options] = mockFetch.mock.calls[0];
    const body = JSON.parse(options.body);
    expect(body.template_id).toBeUndefined();
    expect(body.body).toEqual({ type: 'text/plain', data: 'Your code is 112233' });
  });

  it('does not hijack notification emails containing 6-digit numbers into OTP template', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'success' }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const service = new Msg91EmailService({
      authKey: 'test_auth_key',
      domain: 'snap.palnadu.dev',
      fromEmail: 'otp@snap.palnadu.dev',
      templateId: 'snap_otp',
    });

    await service.sendEmail({
      to: { email: 'owner@example.com' },
      subject: 'Subscription Notice',
      html: '<p>Invoice 987654 update</p>',
      text: 'Invoice 987654 update',
      kind: 'notification',
    });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.template_id).toBeUndefined();
    expect(body.body.type).toBe('text/html');
  });

  it('createEmailService selects Msg91EmailService when configured', () => {
    const config = {
      nodeEnv: 'development',
      msg91AuthKey: 'test_key',
      msg91EmailDomain: 'snap.palnadu.dev',
      msg91EmailFrom: 'otp@snap.palnadu.dev',
      msg91EmailTemplateId: 'snap_otp',
    } as AppConfig;

    expect(createEmailService(config)).toBeInstanceOf(Msg91EmailService);
  });
});

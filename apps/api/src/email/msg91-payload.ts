import { createHash } from 'node:crypto';
import type { SendEmailParams } from './email-service.js';

export const BASIC_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class Msg91EmailError extends Error {
  readonly providerStatus?: number;
  readonly retryable: boolean;
  readonly validationFields?: string[];

  constructor(
    message: string,
    opts: { providerStatus?: number; retryable: boolean; validationFields?: string[] }
  ) {
    super(message);
    this.name = 'Msg91EmailError';
    this.providerStatus = opts.providerStatus;
    this.retryable = opts.retryable;
    this.validationFields = opts.validationFields;
  }
}

export function extractOtpCode(...sources: (string | undefined)[]): string | undefined {
  for (const source of sources) {
    if (!source) continue;
    const match = source.match(/\b\d{6}\b/);
    if (match) return match[0];
  }
  return undefined;
}

export function redactSensitiveText(input: string): string {
  return input
    .replace(/\b\d{6}\b/g, '[REDACTED_OTP]')
    .replace(/(?:Bearer\s+|authkey["':=\s]+)[A-Za-z0-9._-]+/gi, '[REDACTED_CREDENTIAL]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 300);
}

export function summarizeMsg91ErrorResponse(
  rawText: string,
  statusText: string
): { summary: string; validationFields?: string[] } {
  if (!rawText.trim()) return { summary: statusText || 'Empty response' };
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const errorsObj =
      parsed.errors && typeof parsed.errors === 'object' && !Array.isArray(parsed.errors)
        ? (parsed.errors as Record<string, unknown>)
        : parsed;
    const validationFields = Object.keys(errorsObj).filter((k) => Array.isArray(errorsObj[k]));
    if (validationFields.length > 0) {
      const details = validationFields
        .map((field) => {
          const msgs = errorsObj[field] as unknown[];
          return `${field}: ${typeof msgs[0] === 'string' ? msgs[0] : 'invalid'}`;
        })
        .join('; ');
      return { summary: redactSensitiveText(details), validationFields };
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return { summary: redactSensitiveText(parsed.message) };
    }
  } catch {
    // Non-JSON response body
  }
  return { summary: redactSensitiveText(rawText) };
}

export function buildMsg91Payload(
  params: SendEmailParams,
  cfg: { fromName: string; fromEmail: string; domain: string; templateId?: string }
): {
  payload: Record<string, unknown>;
  mode: 'template' | 'inline';
  kind: 'otp' | 'notification';
  dedupKey: string;
} {
  const toEmail = params.to?.email?.trim();
  if (!toEmail || !BASIC_EMAIL_RE.test(toEmail)) {
    throw new Msg91EmailError('MSG91 email payload invalid: recipient email is required.', {
      retryable: false,
    });
  }
  const toName = params.to?.name?.trim() || 'Shop Owner';
  const isNotification = params.kind === 'notification';
  const otpCode = isNotification
    ? ''
    : params.otp?.trim() || extractOtpCode(params.subject, params.text) || '';
  const useOtpTemplate = Boolean(cfg.templateId) && !isNotification && Boolean(otpCode);
  const kind: 'otp' | 'notification' = isNotification || !otpCode ? 'notification' : 'otp';

  const recipient: Record<string, unknown> = { to: [{ name: toName, email: toEmail }] };
  const payload: Record<string, unknown> = {
    recipients: [recipient],
    from: { name: cfg.fromName, email: cfg.fromEmail },
    domain: cfg.domain,
  };

  let mode: 'template' | 'inline';
  let fingerprint: string;

  if (useOtpTemplate) {
    mode = 'template';
    recipient.variables = { name: toName, otp: otpCode, ...(params.variables ?? {}) };
    payload.template_id = cfg.templateId;
    fingerprint = `template:${cfg.templateId}:${otpCode}`;
  } else {
    mode = 'inline';
    const subject = params.subject?.trim();
    if (!subject) {
      throw new Msg91EmailError('MSG91 email payload invalid: subject is required.', {
        retryable: false,
      });
    }
    const html = params.html?.trim();
    const text = params.text?.trim();
    if (!html && !text) {
      throw new Msg91EmailError(
        'MSG91 email payload invalid: html or text body content is required.',
        { retryable: false }
      );
    }
    const body = html ? { type: 'text/html', data: html } : { type: 'text/plain', data: text! };
    payload.subject = subject;
    payload.body = body;
    fingerprint = `inline:${subject}:${body.type}:${body.data}`;
  }

  const dedupKey = createHash('sha256')
    .update(`${mode}|${kind}|${toEmail.toLowerCase()}|${fingerprint}`)
    .digest('hex');

  return { payload, mode, kind, dedupKey };
}

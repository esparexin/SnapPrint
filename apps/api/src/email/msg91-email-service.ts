import type { EmailLogger, EmailService, SendEmailParams } from './email-service.js';
import {
  BASIC_EMAIL_RE,
  buildMsg91Payload,
  Msg91EmailError,
  redactSensitiveText,
  summarizeMsg91ErrorResponse,
} from './msg91-payload.js';

export { Msg91EmailError };

export interface Msg91EmailServiceOptions {
  authKey: string;
  domain: string;
  fromEmail: string;
  fromName?: string;
  templateId?: string;
  endpointUrl?: string;
  logger?: EmailLogger;
  timeoutMs?: number;
}

const isTransientHttpStatus = (status: number) => status === 429 || status >= 500;

export class Msg91EmailService implements EmailService {
  private readonly authKey: string;
  private readonly domain: string;
  private readonly fromEmail: string;
  private readonly fromName: string;
  private readonly templateId?: string;
  private readonly endpointUrl: string;
  private readonly logger?: EmailLogger;
  private readonly timeoutMs: number;
  private readonly inFlightRequests = new Map<string, Promise<void>>();

  constructor(options: Msg91EmailServiceOptions) {
    const authKey = options.authKey?.trim();
    const domain = options.domain?.trim();
    const fromEmail = options.fromEmail?.trim();
    const endpointUrl =
      options.endpointUrl?.trim() || 'https://control.msg91.com/api/v5/email/send';

    if (!authKey) throw new Error('MSG91 configuration missing: authKey must be provided.');
    if (!domain) throw new Error('MSG91 configuration missing: domain must be provided.');
    if (!fromEmail || !BASIC_EMAIL_RE.test(fromEmail)) {
      throw new Error('MSG91 configuration invalid: fromEmail must be a valid email address.');
    }
    let parsedEndpoint: URL;
    try {
      parsedEndpoint = new URL(endpointUrl);
    } catch {
      throw new Error('MSG91 configuration invalid: endpointUrl must be a valid URL.');
    }
    if (parsedEndpoint.protocol !== 'https:' && parsedEndpoint.protocol !== 'http:') {
      throw new Error('MSG91 configuration invalid: endpointUrl must use http or https.');
    }

    this.authKey = authKey;
    this.domain = domain;
    this.fromEmail = fromEmail;
    this.fromName = options.fromName?.trim() || 'SnapPrint';
    this.templateId = options.templateId?.trim() || undefined;
    this.endpointUrl = endpointUrl;
    this.logger = options.logger;
    this.timeoutMs = Math.max(100, options.timeoutMs ?? 10_000);
  }

  async sendEmail(params: SendEmailParams): Promise<void> {
    const { payload, mode, kind, dedupKey } = buildMsg91Payload(params, {
      fromName: this.fromName,
      fromEmail: this.fromEmail,
      domain: this.domain,
      templateId: this.templateId,
    });

    const existing = this.inFlightRequests.get(dedupKey);
    if (existing) {
      this.logger?.info(
        { provider: 'msg91', mode, kind, domain: this.domain },
        'Coalesced duplicate in-flight MSG91 email request'
      );
      return existing;
    }

    const requestPromise = this.dispatchOnce(payload, mode, kind).finally(() => {
      this.inFlightRequests.delete(dedupKey);
    });
    this.inFlightRequests.set(dedupKey, requestPromise);
    return requestPromise;
  }

  private async dispatchOnce(
    payload: Record<string, unknown>,
    mode: 'template' | 'inline',
    kind: 'otp' | 'notification'
  ): Promise<void> {
    let response: Response;
    try {
      const signal =
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(this.timeoutMs)
          : undefined;
      response = await fetch(this.endpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          authkey: this.authKey,
        },
        body: JSON.stringify(payload),
        ...(signal ? { signal } : {}),
      });
    } catch (err) {
      const msg = redactSensitiveText(err instanceof Error ? err.message : 'Network error');
      this.logger?.error(
        {
          provider: 'msg91',
          mode,
          kind,
          domain: this.domain,
          errorName: err instanceof Error ? err.name : 'Error',
        },
        'MSG91 request failed before response'
      );
      throw new Msg91EmailError(`MSG91 request failed: ${msg}`, { retryable: true });
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      const { summary, validationFields } = summarizeMsg91ErrorResponse(
        errorText,
        response.statusText
      );
      const retryable = isTransientHttpStatus(response.status);
      this.logger?.error(
        {
          provider: 'msg91',
          mode,
          kind,
          domain: this.domain,
          providerStatus: response.status,
          retryable,
          validationFields,
        },
        'MSG91 email delivery failed'
      );
      throw new Msg91EmailError(`MSG91 API error (${response.status}): ${summary}`, {
        providerStatus: response.status,
        retryable,
        validationFields,
      });
    }

    const data = (await response.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      hasError?: boolean;
    };
    if (data.status === 'error' || data.hasError === true) {
      const msg = redactSensitiveText(data.message || 'Unknown MSG91 error');
      this.logger?.error(
        { provider: 'msg91', mode, kind, domain: this.domain, providerStatus: response.status },
        'MSG91 rejected email delivery'
      );
      throw new Msg91EmailError(`MSG91 rejected email delivery: ${msg}`, {
        providerStatus: response.status,
        retryable: false,
      });
    }

    this.logger?.info(
      { provider: 'msg91', mode, kind, domain: this.domain },
      'MSG91 email dispatched'
    );
  }
}

import type { EmailLogger, EmailService, SendEmailParams } from './email-service.js';
import {
  BASIC_EMAIL_RE,
  buildMsg91Payload,
  extractOtpCode,
  Msg91EmailError,
  redactSensitiveText,
  summarizeMsg91ErrorResponse,
} from './msg91-payload.js';

export { extractOtpCode, Msg91EmailError };

export interface Msg91EmailServiceOptions {
  authKey: string;
  domain: string;
  fromEmail: string;
  fromName?: string;
  templateId?: string;
  endpointUrl?: string;
  logger?: EmailLogger;
  maxRetries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
}

const isRetryableHttpStatus = (status: number) => status === 429 || status >= 500;
const sleep = (ms: number) =>
  ms <= 0 ? Promise.resolve() : new Promise<void>((r) => setTimeout(r, ms));

export class Msg91EmailService implements EmailService {
  private readonly authKey: string;
  private readonly domain: string;
  private readonly fromEmail: string;
  private readonly fromName: string;
  private readonly templateId?: string;
  private readonly endpointUrl: string;
  private readonly logger?: EmailLogger;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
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
    this.maxRetries = Math.max(0, options.maxRetries ?? 1);
    this.retryDelayMs = Math.max(0, options.retryDelayMs ?? 250);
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

    const requestPromise = this.dispatchWithRetry(payload, mode, kind).finally(() => {
      this.inFlightRequests.delete(dedupKey);
    });
    this.inFlightRequests.set(dedupKey, requestPromise);
    return requestPromise;
  }

  private async dispatchWithRetry(
    payload: Record<string, unknown>,
    mode: 'template' | 'inline',
    kind: 'otp' | 'notification'
  ): Promise<void> {
    const bodyJson = JSON.stringify(payload);
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const signal =
          typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? AbortSignal.timeout(this.timeoutMs)
            : undefined;
        const response = await fetch(this.endpointUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            authkey: this.authKey,
          },
          body: bodyJson,
          ...(signal ? { signal } : {}),
        });

        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          const { summary, validationFields } = summarizeMsg91ErrorResponse(
            errorText,
            response.statusText
          );
          const retryable = isRetryableHttpStatus(response.status);
          const err = new Msg91EmailError(`MSG91 API error (${response.status}): ${summary}`, {
            providerStatus: response.status,
            retryable,
            validationFields,
          });
          if (!retryable || attempt >= this.maxRetries) {
            this.logger?.error(
              {
                provider: 'msg91',
                mode,
                kind,
                domain: this.domain,
                providerStatus: response.status,
                retryable,
                attempt: attempt + 1,
                validationFields,
              },
              'MSG91 email delivery failed'
            );
            throw err;
          }
          this.logger?.warn(
            {
              provider: 'msg91',
              mode,
              kind,
              domain: this.domain,
              providerStatus: response.status,
              attempt: attempt + 1,
            },
            'MSG91 transient API failure; retrying'
          );
          await sleep(this.retryDelayMs);
          continue;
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
        return;
      } catch (err) {
        if (err instanceof Msg91EmailError) throw err;
        if (attempt >= this.maxRetries) {
          const msg = redactSensitiveText(err instanceof Error ? err.message : 'Network error');
          this.logger?.error(
            { provider: 'msg91', mode, kind, domain: this.domain, attempt: attempt + 1 },
            'MSG91 network failure'
          );
          throw new Msg91EmailError(`MSG91 request failed: ${msg}`, { retryable: true });
        }
        this.logger?.warn(
          { provider: 'msg91', mode, kind, domain: this.domain, attempt: attempt + 1 },
          'MSG91 network error; retrying'
        );
        await sleep(this.retryDelayMs);
      }
    }
  }
}

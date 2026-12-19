import type { AppConfig } from '../config.js';
import { Msg91EmailService } from './msg91-email-service.js';

export interface EmailLogger {
  info(obj: Record<string, unknown>, msg: string): void;
  warn(obj: Record<string, unknown>, msg: string): void;
  error(obj: Record<string, unknown>, msg: string): void;
}

export interface SendEmailParams {
  to: { email: string; name?: string };
  subject: string;
  html: string;
  text: string;
  otp?: string;
  kind?: 'otp' | 'notification';
  variables?: Record<string, string>;
}

export interface EmailService {
  sendEmail(params: SendEmailParams): Promise<void>;
}

export class ZeptoMailEmailService implements EmailService {
  constructor(
    private readonly apiToken: string,
    private readonly fromEmail: string,
    private readonly fromName: string,
    private readonly bounceAddress?: string
  ) {}

  async sendEmail(params: SendEmailParams): Promise<void> {
    const payload = {
      from: { address: this.fromEmail, name: this.fromName },
      to: [
        {
          email_address: {
            address: params.to.email,
            name: params.to.name || '',
          },
        },
      ],
      subject: params.subject,
      htmlbody: params.html,
      textbody: params.text,
      ...(this.bounceAddress ? { bounce_address: this.bounceAddress } : {}),
    };

    const response = await fetch('https://api.zeptomail.in/v1.1/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Zoho-enczapikey ${this.apiToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`ZeptoMail API error (${response.status})`);
    }
  }
}

export class MemoryEmailService implements EmailService {
  private sentEmails: SendEmailParams[] = [];

  async sendEmail(params: SendEmailParams): Promise<void> {
    this.sentEmails.push({ ...params });
  }

  getSentEmails(): readonly SendEmailParams[] {
    return [...this.sentEmails];
  }

  getLastEmailFor(email: string): SendEmailParams | undefined {
    return [...this.sentEmails]
      .reverse()
      .find((e) => e.to.email.toLowerCase() === email.toLowerCase());
  }

  clear(): void {
    this.sentEmails = [];
  }
}

export function createEmailService(config: AppConfig, logger?: EmailLogger): EmailService {
  const msg91AuthKey = config.msg91AuthKey?.trim();
  const msg91EmailDomain = config.msg91EmailDomain?.trim();
  const msg91EmailFrom = config.msg91EmailFrom?.trim();
  const msg91TemplateId = config.msg91EmailTemplateId?.trim() || undefined;
  const isMsg91Configured = Boolean(
    msg91AuthKey && msg91AuthKey !== 'your_msg91_authkey' && msg91EmailDomain && msg91EmailFrom
  );

  if (isMsg91Configured) {
    return new Msg91EmailService({
      authKey: msg91AuthKey!,
      domain: msg91EmailDomain!,
      fromEmail: msg91EmailFrom!,
      fromName: config.zeptoMailFromName?.trim() || 'SnapPrint',
      templateId: msg91TemplateId,
      logger,
    });
  }

  const isZeptoConfigured =
    Boolean(config.zeptoMailApiToken) && config.zeptoMailApiToken !== 'your_zeptomail_api_token';

  if (isZeptoConfigured) {
    if (!config.zeptoMailFromEmail) {
      throw new Error('ZeptoMail configuration missing: ZEPTOMAIL_FROM_EMAIL must be configured.');
    }
    return new ZeptoMailEmailService(
      config.zeptoMailApiToken!,
      config.zeptoMailFromEmail,
      config.zeptoMailFromName,
      config.zeptoMailBounceAddress
    );
  }

  if (config.nodeEnv !== 'test') {
    throw new Error('ZeptoMail configuration missing: ZEPTOMAIL_API_TOKEN must be configured.');
  }
  return new MemoryEmailService();
}

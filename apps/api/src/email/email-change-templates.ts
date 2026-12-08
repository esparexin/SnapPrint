import type { RenderedEmail } from './email-templates.js';

const LOGO_URL = 'https://snap.palnadu.dev/brand/snapprint-email-logo-320px.png';

function wrapEmailLayout(title: string, heading: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${title}</title></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; color: #111827; background-color: #f9fafb;">
  <div style="max-width: 520px; margin: 0 auto; background: #ffffff; padding: 32px; border-radius: 8px; border: 1px solid #e5e7eb;">
    <div style="margin-bottom: 24px; text-align: left;">
      <img src="${LOGO_URL}" alt="SnapPrint" width="160" height="36" style="display: block; width: 160px; height: auto; border: 0; outline: none; text-decoration: none;" />
    </div>
    <h2 style="margin-top: 0; color: #111827; font-size: 20px;">${heading}</h2>
    ${bodyHtml}
    <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 24px 0;">
    <p style="color: #9ca3af; font-size: 12px; margin-bottom: 0;">SnapPrint — Autonomous Studio & Xerox Printing Platform</p>
  </div>
</body>
</html>`;
}

export function renderEmailChangeCurrentOtpEmail(code: string, expiryMinutes = 15): RenderedEmail {
  const subject = `SnapPrint Email Change Verification Code: ${code}`;
  const text = `Hello from SnapPrint!\n\nUse this code to verify your current login email before changing it:\n\n${code}\n\nThis single-use code expires in ${expiryMinutes} minutes.\nIf you did not request to change your login email, do not share this code and review your account security immediately.`;
  const html = wrapEmailLayout(
    subject,
    'Verify Your Current Login Email',
    `<p style="color: #4b5563; font-size: 15px; line-height: 1.5;">Enter the verification code below to authorize replacing your SnapPrint login email:</p>
    <div style="text-align: center; margin: 28px 0; padding: 18px; background: #f3f4f6; border-radius: 6px;">
      <span style="font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #1f2937; font-family: monospace;">${code}</span>
    </div>
    <p style="color: #6b7280; font-size: 13px; line-height: 1.5;">This single-use code expires in ${expiryMinutes} minutes.<br>If you did not request this change, ignore this message and do not share this code.</p>`
  );
  return { subject, html, text };
}

export function renderEmailChangeNewOtpEmail(code: string, expiryMinutes = 15): RenderedEmail {
  const subject = `SnapPrint New Email Verification Code: ${code}`;
  const text = `Hello from SnapPrint!\n\nUse this code to confirm this address as your new SnapPrint login email:\n\n${code}\n\nThis single-use code expires in ${expiryMinutes} minutes.\nIf you did not request this change, you can safely ignore this message.`;
  const html = wrapEmailLayout(
    subject,
    'Confirm Your New Login Email',
    `<p style="color: #4b5563; font-size: 15px; line-height: 1.5;">Enter the verification code below to complete moving your SnapPrint login to this email address:</p>
    <div style="text-align: center; margin: 28px 0; padding: 18px; background: #f3f4f6; border-radius: 6px;">
      <span style="font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #1f2937; font-family: monospace;">${code}</span>
    </div>
    <p style="color: #6b7280; font-size: 13px; line-height: 1.5;">This single-use code expires in ${expiryMinutes} minutes.<br>If you did not initiate this request, you can ignore this email.</p>`
  );
  return { subject, html, text };
}

export function renderEmailChangedOldNoticeEmail(params: {
  newEmailMasked: string;
  changedAtIso: string;
}): RenderedEmail {
  const subject = 'SnapPrint Security Notice: Your Login Email Was Changed';
  const text = `Your SnapPrint login email was changed on ${params.changedAtIso} to ${params.newEmailMasked}.\n\nAll active sessions have been signed out. You can no longer sign in with this email address.\n\nIf you did not authorize this change, contact SnapPrint support immediately.`;
  const html = wrapEmailLayout(
    subject,
    'Login Email Changed',
    `<p style="color: #4b5563; font-size: 15px; line-height: 1.5;">Your SnapPrint account login email was updated on <strong>${params.changedAtIso}</strong> to <strong>${params.newEmailMasked}</strong>.</p>
    <p style="color: #4b5563; font-size: 15px; line-height: 1.5;">All existing sessions have been signed out, and this email address can no longer be used to sign in to that account.</p>
    <p style="color: #991b1b; font-size: 13px; line-height: 1.5;">If you did not authorize this change, contact SnapPrint support immediately.</p>`
  );
  return { subject, html, text };
}

export function renderEmailChangedNewNoticeEmail(params: { changedAtIso: string }): RenderedEmail {
  const subject = 'SnapPrint: Your Login Email Has Been Updated';
  const text = `Your SnapPrint account login email was updated to this address on ${params.changedAtIso}.\n\nAll existing sessions were signed out for security. Please sign in using this email address.`;
  const html = wrapEmailLayout(
    subject,
    'New Login Email Active',
    `<p style="color: #4b5563; font-size: 15px; line-height: 1.5;">This email address is now your active SnapPrint login email (updated on <strong>${params.changedAtIso}</strong>).</p>
    <p style="color: #4b5563; font-size: 15px; line-height: 1.5;">All previous sessions were signed out for security. Please sign in with this email address to continue.</p>`
  );
  return { subject, html, text };
}

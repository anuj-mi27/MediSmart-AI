import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { AppError } from '../utils/httpError.js';
import { maskEmail } from '../utils/normalize.js';

export interface DevOutboxEmail {
  id: string;
  toMasked: string;
  toEmail: string;
  subject: string;
  actionUrl: string;
  kind: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';
  createdAt: string;
  devOnlyNotice: string;
}

const devOnlyEmailOutbox: DevOutboxEmail[] = [];

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderMediSmartEmailTemplate(params: {
  recipientName: string;
  eyebrow: string;
  heading: string;
  bodyCopy: string;
  ctaLabel: string;
  ctaUrl: string;
  expiryNote: string;
}): string {
  const safeName = escapeHtml(params.recipientName);
  const safeEyebrow = escapeHtml(params.eyebrow);
  const safeHeading = escapeHtml(params.heading);
  const safeBody = escapeHtml(params.bodyCopy);
  const safeCtaLabel = escapeHtml(params.ctaLabel);
  const safeCtaUrl = escapeHtml(params.ctaUrl);
  const safeExpiry = escapeHtml(params.expiryNote);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#0B1B32;padding:24px 32px;">
              <span style="display:inline-block;font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:-0.02em;">
                MediSmart <span style="color:#5EEAD4;">AI</span>
              </span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 12px 0;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#0D9488;">
                ${safeEyebrow}
              </p>
              <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:700;color:#0F172A;">
                ${safeHeading}
              </h1>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#334155;">
                Hello ${safeName},
              </p>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#475569;">
                ${safeBody}
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
                <tr>
                  <td style="border-radius:8px;background-color:#0D9488;">
                    <a href="${safeCtaUrl}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">
                      ${safeCtaLabel}
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#64748B;">
                ${safeExpiry}
              </p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#94A3B8;word-break:break-all;">
                If the button does not work, copy and paste this link into your browser:<br />
                <span style="color:#0D9488;">${safeCtaUrl}</span>
              </p>
            </td>
          </tr>
          <tr>
            <td style="border-top:1px solid #E2E8F0;background-color:#F8FAFC;padding:20px 32px;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748B;">
                MediSmart AI · Secure Digital Healthcare Platform<br />
                If you did not initiate this request, you may safely ignore this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

let cachedTransporter: nodemailer.Transporter | null = null;

export function isEmailProviderConfigured(): boolean {
  return Boolean(env.SMTP_HOST.trim());
}

function getTransporter(): nodemailer.Transporter | null {
  if (!isEmailProviderConfigured()) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? {
              user: env.SMTP_USER,
              pass: env.SMTP_PASS,
            }
          : undefined,
    });
  }
  return cachedTransporter;
}

async function dispatchEmail(params: {
  toEmail: string;
  subject: string;
  html: string;
  text: string;
  actionUrl: string;
  kind: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';
}): Promise<void> {
  const transporter = getTransporter();

  if (transporter) {
    try {
      await transporter.sendMail({
        from: env.EMAIL_FROM,
        to: params.toEmail,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
      return;
    } catch (err) {
      console.error(
        '[email] SMTP dispatch failed:',
        err instanceof Error ? err.message : 'Unknown error'
      );
      throw new AppError(
        503,
        'Verification email service is temporarily unavailable. Please try again later.',
        'VERIFICATION_EMAIL_UNAVAILABLE'
      );
    }
  }

  if (env.NODE_ENV === 'production') {
    throw new AppError(
      503,
      'Verification email service is not configured on the server (SMTP_HOST, SMTP_USER, SMTP_PASS).',
      'VERIFICATION_EMAIL_UNAVAILABLE'
    );
  }

  // Explicitly labeled development/test-only email capture (never silently marks emails verified)
  devOnlyEmailOutbox.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    toMasked: maskEmail(params.toEmail),
    toEmail: params.toEmail,
    subject: params.subject,
    actionUrl: params.actionUrl,
    kind: params.kind,
    createdAt: new Date().toISOString(),
    devOnlyNotice: 'DEVELOPMENT-ONLY EMAIL TESTING MECHANISM (SMTP NOT CONFIGURED)',
  });

  if (devOnlyEmailOutbox.length > 25) {
    devOnlyEmailOutbox.length = 25;
  }

  if (env.NODE_ENV === 'development') {
    console.info(
      `[DEV-ONLY EMAIL OUTBOX] Queued ${params.kind} email for ${maskEmail(params.toEmail)}. Inspect /api/auth/dev/outbox in development mode.`
    );
  }
}

export async function sendVerificationEmail(params: {
  toEmail: string;
  fullName: string;
  rawToken: string;
}): Promise<void> {
  const verifyUrl = `${env.APP_ORIGIN}/verify-email?token=${encodeURIComponent(params.rawToken)}`;
  const subject = 'Verify your MediSmart AI email address';
  const html = renderMediSmartEmailTemplate({
    recipientName: params.fullName,
    eyebrow: 'Account Verification',
    heading: 'Verify your email address',
    bodyCopy:
      'Thank you for registering with MediSmart AI. Please confirm your email address to continue your account verification.',
    ctaLabel: 'Verify Email Address',
    ctaUrl: verifyUrl,
    expiryNote: `This link expires in ${env.EMAIL_VERIFICATION_TTL_MINUTES} minutes and can only be used once.`,
  });
  const text = `Hello ${params.fullName},\n\nVerify your MediSmart AI email address using the link below (expires in ${env.EMAIL_VERIFICATION_TTL_MINUTES} minutes):\n${verifyUrl}\n`;

  await dispatchEmail({
    toEmail: params.toEmail,
    subject,
    html,
    text,
    actionUrl: verifyUrl,
    kind: 'EMAIL_VERIFICATION',
  });
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  fullName: string;
  rawToken: string;
}): Promise<void> {
  const resetUrl = `${env.APP_ORIGIN}/reset-password?token=${encodeURIComponent(params.rawToken)}`;
  const subject = 'Reset your MediSmart AI password';
  const html = renderMediSmartEmailTemplate({
    recipientName: params.fullName,
    eyebrow: 'Security Request',
    heading: 'Reset your password',
    bodyCopy:
      'We received a request to reset the password for your MediSmart AI account. Click the button below to choose a new password.',
    ctaLabel: 'Reset Password',
    ctaUrl: resetUrl,
    expiryNote: `This reset link expires in ${env.PASSWORD_RESET_TTL_MINUTES} minutes and will be invalidated immediately after use.`,
  });
  const text = `Hello ${params.fullName},\n\nReset your MediSmart AI password using the link below (expires in ${env.PASSWORD_RESET_TTL_MINUTES} minutes):\n${resetUrl}\n`;

  await dispatchEmail({
    toEmail: params.toEmail,
    subject,
    html,
    text,
    actionUrl: resetUrl,
    kind: 'PASSWORD_RESET',
  });
}

export function getDevOnlyEmailOutbox(): DevOutboxEmail[] {
  if (env.NODE_ENV === 'production') {
    return [];
  }
  return devOnlyEmailOutbox;
}

export function clearDevOnlyEmailOutbox(): void {
  devOnlyEmailOutbox.length = 0;
}

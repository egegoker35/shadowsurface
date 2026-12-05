import { Resend } from 'resend';
import { createTransport } from 'nodemailer';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const smtpTransporter = process.env.SMTP_HOST ? createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
}) : null;

/** The verified sending identity for this product. */
const VERIFIED_SENDER = 'ShadowSurface <noreply@shadowsurface.app>';

/**
 * Resolve the From address.
 *
 * `onboarding@resend.dev` is Resend's shared test sender: it only delivers to the Resend
 * account owner, so any other recipient is refused with a 403 while the API call still looks
 * successful to the caller. Relying on EMAIL_FROM alone meant password resets silently never
 * reached real users. Anything pointing at resend.dev is therefore ignored in favour of the
 * verified domain.
 */
function resolveSender(): string {
  const configured = (process.env.EMAIL_FROM || '').trim();
  if (!configured) return VERIFIED_SENDER;
  if (/resend\.dev/i.test(configured)) return VERIFIED_SENDER;
  return configured;
}

const baseUrl = () =>
  process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://shadowsurface.app';

async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }): Promise<boolean> {
  const from = resolveSender();

  // Try Resend first
  if (resend) {
    try {
      const { error } = await resend.emails.send({ from, to, subject, html });
      if (error) {
        console.error(`[Email] Resend rejected ${to}:`, error.message);
      } else {
        console.log(`[Email] Sent via Resend to ${to}`);
        return true;
      }
    } catch (e: any) {
      console.error('[Email] Resend failed:', e.message);
    }
  }

  // Try SMTP fallback
  if (smtpTransporter) {
    try {
      await smtpTransporter.sendMail({ from, to, subject, html });
      console.log(`[Email] Sent via SMTP to ${to}`);
      return true;
    } catch (e: any) {
      console.error('[Email] SMTP failed:', e.message);
    }
  }

  // Dev fallback: log to console
  console.log(`[DEV Email] To: ${to} | Subject: ${subject}`);
  return false;
}

/** Shared shell so every product email looks the same in a mail client. */
function layout(title: string, body: string): string {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1f2937;">
  <div style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#059669;font-weight:700;">ShadowSurface</div>
  <h2 style="color:#111827;margin:8px 0 16px;font-size:20px;">${title}</h2>
  ${body}
  <p style="color:#9ca3af;font-size:12px;margin-top:28px;border-top:1px solid #e5e7eb;padding-top:12px;">
    ShadowSurface — external attack surface monitoring.<br/>
    <a href="${baseUrl()}" style="color:#059669;">${baseUrl().replace(/^https?:\/\//, '')}</a>
  </p>
</div>`;
}

const button = (url: string, label: string) =>
  `<p style="text-align:center;margin:28px 0;"><a href="${url}" style="background:#10b981;color:#ffffff;padding:12px 26px;border-radius:6px;text-decoration:none;display:inline-block;font-weight:700;">${label}</a></p>`;

export async function sendVerificationEmail(email: string, token: string): Promise<boolean> {
  const url = `${baseUrl()}/verify?token=${token}`;
  return sendEmail({
    to: email,
    subject: 'Verify your ShadowSurface account',
    html: layout('Confirm your email address', `
      <p>Welcome to ShadowSurface. Confirm your address to finish setting up your workspace.</p>
      ${button(url, 'Verify email')}
      <p style="color:#6b7280;font-size:12px;">Or open this link: <a href="${url}">${url}</a></p>
      <p style="color:#9ca3af;font-size:12px;">This link expires in 24 hours.</p>`),
  });
}

export async function sendPasswordResetEmail(email: string, token: string): Promise<boolean> {
  const url = `${baseUrl()}/reset-password?token=${token}`;
  console.log(`[Password Reset] Generated URL: ${url}`);
  return sendEmail({
    to: email,
    subject: 'Reset your ShadowSurface password',
    html: layout('Reset your password', `
      <p>You asked to reset the password for your ShadowSurface account. Choose a new one here:</p>
      ${button(url, 'Set a new password')}
      <p style="color:#6b7280;font-size:12px;">Or copy this link: <a href="${url}">${url}</a></p>
      <p style="color:#9ca3af;font-size:12px;">This link expires in 1 hour and can be used once. If you did not request it, you can ignore this email — your password stays unchanged.</p>`),
  });
}

export async function sendPlanActivatedEmail(
  email: string,
  plan: string,
  setPasswordUrl?: string
): Promise<boolean> {
  const label = plan.charAt(0).toUpperCase() + plan.slice(1);
  const accountBlock = setPasswordUrl
    ? `<p>Your account is ready. Choose a password to sign in:</p>
      ${button(setPasswordUrl, 'Set your password')}
      <p style="color:#6b7280;font-size:12px;">Or copy this link: <a href="${setPasswordUrl}">${setPasswordUrl}</a></p>
      <p style="color:#9ca3af;font-size:12px;">This link expires in 1 hour and works once.</p>`
    : `<p>Sign in and keep scanning at <a href="${baseUrl()}/login">${baseUrl()}/login</a>.</p>`;
  return sendEmail({
    to: email,
    subject: `Your ShadowSurface ${label} plan is active`,
    html: layout('Payment received — your plan is active', `
      <p>Your <strong>${label}</strong> plan is active for the next 30 days.</p>
      ${accountBlock}
      <p style="color:#9ca3af;font-size:12px;">Questions? Reply to this email or write to destek@shadowsurface.app.</p>`),
  });
}

export async function sendInviteEmail(to: string, inviteLink: string, orgName: string): Promise<boolean> {
  const url = `${baseUrl()}${inviteLink}`;
  return sendEmail({
    to,
    subject: `${orgName} invited you to ShadowSurface`,
    html: layout('You have been invited', `
      <p><strong>${orgName}</strong> invited you to their ShadowSurface workspace, where you can see the team's external attack surface, scans and reports.</p>
      ${button(url, 'Accept invitation')}
      <p style="color:#6b7280;font-size:12px;">Or copy this link: <a href="${url}">${url}</a></p>
      <p style="color:#9ca3af;font-size:12px;">This invitation expires in 7 days and works once. If you were not expecting it, ignore this email.</p>`),
  });
}

/**
 * Tell the operator that a public lead form was submitted.
 *
 * Without this the only way to learn about an inbound request was to open the admin panel and
 * look; enquiries could sit unseen for days.
 */
export async function sendLeadNotification(lead: {
  name: string;
  email: string;
  company?: string | null;
  plan?: string | null;
  message?: string | null;
}): Promise<boolean> {
  const to = process.env.LEAD_NOTIFY_EMAIL || process.env.ADMIN_EMAIL || 'egegoker35@gmail.com';
  const rows: Array<[string, string]> = [
    ['Name', lead.name],
    ['Email', lead.email],
    ['Company', lead.company || '—'],
    ['Plan of interest', lead.plan || '—'],
    ['Message', lead.message || '—'],
  ];
  return sendEmail({
    to,
    subject: `New lead: ${lead.company || lead.name}${lead.plan ? ` (${lead.plan})` : ''}`,
    html: layout('New lead from the website', `
      <table style="border-collapse:collapse;width:100%;font-size:14px;">
        ${rows.map(([k, v]) => `<tr><td style="padding:6px 10px 6px 0;color:#6b7280;white-space:nowrap;vertical-align:top;">${k}</td><td style="padding:6px 0;color:#111827;">${String(v).replace(/</g, '&lt;')}</td></tr>`).join('')}
      </table>
      ${button(`${baseUrl()}/admin`, 'Open the admin panel')}`),
  });
}

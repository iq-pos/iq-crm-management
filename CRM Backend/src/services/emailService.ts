import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';

let cachedTransporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (cachedTransporter !== undefined) return cachedTransporter;

  if (!env.SMTP_HOST || !env.SMTP_PORT) {
    cachedTransporter = null;
    return null;
  }

  cachedTransporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
    ...(env.SMTP_USER && env.SMTP_PASS
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }
      : {}),
  });

  return cachedTransporter;
}

async function sendEmail(options: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<boolean> {
  const transporter = getTransporter();
  if (!transporter) {
    console.log(
      `[Email:Preview] SMTP not configured. To=${options.to} Subject="${options.subject}"`,
    );
    return false;
  }

  await transporter.sendMail({
    from: env.SMTP_FROM ?? '"IQ POS Sales CRM" <no-reply@iqposcrm.local>',
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
  });

  return true;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function sendWelcomeEmail(input: {
  to: string;
  fullName: string;
  roleName: string;
  loginUrl?: string;
}): Promise<boolean> {
  const loginUrl = input.loginUrl ?? `${env.CLIENT_URL}/login`;
  const safeName = escapeHtml(input.fullName);
  const safeRole = escapeHtml(input.roleName);

  return sendEmail({
    to: input.to,
    subject: 'Welcome to IQ POS Sales CRM',
    text: `Hello ${input.fullName},\n\nYour IQ POS Sales CRM account has been created with the role "${input.roleName}".\nSign in at: ${loginUrl}\n\nPlease change your password after your first sign-in.`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 520px;">
        <h2 style="color: #4f46e5;">Welcome to IQ POS Sales CRM</h2>
        <p>Hello <strong>${safeName}</strong>,</p>
        <p>Your CRM account has been created with the role <strong>${safeRole}</strong>.</p>
        <p>
          <a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:10px 18px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:8px;">
            Open IQ POS CRM
          </a>
        </p>
        <p style="font-size:12px;color:#64748b;">Please ask your Super Admin for your initial password if not already shared, and change it after signing in.</p>
      </div>
    `,
  });
}

export async function sendFollowUpReminderEmail(input: {
  to: string;
  fullName: string;
  targetName: string;
  channel: string;
  notes?: string | null;
}): Promise<boolean> {
  const safeName = escapeHtml(input.fullName);
  const safeTarget = escapeHtml(input.targetName);
  const safeChannel = escapeHtml(input.channel);
  const safeNotes = input.notes ? escapeHtml(input.notes) : '';

  return sendEmail({
    to: input.to,
    subject: `Follow-up Reminder: ${input.targetName}`,
    text: `Hello ${input.fullName},\n\nYour ${input.channel} follow-up for "${input.targetName}" is due now.\n${input.notes ? `Notes: ${input.notes}\n` : ''}\nOpen IQ POS CRM: ${env.CLIENT_URL}/follow-ups`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 520px;">
        <h3 style="color: #4f46e5;">Follow-up Reminder Due</h3>
        <p>Hello <strong>${safeName}</strong>,</p>
        <p>Your <strong>${safeChannel}</strong> follow-up for <strong>${safeTarget}</strong> is due now.</p>
        ${safeNotes ? `<p style="background:#f8fafc;padding:10px;border-radius:8px;font-size:13px;">${safeNotes}</p>` : ''}
        <p><a href="${escapeHtml(`${env.CLIENT_URL}/follow-ups`)}">View Follow-ups</a></p>
      </div>
    `,
  });
}

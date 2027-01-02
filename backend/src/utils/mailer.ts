import nodemailer, { type Transporter } from 'nodemailer';
import { findSetting } from '../repositories/settings.repository';
import type { StoredEmailSettings } from '../types/emailSettings.types';
import { open } from './secretBox';

// Sends emails (confirm address, new password) through any SMTP server.
// The settings come from the admin panel (Site → Email, saved in site_settings). Without them, from the server
// variables SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (and SITE_URL for the links).
// With neither (on your computer) nothing is sent: the email is written in the backend's log instead,
// so the link can be copied from there.

// A name and an address are kept apart (not "Name <address>"): a name with a comma or an @ would be misread.
export type From = string | { name: string; address: string };

interface Smtp {
  host: string;
  port: number;
  user: string;
  pass: string | null;
  from: From;
  siteUrl: string;
}

let panel: Smtp | null = null; // the panel's settings, kept in memory (read again after each save)
let transporter: Transporter | null = null;

// Reads the panel's settings from the database. Called when the server starts and after each save.
// A database without the site_settings table yet (sql/email-settings.sql not run) = no panel settings.
export async function loadEmailSettings(): Promise<void> {
  let row: Awaited<ReturnType<typeof findSetting<StoredEmailSettings>>> = null;
  try {
    row = await findSetting<StoredEmailSettings>('email');
  } catch (err) {
    if ((err as { code?: string }).code !== '42P01') throw err; // 42P01 = no such table
  }
  const s = row?.value;
  panel = s?.host
    ? {
        host: s.host,
        port: s.port,
        user: s.user,
        pass: s.pass ? open(s.pass) : null,
        from: fromAddress(s),
        siteUrl: s.site_url,
      }
    : null;
  transporter = null; // made again with the new settings
}

// The sender made from the panel's settings
export function fromAddress(s: { from_name: string; from_email: string; user: string }): From {
  if (!s.from_email) return s.user;
  return s.from_name ? { name: s.from_name, address: s.from_email } : s.from_email;
}

function fromServer(): Smtp | null {
  if (!process.env.SMTP_HOST) return null;
  return {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? null,
    from: process.env.MAIL_FROM || process.env.SMTP_USER || '',
    siteUrl: process.env.SITE_URL ?? '',
  };
}

// The settings in use: the panel's first, else the server's
function current(): Smtp | null {
  return panel ?? fromServer();
}

export function makeTransport(s: Smtp): Transporter {
  return nodemailer.createTransport({
    host: s.host,
    port: s.port,
    secure: s.port === 465, // 465 = TLS from the start; 587 / 25 = STARTTLS
    auth: s.user ? { user: s.user, pass: s.pass ?? '' } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
  });
}

export function mailConfigured(): boolean {
  return current() !== null;
}

// Where the settings in use come from, for the panel
export function mailSource(): 'panel' | 'server' | 'none' {
  return panel ? 'panel' : fromServer() ? 'server' : 'none';
}

export async function sendMail(to: string, subject: string, text: string, html: string): Promise<void> {
  const s = current();
  if (!s) {
    if (process.env.NODE_ENV === 'production') {
      console.error(`Email to ${to} not sent: no email settings (admin panel → Email, or SMTP_HOST)`);
    } else {
      console.log(`\n--- Email (not sent: no email settings) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n--------------------------------------\n`);
    }
    return;
  }
  transporter ??= makeTransport(s);
  try {
    await transporter.sendMail({ from: s.from, to, subject, text, html });
  } catch (err) {
    // Logged, not thrown: a sign-up must not fail because the mail server is down. "Send it again" can retry.
    console.error(`Email to ${to} not sent:`, (err as Error).message);
  }
}

// The site's address for links in emails, e.g. https://w3map.net
// (the panel's, else SITE_URL, else the first CORS origin)
export function siteUrl(): string {
  const url = panel?.siteUrl || process.env.SITE_URL || process.env.CORS_ORIGIN?.split(',')[0]?.trim() || 'http://localhost:5173';
  return url.replace(/\/+$/, '');
}

import { deleteSetting, findSetting, saveSetting } from '../repositories/settings.repository';
import type { EmailSettingsInput, EmailSettingsView, StoredEmailSettings } from '../types/emailSettings.types';
import { AppError } from '../utils/AppError';
import { fromAddress, loadEmailSettings, mailSource, makeTransport, siteUrl } from '../utils/mailer';
import { open, seal } from '../utils/secretBox';

// The settings for the panel: never the password itself
export async function getEmailSettings(): Promise<EmailSettingsView> {
  const row = await findSetting<StoredEmailSettings>('email');
  const s = row?.value;
  return {
    source: mailSource(),
    host: s?.host ?? '',
    port: s?.port ?? 465,
    user: s?.user ?? '',
    has_password: Boolean(s?.pass),
    password_unreadable: Boolean(s?.pass) && open(s!.pass!) === null,
    from_name: s?.from_name ?? 'W3Map',
    from_email: s?.from_email ?? '',
    site_url: s?.site_url || siteUrl(),
    updated_at: row?.updated_at ?? null,
    updated_by: row?.updated_by ?? null,
  };
}

export async function saveEmailSettings(input: EmailSettingsInput, adminId: number): Promise<EmailSettingsView> {
  const old = (await findSetting<StoredEmailSettings>('email'))?.value;
  // No new password typed = keep the saved one (it is never sent to the browser)
  const pass = input.pass === null ? null : input.pass ? seal(input.pass) : (old?.pass ?? null);
  const value: StoredEmailSettings = {
    host: input.host,
    port: input.port,
    user: input.user,
    pass,
    from_name: input.from_name,
    from_email: input.from_email,
    site_url: input.site_url,
  };
  await saveSetting('email', value, adminId);
  await loadEmailSettings(); // the next email uses them
  return getEmailSettings();
}

// Back to the server variables (SMTP_…), or to no email
export async function removeEmailSettings(): Promise<EmailSettingsView> {
  await deleteSetting('email');
  await loadEmailSettings();
  return getEmailSettings();
}

// Sends a test email with the settings typed in the form (saved or not), and says what went wrong if it fails.
// pass not typed = the saved one.
export async function sendTestEmail(input: EmailSettingsInput, to: string): Promise<void> {
  let pass = input.pass ?? null;
  if (!pass && input.pass !== null) {
    const saved = (await findSetting<StoredEmailSettings>('email'))?.value?.pass;
    pass = saved ? open(saved) : null;
  }
  const from = fromAddress(input);
  const transport = makeTransport({ host: input.host, port: input.port, user: input.user, pass, from, siteUrl: input.site_url });
  try {
    await transport.verify(); // connects and logs in: the clearest errors come from here
    await transport.sendMail({
      from,
      to,
      subject: 'Test email from W3Map',
      text: `This is a test. The site's emails (confirm address, new password) will be sent like this one.\n\nLinks in them start with ${input.site_url}`,
      html: `<p>This is a test. The site's emails (confirm address, new password) will be sent like this one.</p><p style="color:#666">Links in them start with ${input.site_url}</p>`,
    });
  } catch (err) {
    throw AppError.badRequest(explain(err as Error & { code?: string; responseCode?: number }));
  } finally {
    transport.close();
  }
}

// The mail server's error in plain words, with its own message at the end
function explain(err: Error & { code?: string; responseCode?: number }): string {
  const own = err.message.replace(/\s+/g, ' ').slice(0, 200);
  if (err.code === 'EAUTH' || err.responseCode === 535) return `The mail server refused the username or password. (${own})`;
  if (err.code === 'ENOTFOUND' || err.code === 'EDNS') return `No mail server at this address: check the SMTP server. (${own})`;
  if (/ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH/.test(own) || err.code === 'ETIMEDOUT' || err.code === 'ECONNREFUSED')
    return `Could not reach the mail server on this port. Try 465 or 587, or check that the server allows connections from here. (${own})`;
  if (/wrong version number|ssl3|tls|certificate|Greeting never received|Connection closed unexpectedly/i.test(own))
    return `The port and the encryption do not match: use 465 (SSL) or 587 (STARTTLS). (${own})`;
  if (err.responseCode === 550 || err.responseCode === 553 || err.code === 'EENVELOPE')
    return `The mail server refused the sender or the address: the "From" email must usually be the same as the username. (${own})`;
  return own;
}

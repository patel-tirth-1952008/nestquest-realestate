/**
 * Outgoing email with three transports, picked automatically:
 *   1. SMTP via Nodemailer (SMTP_HOST set) - e.g. Brevo SMTP relay smtp-relay.brevo.com:587.
 *   2. Brevo HTTP API (BREVO_API_KEY set) - used directly when SMTP is not configured, and as a
 *      fallback when SMTP fails. Render's free plan blocks outbound SMTP ports, so this is what
 *      actually delivers mail there.
 *   3. Dev outbox (neither set, non-production) - logs the email and keeps it in memory so you can
 *      open reset links locally and tests can assert on them.
 * Sending never throws to the caller: a mail outage must not break registration or booking.
 */
import nodemailer from 'nodemailer';
import config from '../config.js';
import { fetchWithRetry } from './retry.js';

export const devOutbox = [];
let transporter;

// Daily send budget (per UTC day, per process). Protects the provider quota from abuse so that
// password-reset emails keep working even if someone spams booking requests.
const budget = { day: '', count: 0 };
function withinBudget(critical) {
  const today = new Date().toISOString().slice(0, 10);
  if (budget.day !== today) Object.assign(budget, { day: today, count: 0 });
  const cap = config.mail.dailyLimit + (critical ? 40 : 0);
  if (budget.count >= cap) return false;
  budget.count += 1;
  return true;
}
export const resetMailBudget = () => Object.assign(budget, { day: '', count: 0 });

function smtp() {
  if (!config.mail.smtp.host) return null;
  transporter ||= nodemailer.createTransport({
    host: config.mail.smtp.host,
    port: config.mail.smtp.port,
    secure: config.mail.smtp.secure,
    auth: config.mail.smtp.user ? { user: config.mail.smtp.user, pass: config.mail.smtp.pass } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return transporter;
}

function parseFrom(from) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1] || undefined, email: m[2] } : { email: from.trim() };
}

async function sendBrevo({ to, subject, html, text }) {
  const res = await fetchWithRetry(
    'https://api.brevo.com/v3/smtp/email',
    {
      method: 'POST',
      headers: { 'api-key': config.mail.brevoApiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: parseFrom(config.mail.from), to: [{ email: to }], subject, htmlContent: html, textContent: text }),
    },
    { retries: 2, timeoutMs: 15_000 },
  );
  if (!res.ok) throw new Error(`Brevo API ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
}

export async function sendMail(msg, { critical = false } = {}) {
  if (!withinBudget(critical)) {
    console.warn(`[mail] daily limit reached; not sent: "${msg.subject}"`);
    return { ok: false, via: 'over-budget' };
  }
  try {
    const t = smtp();
    if (t) {
      try {
        await t.sendMail({ from: config.mail.from, ...msg });
        return { ok: true, via: 'smtp' };
      } catch (err) {
        if (!config.mail.brevoApiKey) throw err;
        console.warn('[mail] SMTP failed, falling back to Brevo HTTP API:', err.message);
      }
    }
    if (config.mail.brevoApiKey) {
      await sendBrevo(msg);
      return { ok: true, via: 'brevo-api' };
    }
    if (config.isProd) {
      console.error('[mail] No email transport configured; dropped:', msg.subject);
      return { ok: false, via: 'none' };
    }
    devOutbox.push({ ...msg, at: new Date() });
    if (devOutbox.length > 50) devOutbox.shift();
    if (!config.isTest) console.log(`\n[mail:dev] To: ${msg.to}\n[mail:dev] Subject: ${msg.subject}\n${msg.text}\n`);
    return { ok: true, via: 'dev-outbox' };
  } catch (err) {
    console.error('[mail] send failed:', err.message);
    return { ok: false, error: err.message };
  }
}

/** Fire-and-forget: respond to the user immediately, deliver in the background. */
export function queueMail(msg, opts) {
  sendMail(msg, opts).catch(() => {});
}

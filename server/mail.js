// Sends mail through a company mailbox (SMTP) or Resend. "Sent" means the mail service accepted it, not that it was read.
import nodemailer from 'nodemailer';
const smtpWhy = (e) => (e.code === 'EAUTH' ? 'The mailbox sign-in was refused. Check SMTP_USER and SMTP_PASS.'
  : e.responseCode >= 500 ? 'The mail server refused this email. Check the address.'
  : e.responseCode >= 400 ? 'The mail server is busy or the daily limit is reached. Try again later.'
  : 'The mail server did not answer. Check SMTP_HOST and SMTP_PORT, then try again.');
const apiWhy = (s) => (s === 401 ? 'The email key was refused. Check RESEND_API_KEY.' : s === 403 ? 'The sender domain is not verified in Resend.' : s === 429 ? 'The email limit is reached. Try again later.' : 'The email service refused this email. Check the address.');

export function createMailer(env = process.env) {
  const user = (env.SMTP_USER || '').trim(), host = (env.SMTP_HOST || 'smtp.gmail.com').trim(), port = Number(env.SMTP_PORT) || 465, key = env.RESEND_API_KEY;
  const pass = host === 'smtp.gmail.com' ? (env.SMTP_PASS || '').replace(/\s/g, '') : env.SMTP_PASS || ''; // Google shows app passwords with spaces
  const raw = (env.MAIL_FROM || '').trim() || user, from = (raw.match(/<([^<>]+)>/)?.[1] || raw).trim(); // the address only; the name comes from Course settings
  const kind = user && pass ? 'smtp' : key && from ? 'resend' : null;
  // Takes a list and gives one { ok, error } per message, in order. Never throws.
  async function smtp(list, name) {
    const t = nodemailer.createTransport({ host, port, secure: port === 465, requireTLS: port !== 465, auth: { user, pass }, pool: true, maxConnections: 3, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000, disableFileAccess: true, disableUrlAccess: true });
    try { return await Promise.all(list.map((m) => t.sendMail({ from: { name, address: from }, ...m }).then(() => ({ ok: true }), (e) => { console.error('mail failed', e.code || '', e.responseCode || ''); return { ok: false, error: smtpWhy(e) }; }))); } finally { t.close(); }
  }
  async function resend(list, name) {
    const out = [];
    for (const { replyTo, ...m } of list) { // one by one: Resend limits requests per second
      try {
        const r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: `"${name}" <${from}>`, ...m, reply_to: replyTo }) });
        if (!r.ok) console.error('mail failed', r.status);
        out.push(r.ok ? { ok: true } : { ok: false, error: apiWhy(r.status) });
      } catch { out.push({ ok: false, error: 'The email service did not answer. Try again.' }); }
    }
    return out;
  }
  return { ready: !!kind, from, send: async (list, name = 'Quality Quest') => (!kind ? list.map(() => ({ ok: false, error: 'Email is not set up.' })) : kind === 'smtp' ? smtp(list, name) : resend(list, name)) };
}

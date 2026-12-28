// The words of each email, as plain text and as simple HTML that works in Gmail and Outlook.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function build({ to, replyTo, subject, hello, lines, button, link, end }) {
  const text = [hello, ...lines, `${button}:\n${link}`, ...end].join('\n\n');
  const p = (s) => `<p style="margin:0 0 16px">${esc(s)}</p>`;
  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px 12px;background:#eef4f2;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#16302e"><table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px"><tr><td style="padding:20px 28px;background:#123c3a;color:#ffffff;font-size:20px;font-weight:bold;border-radius:12px 12px 0 0">Quality Quest</td></tr><tr><td style="padding:28px">${p(hello)}${lines.map(p).join('')}<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="background:#1f7a6d;border-radius:8px"><a href="${esc(link)}" style="display:inline-block;padding:14px 26px;color:#ffffff;font-weight:bold;text-decoration:none">${esc(button)}</a></td></tr></table><p style="margin:0 0 16px;font-size:14px;color:#4b615f">If the button does not work, copy this link into your browser:<br><a href="${esc(link)}" style="color:#1f7a6d;word-break:break-all">${esc(link)}</a></p>${end.map((s) => `<p style="margin:0 0 8px;font-size:14px;color:#4b615f">${esc(s)}</p>`).join('')}</td></tr></table></body></html>`;
  return { to, replyTo, subject, text, html };
}
const long = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const hi = (n) => (n ? `Hello ${n},` : 'Hello,');
export const inviteMail = ({ to, name, link, by, org, due }) => build({ to, replyTo: by.email, subject: 'Your invitation to Quality Quest', hello: hi(name), button: 'Join Quality Quest', link,
  lines: [`${by.name} invites you to Quality Quest, the ${org} course on quality and ISO 9001:2026. You learn with short videos and games, and you do not need any experience.`, `Open your link, choose a password and start Level 1.${due ? ` Please finish by ${long(due)}.` : ''}`],
  end: ['This link is only for you. It works once, for 14 days, so please do not forward it.', `Questions? Reply to this email to reach ${by.name}.`] });
export const resetMail = ({ to, name, link, by }) => build({ to, replyTo: by.email, subject: 'Set a new Quality Quest password', hello: hi(name), button: 'Set a new password', link,
  lines: [`${by.name} made this link so you can set a new password.`], end: ['The link works once, for 1 day. Your old password works until you use it.', 'If you did not ask for this, reply to this email and tell us.'] });
export const testMail = ({ to, name, link }) => build({ to, subject: 'Quality Quest test email', hello: hi(name), button: 'Open Quality Quest', link, lines: ['Email is working. Quality Quest can now send invitations for you.'], end: ['You got this because you pressed "Send me a test email" in Admin.'] });

// The course answers, final-test bank and internal assessment results are private, but this repository can be public.
// They live in content/private/ (never committed) and, encrypted with AES-256-GCM, in content/private.enc (committed).
// CONTENT_KEY (32 bytes, base64) opens private.enc. It belongs in the host's settings, never in the repository.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
const key = (k) => { const b = Buffer.from(k || '', 'base64'); if (b.length !== 32) throw new Error('CONTENT_KEY is missing or wrong. Add it in the project settings (see docs/DEPLOYMENT.md).'); return b; };
export function seal(obj, k) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(k), iv), d = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); }
export function open(text, k) {
  const b = Buffer.from(text.trim(), 'base64'), c = createDecipheriv('aes-256-gcm', key(k), b.subarray(0, 12)); c.setAuthTag(b.subarray(12, 28));
  try { return JSON.parse(Buffer.concat([c.update(b.subarray(28)), c.final()]).toString('utf8')); } catch { throw new Error('CONTENT_KEY does not match content/private.enc.'); }
}

export class ApiError extends Error { constructor(status, m) { super(m); this.status = status; } }
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const em = (e, cls = '') => `<span class="em ${cls}" aria-hidden="true">${e}</span>`; // decorative emoji stay silent for screen readers
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const stars = (n) => `<span role="img" aria-label="${n} of 3 stars">${'★★★'.slice(0, n)}${'☆☆☆'.slice(0, 3 - n)}</span>`;
export const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const fmtDate = (d) => (d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const fmtTime = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export function toast(msg, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
  const box = $('#toasts'); box.append(t); while (box.children.length > 4) box.firstChild.remove(); setTimeout(() => t.remove(), kind === 'bad' ? 6000 : 3400);
}
// Runs an action from a button: blocks double clicks and shows errors in plain words.
export async function busy(btn, fn) {
  if (btn?.disabled) return; if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { if (e.status === 401 && !e.message.includes('password')) { location.hash = 'login'; } toast(e.message, 'bad'); if (!e.status && e.name !== 'ApiError' && !(e instanceof ApiError)) console.error(e); } finally { if (btn) btn.disabled = false; }
}
export function dialog(html, { onOpen } = {}) {
  return new Promise((done) => {
    const d = document.createElement('dialog'); d.className = 'dlg'; d.innerHTML = html; document.body.append(d);
    d.addEventListener('close', () => { d.remove(); done(d.returnValue || null); });
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-close]'); if (b) d.close(b.dataset.close); });
    d.showModal(); onOpen?.(d);
  });
}
export const confirmBox = async (title, text, yes, danger) => (await dialog(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="navbtns"><button class="btn sec" data-close="">Cancel</button><button class="btn ${danger ? 'danger' : ''}" data-close="yes">${esc(yes)}</button></div>`)) === 'yes';
export async function copy(text, btn) { try { await navigator.clipboard.writeText(text); if (btn) { const o = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => (btn.textContent = o), 1500); } else toast('Copied'); } catch { dialog(`<h3>Copy this text</h3><textarea class="copybox" readonly rows="6">${esc(text)}</textarea><div class="navbtns"><button class="btn" data-close="">Done</button></div>`, { onOpen: (d) => $('textarea', d).select() }); } }

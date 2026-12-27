// GitHub Pages edition: the whole course runs in the learner's browser. No sign-in, no server, no shared records.
import { start } from './js/main.js';
import { ApiError, esc, $, dialog, confirmBox } from './js/util.js';
import { quinn } from './js/quinn.js';
import { createApp } from './server/core.js';
import { memoryStore } from './server/store-memory.js';
const KEY = 'quality-quest-pages-1';
const [course, game, bank, tracks] = await Promise.all(['course', 'game', 'question-bank', 'tracks'].map((f) => fetch(`./content/${f}.json`).then((r) => r.json())));
const read = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); return d?.users?.length ? d : null; } catch { return null; } };
let saved = read();
const store = memoryStore(saved || {});
const save = () => { const d = store.dump(); delete d.sessions; delete d.events; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage is off: the visit still works */ } };
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const randomToken = (n) => hex(crypto.getRandomValues(new Uint8Array(n))), sha256 = async (s) => 'k' + s;
const app = createApp({ store, content: { course, game, bank, tracks }, randomToken, sha256, hashPassword: async () => '', verifyPassword: async () => false, onError: console.error });
const token = randomToken(16), now = () => new Date().toISOString();
async function api(method, route, body) {
  const r = await app({ method, route, body: JSON.parse(JSON.stringify(body || {})), token });
  if (r.status !== 200) throw new ApiError(r.status, r.data.error);
  if (method !== 'GET') save();
  return JSON.parse(JSON.stringify(r.data));
}
const choices = (sel) => tracks.tracks.map((t) => `<label class="opt pickable"><input type="radio" name="track" value="${t.id}" ${t.id === sel ? 'checked' : ''} required><span><strong>${t.e} ${esc(t.name)}</strong><br><small>${esc(t.years)}. ${esc(t.who)}</small></span></label>`).join('');
async function welcome() {
  document.body.classList.add('plain');
  $('#top').innerHTML = '<a class="logo" href="#home"><img src="icon.svg" alt="" width="36" height="36">Quality Quest</a>';
  $('#main').innerHTML = `<div class="auth"><div class="auth-art">${quinn('wave')}<h1>Quality Quest</h1><p>Learn quality by playing. Three worlds, nine levels and one Boss.</p></div><div class="auth-form"><h2>Who is playing?</h2><form id="wf"><label>Your name (it goes on your certificate)<input name="name" maxlength="100" autocomplete="name" required></label><fieldset class="plainfs"><legend>Your work experience</legend>${choices('newbie')}</fieldset><button class="btn amber full">Start my quest</button></form><p class="mini">Your name and progress stay in this browser. Nothing is sent anywhere. Use the same phone or computer each time.</p></div></div>`;
  return new Promise((done) => { $('#wf').onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); if (!f.name.trim()) return;
    await store.insert('users', { id: 'me', email: '', name: f.name.trim(), role: 'learner', track: f.track, team: '', hired_on: null, due_on: null, status: 'active', pass_hash: '', created_at: now(), last_seen_at: now() }); save(); done();
  }; });
}
let ui;
const local = { account: (X) => dialog(`<h2>${esc(X.user.name)}</h2><form id="lf2"><label>Name<input name="name" maxlength="100" value="${esc(X.user.name)}" required></label><fieldset class="plainfs"><legend>Work experience</legend>${choices(X.user.track)}</fieldset><button class="btn">Save</button></form><div class="navbtns"><button class="btn sec" id="wipe">Start over</button><button class="btn" data-close="">Close</button></div>`, { onOpen: (d) => {
  $('#lf2', d).onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await store.update('users', { id: 'me' }, { name: f.name.trim() || X.user.name, track: f.track }); save(); d.close(); ui.reload(); };
  $('#wipe', d).onclick = async () => { if (await confirmBox('Start over?', 'This deletes your name, stars and certificate from this browser. You cannot undo it.', 'Delete and start over', true)) { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } location.hash = ''; location.reload(); } };
} }) };
if (!saved) await welcome();
await store.insert('sessions', { id: await sha256(token), user_id: 'me', created_at: now(), expires_at: new Date(Date.now() + 864e7).toISOString() });
document.body.classList.remove('plain');
ui = await start({ api, demo: false, local, icon: 'icon.svg' });

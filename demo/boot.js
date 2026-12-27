// Browser demo: the real server rules (core.js) on an in-memory store with sample people. Nothing is saved.
import { start } from './js/main.js';
import { ApiError, $ } from './js/util.js';
import { createApp } from './server/core.js';
import { memoryStore } from './server/store-memory.js';
import { MODULE_IDS, gameTotal, moduleDone } from './js/rules.js';
const j = (f) => fetch(`./content/${f}.json`).then((r) => r.json());
const [course, game, bank, tracks] = await Promise.all(['course', 'game', 'question-bank', 'tracks'].map(j));
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const randomToken = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString(), day = (d) => ago(-d).slice(0, 10);
// name, role, track, team, hired days ago, due in days, levels done, boss score, passed days ago
const S = [
  ['Maria Santos', 'learner', 'newbie', 'Payroll', 6, 24, 1], ['Carlo Reyes', 'learner', 'shifter', 'Payroll', 40, 12, 4], ['Nina Cruz', 'learner', 'novice', 'Payroll', 400, -3, 5],
  ['Ben Torres', 'learner', 'experienced', 'IT Support', 1200, 9, 6], ['Tess Lim', 'learner', 'tenured', 'IT Support', 2600, 5, 9, 9, 34], ['Leo Garcia', 'lead', 'leader', 'Payroll', 1900, 8, 9, 10, 12],
  ['Rina Flores', 'trainer', 'leader', 'Training', 1500, 10, 9, 9, 20], ['Alma Diaz', 'auditor', 'tenured', 'Quality', 2400, 10, 9, 10, 25], ['Sam Rivera', 'admin', 'leader', 'Quality', 2200, 10, 2],
  ['Joy Mendoza', 'learner', 'newbie', 'IT Support', 220, 3, 3], ['Paolo Ramos', 'learner', 'novice', 'HR', 500, 14, 9, 8, 41], ['Ivy Tan', 'learner', 'experienced', 'HR', 1000, -6, 0], ['Mark Bautista', 'learner', 'newbie', 'HR', 3, 27, 0], ['Liza Ong', 'learner', 'shifter', 'IT Support', 90, 18, 9, 7]];
const seed = { users: [], progress: [], attempts: [], events: [], invites: [], sessions: [], signoffs: [], surveys: [], settings: [] };
S.forEach(([name, role, track, team, hired, due, n, score, passed], i) => {
  const id = 'p' + i, email = name.toLowerCase().replace(' ', '.') + '@example.com';
  seed.users.push({ id, email, name, role, track, team, hired_on: day(-hired), due_on: day(due), status: 'active', pass_hash: 'demo', created_at: ago(Math.min(hired, 60)), last_seen_at: n ? ago(i % 5) : null });
  MODULE_IDS.slice(0, n).forEach((m, k) => { const g = gameTotal(game.modules[m].game), a = course.modules[k].check.a, ok = (i + k) % 4 !== 0; seed.progress.push({ user_id: id, module_id: m, data: { watch: 1, read: 1, eli7: 1, play: ok ? 3 : 2, score: ok ? g : Math.ceil(g * 0.7), playedAt: ago(20), check: ok ? a : (a + 1) % 4, checkOk: ok, answer: a }, updated_at: ago(10) }); });
  if (n) seed.progress.push({ user_id: id, module_id: '_me', data: { focus: [['m2', 'm5'], ['m4', 'm5'], ['m5'], ['m2', 'm4', 'm6']][i % 4] }, updated_at: ago(20) });
  if (score) { const qs = bank.slots.map((s) => { const it = bank.items.filter((b) => b.slot === s); return it[i % it.length]; }), wrong = [3, 4, 2].slice(0, 10 - score), pass = score >= 8;
    seed.attempts.push({ id: randomToken(12), user_id: id, kind: 'boss', module_id: 'boss', questions: qs.map((q) => ({ id: q.id, order: [0, 1, 2, 3] })), answers: qs.map((q, k) => (wrong.includes(k) ? (q.a + 1) % 4 : q.a)), score, total: 10, passed: pass, weak: pass ? [] : [...new Set(wrong.map((k) => qs[k].module))].sort(), started_at: ago((passed || 1) + 0.01), submitted_at: ago(passed || 1) });
    seed.events.push({ id: randomToken(6), at: ago(passed || 1), actor: email, action: pass ? 'boss.passed' : 'boss.not_passed', target: 'boss', detail: { score, total: 10 } });
    if (pass) seed.surveys.push({ user_id: id, at: ago(passed), answers: [5, 4 + (i % 2), 4], note: i === 4 ? 'The lemonade game made PDCA easy to remember.' : '' }); } });
seed.signoffs.push({ id: 's1', user_id: 'p10', by_id: 'p6', by_name: 'Rina Flores', at: ago(8), items: [true, true, true, false], note: 'Will show the current form again.' });
const store = memoryStore(seed);
const base = location.href.split('#')[0].replace(/\/(index\.html)?$/, '');
const app = createApp({ store, content: { course, game, bank, tracks }, randomToken, sha256, hashPassword: async (p) => sha256('demo' + p), verifyPassword: async (p, h) => h === (await sha256('demo' + p)), env: { APP_URL: base }, onError: console.error });
let token = null;
async function api(method, route, body) {
  const r = await app({ method, route, body: JSON.parse(JSON.stringify(body || {})), token });
  if (r.session !== undefined) token = r.session;
  if (r.status !== 200) throw new ApiError(r.status, r.data.error);
  return JSON.parse(JSON.stringify(r.data));
}
async function become(id) { token = randomToken(16); await store.insert('sessions', { id: await sha256(token), user_id: id, created_at: ago(0), expires_at: ago(-1) }); }
const NAMES = { learner: 'Learner', lead: 'Team Lead', trainer: 'Training Admin', auditor: 'Auditor', admin: 'System Admin' };
const bar = document.createElement('div'); bar.className = 'demo';
bar.innerHTML = `<strong>Demo with sample people</strong><label>View as <select id="who">${[0, 1, 2, 3, 4, 13, 5, 6, 7, 8].map((i) => `<option value="p${i}">${S[i][0]}: ${S[i][1] === 'learner' ? tracks.tracks.find((t) => t.id === S[i][2]).name : NAMES[S[i][1]]}</option>`).join('')}</select></label><button id="ff">Finish the next level for me</button><span>Changes reset when you reload.</span>`;
document.body.prepend(bar);
await become('p0');
const ui = await start({ api, demo: true, icon: 'icon.svg' });
$('#who').onchange = async (e) => { await become(e.target.value); await ui.reload(); };
$('#ff').onclick = async () => {
  const me = (await api('GET', 'me')), id = MODULE_IDS.find((m) => !moduleDone(me.state.progress[m])); if (!id) { location.hash = 'boss'; return; }
  const a = course.modules.find((m) => m.id === id).check.a, g = gameTotal(game.modules[id].game);
  await store.merge(me.user.id, id, { watch: 1, read: 1, eli7: 1, play: 3, score: g, playedAt: ago(0), check: a, checkOk: true, answer: a }, ago(0)); await ui.reload();
};

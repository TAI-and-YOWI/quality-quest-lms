// Runs the whole API against real PostgreSQL (embedded PGlite). `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../scripts/migrate.js';
import { createMailer } from '../server/mail.js';
import { nodeApp, httpHandler, loadContent } from '../server/node.js';
import { videoSeconds, gameTotal, suggestTrack, MODULE_IDS } from '../public/js/rules.js';

const db = new PGlite(), q = (t, p) => (p ? db.query(t, p) : db.exec(t).then((r) => r.at(-1) || { rows: [] }));
console.log = () => {};
await migrate(q); await migrate(q); // a second run must change nothing
const C = loadContent();
let clock = Date.parse('2027-01-04T02:00:00Z');
const errors = [];
const app = nodeApp(q, { now: () => new Date(clock), env: { ADMIN_EMAILS: 'boss@x.co', ADMIN_PASSWORD: 'first-admin-pass', APP_URL: 'https://lms.test' }, onError: (e) => errors.push(e) });
const call = async (token, method, route, body, query) => app({ method, route, body, query, token });
const post = (t, r, b) => call(t, 'POST', r, b), get = (t, r, qu) => call(t, 'GET', r, {}, qu);
const good = async (p) => { const r = await p; assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
const bad = async (p, s) => { const r = await p; assert.equal(r.status, s, JSON.stringify(r.data)); return r.data.error; };
const login = async (email, password) => { const r = await post(null, 'login', { email, password }); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.session; };
const PW = 'a-good-password';
async function join(admin, p) { const r = (await good(post(admin, 'invites', { people: [p] }))).results[0]; assert.ok(r.link, r.error); const token = r.link.split('#join-')[1]; const j = await post(null, 'join', { token, name: p.name || 'Someone', password: PW }); assert.equal(j.status, 200, JSON.stringify(j.data)); return { t: j.session, id: j.data.user.id, token }; }
async function finishLevel(t, id) {
  const m = C.course.modules.find((x) => x.id === id);
  await good(post(t, 'watch-start', { module: id })); clock += videoSeconds(C.game.modules[id].video) * 1000;
  await good(post(t, 'watch', { module: id, coverage: 1 })); await good(post(t, 'lesson', { module: id, lesson: 'read' })); await good(post(t, 'lesson', { module: id, lesson: 'eli7' }));
  await good(post(t, 'play', { module: id, score: gameTotal(C.game.modules[id].game) })); return good(post(t, 'check', { module: id, choice: m.check.a }));
}
const answer = (paper, right = 10) => paper.questions.map((x, i) => { const it = C.bank.items.find((b) => b.q === x.q), k = x.options.indexOf(it.options[it.a]); return i < right ? k : (k + 1) % x.options.length; });

let admin, newbie, vet, lead, auditor, trainer;
test('first admin signs in from settings; wrong passwords fail', async () => {
  await bad(post(null, 'login', { email: 'boss@x.co', password: 'nope' }), 401);
  await bad(post(null, 'login', { email: 'other@x.co', password: 'first-admin-pass' }), 401);
  admin = await login('boss@x.co', 'first-admin-pass');
});
test('invitations create accounts with the right role and track, once', async () => {
  newbie = await join(admin, { email: 'New@x.co', name: 'Nia New', role: 'learner', track: 'newbie', team: 'Payroll' });
  vet = await join(admin, { email: 'vet@x.co', name: 'Vic Vet', track: 'tenured', team: 'HR' });
  lead = await join(admin, { email: 'lead@x.co', name: 'Lee Lead', role: 'lead', track: 'leader', team: 'Payroll' });
  auditor = await join(admin, { email: 'aud@x.co', name: 'Ava Audit', role: 'auditor', track: 'experienced' });
  trainer = await join(admin, { email: 'tra@x.co', name: 'Tom Train', role: 'trainer', track: 'leader' });
  await bad(post(null, 'join', { token: newbie.token, name: 'Again', password: PW }), 410);
  const me = await good(get(newbie.t, 'me')); assert.equal(me.user.email, 'new@x.co'); assert.equal(me.user.due_on, '2027-02-03'); assert.equal(me.track.order, 'linear');
});
test('only the newest link works, links expire and can be cancelled', async () => {
  const one = (await good(post(admin, 'invites', { people: [{ email: 'z@x.co' }] }))).results[0].link.split('#join-')[1];
  const two = (await good(post(admin, 'invites', { people: [{ email: 'z@x.co' }] }))).results[0].link.split('#join-')[1];
  await bad(post(null, 'join-info', { token: one }), 410); await good(post(null, 'join-info', { token: two }));
  const inv = (await good(get(admin, 'invites'))).invites.find((i) => i.email === 'z@x.co' && i.state === 'waiting');
  await good(post(admin, 'invite-cancel', { id: inv.id })); await bad(post(null, 'join-info', { token: two }), 410);
  const three = (await good(post(admin, 'invites', { people: [{ email: 'z@x.co' }] }))).results[0].link.split('#join-')[1];
  clock += 15 * 864e5; await bad(post(null, 'join-info', { token: three }), 410); clock -= 15 * 864e5;
});
test('bad invitation rows are explained, good ones still go out', async () => {
  const r = (await good(post(admin, 'invites', { people: [{ email: 'nope' }, { email: 'ok1@x.co' }, { email: 'ok1@x.co' }, { email: 'new@x.co' }, { email: 'l2@x.co', role: 'lead' }, { email: 'd@x.co', due_on: '31/01/27' }] }))).results;
  assert.deepEqual(r.map((x) => !!x.error), [true, false, true, true, true, true]);
});
test('role-based access: each role gets only its own doors', async () => {
  const doors = { people: ['lead', 'trainer', 'auditor', 'admin'], invites: ['trainer', 'admin'], settings: ['trainer', 'auditor', 'admin'], insights: ['trainer', 'auditor', 'admin'], audit: ['auditor', 'admin'] };
  const T = { learner: newbie.t, lead: lead.t, trainer: trainer.t, auditor: auditor.t, admin };
  for (const [d, who] of Object.entries(doors)) for (const [r, t] of Object.entries(T)) assert.equal((await get(t, d)).status, who.includes(r) ? 200 : 403, `${r} -> ${d}`);
  await bad(get(null, 'me'), 401);
  for (const r of ['invites', 'user', 'settings', 'user-refresh', 'user-reset-link', 'signoff']) for (const t of [newbie.t, auditor.t]) await bad(post(t, r, { people: [{ email: 'h@x.co' }], id: vet.id }), 403);
  const team = (await good(get(lead.t, 'people'))).people; assert.deepEqual(team.map((p) => p.email), ['new@x.co']);
  assert.match((await good(post(trainer.t, 'invites', { people: [{ email: 'e@x.co', role: 'admin' }] }))).results[0].error, /System Admin/);
  await bad(post(trainer.t, 'user', { id: newbie.id, patch: { role: 'admin' } }), 403); await bad(post(trainer.t, 'user', { id: auditor.id, patch: { name: 'x' } }), 403);
});
test('answer keys and personal needs data never reach a learner (NC-03)', async () => {
  const me = await good(get(newbie.t, 'me')), s = JSON.stringify(me);
  assert.ok(me.course.modules.every((m) => m.check.a === undefined)); assert.ok(me.course.warmup.every((w) => w.a === undefined));
  assert.ok(!C.bank.items.some((b) => s.includes(b.q))); assert.ok(!s.includes('Coaching path')); assert.equal(me.game.persona, undefined);
});
test('experience track decides what opens', async () => {
  await bad(post(newbie.t, 'lesson', { module: 'm2', lesson: 'read' }), 403); await good(post(vet.t, 'lesson', { module: 'm5', lesson: 'read' }));
  await bad(post(newbie.t, 'fast-start', { module: 'm1' }), 403); await bad(post(newbie.t, 'play', { module: 'x1', score: 8 }), 403);
  const r = await good(post(vet.t, 'play', { module: 'x1', score: 8 })); assert.equal(r.state.progress.x1.play, 3);
});
test('a video cannot be skipped (NC-01)', async () => {
  await bad(post(newbie.t, 'watch', { module: 'm1', coverage: 1 }), 409); await good(post(newbie.t, 'watch-start', { module: 'm1' }));
  clock += 3000; await bad(post(newbie.t, 'watch', { module: 'm1', coverage: 1 }), 409); clock += 120000; await bad(post(newbie.t, 'watch', { module: 'm1', coverage: 0.5 }), 409);
  await good(post(newbie.t, 'watch', { module: 'm1', coverage: 0.95 }));
});
test('first quick-check answer is final; scores are checked', async () => {
  await bad(post(newbie.t, 'play', { module: 'm1', score: 99 }), 400); await good(post(newbie.t, 'play', { module: 'm1', score: 5 })); await good(post(newbie.t, 'play', { module: 'm1', score: 1 }));
  const a = await good(post(newbie.t, 'check', { module: 'm1', choice: 0 })); assert.equal(a.state.progress.m1.checkOk, false); assert.equal(a.state.progress.m1.play, 3);
  const b = await good(post(newbie.t, 'check', { module: 'm1', choice: 1 })); assert.equal(b.state.progress.m1.check, 0);
});
test('Fast Pass: 3 of 3 credits the lessons, one try', async () => {
  const p = await good(post(vet.t, 'fast-start', { module: 'm1' })); assert.equal(p.questions.length, 3);
  const r = await good(post(vet.t, 'fast-submit', { id: p.id, answers: answer(p) })); assert.ok(r.passed); assert.equal(r.state.progress.m1.fast, true); await bad(post(vet.t, 'fast-start', { module: 'm1' }), 409);
  const f = await good(post(vet.t, 'fast-start', { module: 'm2' })); const g = await good(post(vet.t, 'fast-submit', { id: f.id, answers: answer(f, 2) })); assert.ok(!g.passed); assert.equal(g.review, null); await bad(post(vet.t, 'fast-start', { module: 'm2' }), 409);
});
test('Boss Level: new questions, no answers after a miss, replay before retry (NC-04)', async () => {
  await bad(post(newbie.t, 'boss-start', {}), 403);
  for (const id of MODULE_IDS) await finishLevel(newbie.t, id);
  const [p, same] = await Promise.all([good(post(newbie.t, 'boss-start', {})), good(post(newbie.t, 'boss-start', {}))]); assert.equal(p.id, same.id);
  assert.equal(p.questions.length, 10); assert.ok(p.questions.every((x) => Object.keys(x).join() === 'q,options'));
  await bad(post(newbie.t, 'boss-submit', { id: p.id, answers: [0] }), 400); await bad(post(vet.t, 'boss-submit', { id: p.id, answers: answer(p) }), 404);
  const r = await good(post(newbie.t, 'boss-submit', { id: p.id, answers: answer(p, 7) })); assert.equal(r.score, 7); assert.equal(r.passed, false); assert.equal(r.review, null); assert.deepEqual(r.weak, ['m7', 'm8', 'm9']);
  await bad(post(newbie.t, 'boss-submit', { id: p.id, answers: answer(p) }), 409); await bad(post(newbie.t, 'boss-start', {}), 409);
  clock += 1000; for (const id of r.weak) await good(post(newbie.t, 'play', { module: id, score: 1 }));
  const p2 = await good(post(newbie.t, 'boss-start', {})); assert.notEqual(p2.id, p.id);
  const w = await good(post(newbie.t, 'boss-submit', { id: p2.id, answers: answer(p2, 9) })); assert.ok(w.passed); assert.equal(w.review.length, 10); assert.match(w.state.boss.certNo, /^QQ-2027-/);
});
test('option order gives no clue: always choosing one letter does not pass', async () => {
  let pass = 0; const N = 300;
  for (let i = 0; i < N; i++) { const s = C.bank.slots.map((sl) => { const it = C.bank.items.filter((b) => b.slot === sl); return it[i % it.length]; }); if (s.filter(() => Math.random() < 0.25).length >= 8) pass++; }
  assert.ok(pass / N < 0.02);
  const pos = [0, 0, 0, 0]; for (let i = 0; i < 40; i++) { const u = { email: `p${i}@x.co`, track: 'tenured' }; if (i % 8) continue; const j = await join(admin, u); for (const m of MODULE_IDS) { const p = await good(post(j.t, 'fast-start', { module: m })); answer(p).forEach((k) => pos[k]++); } }
  assert.ok(Math.max(...pos) / pos.reduce((a, b) => a + b) < 0.45, pos.join());
});
test('30-day check: own team only, after completion', async () => {
  await bad(post(lead.t, 'signoff', { id: vet.id, items: [true, true, true, true] }), 404);
  const r = await good(post(lead.t, 'signoff', { id: newbie.id, items: [true, true, true, false], note: 'Good' })); assert.equal(r.people[0].signoff.by, 'Lee Lead'); await bad(post(trainer.t, 'signoff', { id: vet.id, items: [true, true, true, true] }), 409);
});
test('admin controls: track, role, switch off, last admin', async () => {
  await good(post(trainer.t, 'user', { id: newbie.id, patch: { track: 'novice', hired_on: '2026-01-05', due_on: '2026-12-01' } }));
  const p = (await good(get(admin, 'people'))).people; assert.equal(p.find((x) => x.id === newbie.id).track, 'novice'); assert.equal(p.find((x) => x.id === newbie.id).overdue, false);
  await good(post(admin, 'user', { id: vet.id, patch: { due_on: '2026-12-01', hired_on: '2026-12-20' } })); const v = (await good(get(admin, 'people'))).people.find((x) => x.id === vet.id); assert.equal(v.overdue, true); assert.equal(v.suggested, 'newbie');
  const me = p.find((x) => x.email === 'boss@x.co'); await bad(post(admin, 'user', { id: me.id, patch: { role: 'learner' } }), 409); await bad(post(admin, 'user', { id: me.id, patch: { status: 'disabled' } }), 409);
  await good(post(admin, 'user', { id: vet.id, patch: { status: 'disabled' } })); await bad(get(vet.t, 'me'), 401); await bad(post(null, 'login', { email: 'vet@x.co', password: PW }), 401);
});
test('settings change the course for a track, within limits', async () => {
  await bad(post(trainer.t, 'settings', { settings: { passMark: 5 } }), 400); await bad(post(trainer.t, 'settings', { settings: { videos: { m1: { url: 'javascript:alert(1)', seconds: 90 } } } }), 400);
  await good(post(trainer.t, 'settings', { settings: { passMark: 9, tracks: { novice: { order: 'open', fastPass: true, days: 10, missions: ['x2'] } } } }));
  const me = await good(get(newbie.t, 'me')); assert.equal(me.track.order, 'open'); assert.deepEqual(me.missions.map((m) => m.id), ['x2']); assert.equal(me.passMark, 9);
});
test('password reset link signs out old sessions', async () => {
  const r = await good(post(trainer.t, 'user-reset-link', { id: newbie.id })), old = newbie.t;
  const j = await post(null, 'join', { token: r.link.split('#join-')[1], password: 'another-good-one' }); assert.equal(j.status, 200); newbie.t = j.session; await bad(get(old, 'me'), 401); await login('new@x.co', 'another-good-one');
});
test('a refresher archives the old record in the log', async () => {
  await good(post(admin, 'user-refresh', { id: newbie.id })); const me = await good(get(newbie.t, 'me')); assert.deepEqual(me.state.progress, {}); assert.equal(me.state.boss, null);
  const ev = (await good(get(auditor.t, 'audit'))).events.find((e) => e.action === 'user.refresher'); assert.equal(ev.detail.archived.complete, true); assert.equal(ev.detail.archived.boss.best, 9);
});
const outbox = []; let mailFails = {};
const withMail = nodeApp(q, { now: () => new Date(clock), env: { ADMIN_EMAILS: '', APP_URL: 'https://lms.test' }, onError: (e) => errors.push(e), mail: { ready: true, from: 'QQ <t@x.co>', send: async (l, name) => l.map((m) => (mailFails[m.to] ? { ok: false, error: mailFails[m.to] } : (outbox.push({ ...m, name }), { ok: true }))) } });
const mpost = (t, route, body) => withMail({ method: 'POST', route, body, token: t }), mget = (t, route) => withMail({ method: 'GET', route, token: t });
test('email: off by default, and never sent unless the admin asks', async () => {
  assert.equal((await good(get(admin, 'invites'))).mail.ready, false); await bad(post(admin, 'invites', { email: true, people: [{ email: 'e0@x.co' }] }), 409); await bad(post(admin, 'mail-test'), 409);
  assert.ok(!(await good(get(admin, 'invites'))).invites.some((i) => i.email === 'e0@x.co'));
  const r = await good(mpost(admin, 'invites', { people: [{ email: 'e0@x.co' }] })); assert.ok(r.results[0].link); assert.equal(outbox.length, 0);
});
test('email: join links go out, failures are shown and the emailed link works', async () => {
  mailFails = { 'e2@x.co': 'The mail server refused this email.' };
  const r = await good(mpost(trainer.t, 'invites', { email: true, people: [{ email: 'e1@x.co', name: '<b>Eve</b>', due_on: '2027-01-31' }, { email: 'e2@x.co' }, { email: 'nope' }] }));
  assert.deepEqual(r.results.map((x) => !!x.mailed), [true, false, false]); assert.ok(r.results[1].link && r.results[1].mailError); assert.equal(outbox.length, 1);
  const m = outbox[0]; assert.equal(m.to, 'e1@x.co'); assert.equal(m.replyTo, 'tra@x.co'); assert.equal(m.name, 'TAI & YOWI Learning'); assert.match(m.text, /TAI & YOWI Learning invites you to Quality Quest, our course/); assert.ok(m.html.includes('TAI &#38; YOWI Learning')); assert.ok(!m.text.includes('Tom Train')); assert.ok(!m.html.includes('<b>Eve')); assert.match(m.text, /31 January 2027/); assert.ok(m.html.includes(r.results[0].link));
  const L = (await good(mget(admin, 'invites'))).invites; assert.ok(L.find((i) => i.email === 'e1@x.co').mailed_at); assert.match(L.find((i) => i.email === 'e2@x.co').mail_error, /refused/);
  const j = await post(null, 'join', { token: m.text.match(/#join-([0-9a-f]+)/)[1], name: 'Eve', password: PW }); assert.equal(j.status, 200);
  await bad(mpost(newbie.t, 'invites', { email: true, people: [{ email: 'e9@x.co' }] }), 403); await bad(mpost(admin, 'invites', { email: true, people: Array.from({ length: 11 }, (_, i) => ({ email: `m${i}@x.co` })) }), 400);
});
test('email: send again makes a new link and cancels the old one', async () => {
  mailFails = {}; const find = async () => (await good(mget(admin, 'invites'))).invites.find((i) => i.email === 'e2@x.co' && i.state === 'waiting');
  const first = await find(), r = await good(mpost(trainer.t, 'invite-again', { id: first.id, email: true })); assert.ok(r.results[0].mailed);
  const now2 = await find(); assert.notEqual(now2.id, first.id); assert.ok(now2.mailed_at); await bad(mpost(trainer.t, 'invite-again', { id: first.id, email: true }), 404); await bad(mpost(newbie.t, 'invite-again', { id: now2.id }), 403);
  await good(mpost(admin, 'invites', { people: [{ email: 'e3@x.co', role: 'auditor' }] })); const a = (await good(mget(admin, 'invites'))).invites.find((i) => i.email === 'e3@x.co'); await bad(mpost(trainer.t, 'invite-again', { id: a.id, email: true }), 403);
  clock += 15 * 864e5; const adm2 = await login('boss@x.co', 'first-admin-pass'), late = (await good(mget(adm2, 'invites'))).invites.find((i) => i.id === now2.id); assert.equal(late.state, 'expired'); assert.ok((await good(mpost(adm2, 'invite-again', { id: now2.id, email: true }))).results[0].mailed); clock -= 15 * 864e5;
  await good(post(admin, 'settings', { settings: { senderName: 'QMS <Team>"' } })); await bad(post(admin, 'settings', { settings: { senderName: ' <> ' } }), 400); assert.equal((await good(mpost(admin, 'mail-test'))).to, 'boss@x.co'); assert.equal(outbox.at(-1).name, 'QMS Team');
  const ev = (await good(get(auditor.t, 'audit'))).events.map((e) => e.action); for (const x of ['invite.emailed', 'invite.email_failed', 'mail.test']) assert.ok(ev.includes(x), x);
});
test('email settings: mailbox, Resend or nothing', () => {
  assert.equal(createMailer({}).ready, false); assert.equal(createMailer({ RESEND_API_KEY: 'k' }).ready, false); assert.equal(createMailer({ SMTP_USER: 'a@x.co' }).ready, false);
  assert.equal(createMailer({ RESEND_API_KEY: 'k', MAIL_FROM: 'a@x.co' }).ready, true); assert.equal(createMailer({ SMTP_USER: 'a@x.co', SMTP_PASS: 'p' }).from, 'a@x.co'); assert.equal(createMailer({ RESEND_API_KEY: 'k', MAIL_FROM: 'Old Name <b@x.co>' }).from, 'b@x.co');
});
test('the audit log cannot be changed or deleted', async () => { await assert.rejects(q("UPDATE events SET actor='x'", [])); await assert.rejects(q('DELETE FROM events', [])); });
test('sign-in is slowed down after 10 wrong tries', async () => { for (let i = 0; i < 10; i++) await bad(post(null, 'login', { email: 'lead@x.co', password: 'x' }), 401); await bad(post(null, 'login', { email: 'lead@x.co', password: PW }), 429); clock += 16 * 60e3; await login('lead@x.co', PW); });
test('hire date suggests an experience label', () => { const d = new Date('2027-01-04'); assert.deepEqual(['2026-11-01', '2026-01-01', '2024-01-01', '2015-01-01', 'x'].map((x) => suggestTrack(x, d)), ['newbie', 'novice', 'experienced', 'tenured', null]); });
test('odd routes and bodies are handled', async () => { await bad(get(newbie.t, 'constructor'), 404); await bad(call(null, 'POST', 'login', null), 401); await bad(post(newbie.t, 'check', { module: '__proto__', choice: 0 }), 404); });
test('HTTP: writes need our header, cookies are locked down', async () => {
  const h = httpHandler(app), run = async (req) => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, end(b) { this.b = b; } }; await h({ headers: {}, ...req }, r); return r; };
  assert.equal((await run({ method: 'POST', url: '/api/login', body: {} })).statusCode, 403);
  const r = await run({ method: 'POST', url: '/api/index?__r=login', headers: { 'x-quality-quest': '1' }, body: { email: 'new@x.co', password: 'another-good-one' } }); assert.equal(r.statusCode, 200); assert.match(r.h['Set-Cookie'], /HttpOnly; SameSite=Lax/);
  assert.ok(!r.b.includes('session')); const me = await run({ method: 'GET', url: '/api/me', headers: { cookie: r.h['Set-Cookie'].split(';')[0] } }); assert.equal(me.statusCode, 200);
});
test('no unexpected server errors', () => assert.deepEqual(errors, []));

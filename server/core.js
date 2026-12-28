// All LMS rules live here. No framework and no Node-only imports, so the same code runs on Vercel,
// in the tests and inside the browser demo. Everything outside is injected through `deps`.
import { inviteMail, resetMail, testMail } from './mail-text.js';
import { MODULE_IDS, isDone, levelsDone, unlocked, bossUnlocked, totalXP, levelOf, starsFor, gameTotal, videoSeconds, suggestTrack } from '../public/js/rules.js';
import { ROLES, can } from './permissions.js';

const DAY = 864e5;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const PLAY_RATE = 1.5; // fastest playback speed the player offers
const DEFAULTS = { passMark: 8, tracks: {}, videos: {}, orgName: 'TAI & YOWI', senderName: 'QMS Quest' };
class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (s, m) => { throw new Fail(s, m); };
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const emailOk = (e) => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(e) && e.length <= 160;
const dateOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

export function createApp(deps) {
  const { store, content, now = () => new Date(), randomToken, sha256, hashPassword, verifyPassword, env = {}, mail = { ready: false, from: '', send: async (l) => l.map(() => ({ ok: false, error: 'Email is not set up.' })) }, rand = Math.random } = deps;
  const { course, game, bank, tracks } = content;
  const iso = (ms = 0) => new Date(now().getTime() + ms).toISOString();
  const day = (ms = 0) => deps.localDay ? deps.localDay(new Date(now().getTime() + ms)) : new Intl.DateTimeFormat('en-CA', { timeZone: env.APP_TIMEZONE || 'Asia/Taipei' }).format(new Date(now().getTime() + ms));
  const list = (v) => (v || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const log = (actor, action, target = '', detail = {}) => store.insert('events', { id: randomToken(12), at: iso(), actor, action, target, detail });

  /* ---------- settings and tracks ---------- */
  const settings = async () => ({ ...DEFAULTS, ...((await store.setting('app')) || {}) });
  const trackCfg = (set, id) => { const t = tracks.tracks.find((x) => x.id === id) || tracks.tracks[0]; return { ...t, ...(set.tracks[t.id] || {}) }; };
  const trackIds = tracks.tracks.map((t) => t.id);

  /* ---------- learner state ---------- */
  function buildState(rows, attempts) {
    const progress = {}; let me = {};
    for (const r of rows) if (r.module_id === '_me') me = r.data; else progress[r.module_id] = r.data;
    const done = attempts.filter((a) => a.kind === 'boss' && a.submitted_at).sort((a, b) => (a.submitted_at < b.submitted_at ? -1 : 1));
    const pass = done.find((a) => a.passed), last = done[done.length - 1];
    const replay = pass || !last ? [] : (last.weak || []).filter((id) => !(progress[id]?.playedAt > last.submitted_at));
    const boss = last ? { best: Math.max(...done.map((a) => a.score)), last: last.score, attempts: done.length, passed: !!pass, passedAt: pass?.submitted_at || null, certNo: pass && bossUnlocked(progress) ? 'QQ-' + pass.submitted_at.slice(0, 4) + '-' + pass.id.slice(0, 8).toUpperCase() : null, replay } : null;
    return { progress, me, boss };
  }
  const stateOf = async (uid) => buildState(...(await Promise.all([store.find('progress', { user_id: uid }), store.find('attempts', { user_id: uid })])));
  const complete = (s) => bossUnlocked(s.progress) && !!s.boss?.passed;
  const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, track: u.track, team: u.team, hired_on: u.hired_on, due_on: u.due_on, status: u.status, last_seen_at: u.last_seen_at, created_at: u.created_at });
  const need = (u, p) => { if (!can(u, p)) fail(403, 'Your role does not allow this.'); };

  function courseFor(user, set) {
    const t = trackCfg(set, user.track), staff = can(user, 'blueprint');
    const c = { ...course, modules: course.modules.map((m) => ({ ...m, check: { q: m.check.q, options: m.check.options } })), warmup: course.warmup.map(({ q, options, mod }) => ({ q, options, mod })) };
    // Individual-level needs data is for course owners only. Learners see team percentages.
    if (!staff) c.tna = { source: course.tna.source, needs: course.tna.needs.filter((n) => n.mod).map(({ gap, pct, level, mod }) => ({ gap, pct, level, mod })) };
    const g = staff ? game : { ...game, persona: undefined, evaluation: undefined };
    const missions = tracks.missions.filter((m) => t.missions.includes(m.id) || can(user, 'preview'));
    return { course: c, game: g, track: t, notes: tracks.notes[t.id], missions, tracks: tracks.tracks.map((x) => trackCfg(set, x.id)), videos: set.videos, passMark: set.passMark, orgName: set.orgName, roles: ROLES };
  }

  /* ---------- tests drawn from the item bank ---------- */
  const draw = (items) => items.map((it) => ({ id: it.id, order: shuffle(it.options.map((_, i) => i)) }));
  const item = (id) => bank.items.find((b) => b.id === id);
  const showQ = (a) => ({ id: a.id, questions: a.questions.map((q) => { const it = item(q.id); return { q: it.q, options: q.order.map((i) => it.options[i]) }; }) });
  async function openAttempt(user, kind, module_id, pick) {
    const open = (await store.find('attempts', { user_id: user.id, kind, module_id, submitted_at: null }))[0];
    if (open) return showQ(open);
    const questions = draw(pick());
    try {
      return showQ(await store.insert('attempts', { id: randomToken(12), user_id: user.id, kind, module_id, questions, answers: null, score: null, total: questions.length, passed: null, weak: null, started_at: iso(), submitted_at: null }));
    } catch (e) {
      const again = (await store.find('attempts', { user_id: user.id, kind, module_id, submitted_at: null }))[0];
      if (again) return showQ(again); throw e;
    }
  }
  async function submitAttempt(user, kind, body, mark) {
    const a = (await store.find('attempts', { id: str(body.id), user_id: user.id, kind }))[0] || fail(404, 'Test not found.');
    if (a.submitted_at) fail(409, 'This test was already handed in.');
    const ans = body.answers;
    if (!Array.isArray(ans) || ans.length !== a.total || !ans.every((x, i) => Number.isInteger(x) && x >= 0 && x < a.questions[i].order.length)) fail(400, 'Answer every question first.');
    const right = a.questions.map((q, i) => q.order[ans[i]] === item(q.id).a);
    const score = right.filter(Boolean).length, passed = score >= mark;
    const weak = [...new Set(a.questions.filter((_, i) => !right[i]).map((q) => item(q.id).module))].sort();
    const saved = await store.update('attempts', { id: a.id, submitted_at: null }, { answers: ans, score, passed, weak, submitted_at: iso() });
    if (!saved.length) fail(409, 'This test was already handed in.');
    await log(user.email, kind + (passed ? '.passed' : '.not_passed'), a.module_id, { score, total: a.total, weak });
    // After a miss we name the levels to revisit, never the answers (SRS NC-04).
    const review = passed ? a.questions.map((q, i) => { const it = item(q.id); return { q: it.q, right: right[i], answer: it.options[it.a], why: it.why }; }) : null;
    return { score, total: a.total, passed, weak, review };
  }

  /* ---------- sessions and invitations ---------- */
  async function startSession(user) {
    const token = randomToken(32);
    await store.insert('sessions', { id: await sha256(token), user_id: user.id, created_at: iso(), expires_at: iso(7 * DAY) });
    await store.update('users', { id: user.id }, { last_seen_at: iso() });
    return token;
  }
  async function auth(token) {
    if (!token) return null;
    const s = (await store.find('sessions', { id: await sha256(token) }))[0];
    if (!s || s.expires_at < iso()) return null;
    const u = (await store.find('users', { id: s.user_id }))[0];
    return u && u.status === 'active' ? u : null;
  }
  async function makeInvite(by, f, kind = 'invite', user_id = null) {
    const token = randomToken(32);
    const row = await store.insert('invites', { id: randomToken(12), kind, token_hash: await sha256(token), email: f.email, name: f.name || '', role: f.role, track: f.track, team: f.team || '', hired_on: f.hired_on || null, due_on: f.due_on || null, user_id, created_by: by.email, created_at: iso(), expires_at: iso((kind === 'reset' ? 1 : 14) * DAY), accepted_at: null, revoked_at: null, mailed_at: null, mail_error: null });
    return { id: row.id, email: f.email, link: `${env.APP_URL || ''}/#join-${token}` };
  }
  // Sends the links that were just made and records the result on each invitation.
  async function mailInvites(by, list) { // list: [{ made, f }]
    const { orgName: org, senderName: sender } = await settings();
    const res = await mail.send(list.map(({ made, f }) => inviteMail({ to: f.email, name: f.name, link: made.link, by, sender, org, due: f.due_on })), sender);
    for (const [i, r] of res.entries()) {
      const { made, f } = list[i];
      await store.update('invites', { id: made.id }, r.ok ? { mailed_at: iso(), mail_error: null } : { mail_error: r.error });
      await log(by.email, r.ok ? 'invite.emailed' : 'invite.email_failed', f.email, r.ok ? {} : { why: r.error });
      Object.assign(made, { mailed: r.ok, mailError: r.ok ? null : r.error });
    }
  }
  async function liveInvite(token) {
    const i = (await store.find('invites', { token_hash: await sha256(str(token, 100)) }))[0];
    if (!i || i.accepted_at || i.revoked_at || i.expires_at < iso()) fail(410, 'This link has expired or was already used. Ask your training admin for a new one.');
    return i;
  }
  const inviteState = (i) => (i.accepted_at ? 'joined' : i.revoked_at ? 'cancelled' : i.expires_at < iso() ? 'expired' : 'waiting');
  const passOk = (p) => { if (typeof p !== 'string' || p.length < 10 || p.length > 200) fail(400, 'Use a password of at least 10 characters.'); };

  /* ---------- people ---------- */
  async function peopleFor(user) {
    if (!can(user, 'people.all')) need(user, 'people.team');
    const [users, prog, att, signs, set] = await Promise.all([store.find('users', {}, { order: 'name' }), store.find('progress'), store.find('attempts'), store.find('signoffs', {}, { order: 'at' }), settings()]);
    const by = (rows) => rows.reduce((m, r) => ((m[r.user_id] ||= []).push(r), m), {});
    const P = by(prog), A = by(att), G = by(signs);
    const inScope = can(user, 'people.all') ? () => true : (u) => !!user.team && u.team === user.team && u.id !== user.id;
    return users.filter(inScope).map((u) => {
      const s = buildState(P[u.id] || [], A[u.id] || []), done = complete(s), n = levelsDone(s.progress), xp = totalXP(s.progress, s.boss);
      const suggested = u.track === 'shifter' || u.track === 'leader' ? null : suggestTrack(u.hired_on, now());
      const sign = (G[u.id] || []).slice(-1)[0];
      return { ...publicUser(u), trackName: trackCfg(set, u.track).name, levels: n, levelIds: MODULE_IDS.filter((id) => isDone(s.progress, id)), xp, rank: levelOf(game.levels, xp).lv.name, boss: s.boss ? { best: s.boss.best, attempts: s.boss.attempts, passed: s.boss.passed, certNo: s.boss.certNo, passedAt: s.boss.passedAt } : null, focus: s.me.focus || null, missions: ['x1', 'x2', 'x3'].filter((x) => s.progress[x]?.play), progress: done ? 'complete' : n || s.progress.m1 ? 'learning' : 'not started', overdue: !done && !!u.due_on && u.due_on < day(), suggested: suggested && suggested !== u.track ? suggested : null, signoff: sign ? { at: sign.at, by: sign.by_name, items: sign.items, note: sign.note } : null };
    });
  }
  async function targetUser(user, id) {
    const u = (await store.find('users', { id: str(id) }))[0] || fail(404, 'Person not found.');
    // A training admin may not change staff accounts.
    if (!can(user, 'user.role') && !['learner', 'lead'].includes(u.role)) fail(403, 'Only a System Admin can change this account.');
    return u;
  }
  async function keepOneAdmin(u) {
    const admins = (await store.find('users', { role: 'admin', status: 'active' })).filter((a) => a.id !== u.id);
    if (u.role === 'admin' && !admins.length) fail(409, 'This is the last System Admin. Make someone else an admin first.');
  }

  /* ---------- routes ---------- */
  const open = {
    'POST login': async ({ body }) => {
      const email = str(body.email).toLowerCase(), pw = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
      const recent = (await store.find('events', { action: 'login.failed', target: email }, { order: 'at', desc: true, limit: 10 })).filter((e) => e.at > iso(-15 * 60e3));
      if (recent.length >= 10) fail(429, 'Too many tries. Wait 15 minutes and try again.');
      let u = (await store.find('users', { email }))[0];
      const boot = env.ADMIN_PASSWORD || '';
      if (!u && boot.length >= 12 && list(env.ADMIN_EMAILS).includes(email) && (await sha256(pw)) === (await sha256(boot))) {
        u = await store.insert('users', { id: randomToken(12), email, name: email.split('@')[0], role: 'admin', track: 'leader', team: '', hired_on: null, due_on: null, status: 'active', pass_hash: await hashPassword(pw), created_at: iso(), last_seen_at: null });
        await log(email, 'admin.bootstrap', email);
      } else if (!(await verifyPassword(pw, u?.pass_hash)) || u.status !== 'active') {
        await log('visitor', 'login.failed', email); fail(401, 'Email or password is not right.');
      }
      await log(u.email, 'login', u.email);
      return { user: publicUser(u), session: await startSession(u) };
    },
    'POST join-info': async ({ body }) => { const i = await liveInvite(body.token), set = await settings(); return { kind: i.kind, email: i.email, name: i.name, role: ROLES[i.role].name, track: trackCfg(set, i.track), orgName: set.orgName }; },
    'POST join': async ({ body }) => {
      const i = await liveInvite(body.token); passOk(body.password);
      const name = str(body.name, 100) || i.name;
      if (i.kind === 'invite' && !name) fail(400, 'Type your full name.');
      const exists = i.kind === 'invite' && (await store.find('users', { email: i.email }))[0];
      if (exists) fail(409, 'This email already has an account. Sign in instead.');
      const pass_hash = await hashPassword(body.password);
      if (!(await store.update('invites', { id: i.id, accepted_at: null }, { accepted_at: iso() })).length) fail(410, 'This link was already used.');
      let u;
      if (i.kind === 'reset') {
        u = (await store.update('users', { id: i.user_id }, { pass_hash }))[0];
        if (u.status !== 'active') fail(403, 'This account is switched off.');
        await store.remove('sessions', { user_id: u.id });
      } else {
        const t = trackCfg(await settings(), i.track);
        u = await store.insert('users', { id: randomToken(12), email: i.email, name, role: i.role, track: i.track, team: i.team, hired_on: i.hired_on, due_on: i.due_on || day(t.days * DAY), status: 'active', pass_hash, created_at: iso(), last_seen_at: null });
      }
      await log(u.email, i.kind === 'reset' ? 'password.reset' : 'invite.accepted', u.email);
      return { user: publicUser(u), session: await startSession(u) };
    },
    'POST logout': async ({ token }) => { if (token) await store.remove('sessions', { id: await sha256(token) }); return { ok: true, session: null }; },
  };

  const patchModule = async (user, id, patch) => { await store.merge(user.id, id, patch, iso()); return { state: await stateOf(user.id) }; };
  async function learnerModule(user, body, allowMission) {
    const id = str(body.module), set = await settings(), t = trackCfg(set, user.track), s = await stateOf(user.id);
    if (allowMission && tracks.missions.some((m) => m.id === id)) { if (!t.missions.includes(id) && !can(user, 'preview')) fail(403, 'This mission is not part of your track.'); return { id, s, t }; }
    if (!MODULE_IDS.includes(id)) fail(404, 'Level not found.');
    if (!unlocked(s.progress, id, t, can(user, 'preview'))) fail(403, 'Finish the level before this one first.');
    return { id, s, t };
  }

  const priv = {
    'GET me': async ({ user }) => { const set = await settings(); return { user: publicUser(user), can: ROLES[user.role].can, ...courseFor(user, set), state: await stateOf(user.id), survey: !!(await store.find('surveys', { user_id: user.id }))[0] }; },
    'POST password': async ({ user, body, token }) => {
      if (!(await verifyPassword(String(body.old || ''), user.pass_hash))) fail(400, 'Your current password is not right.');
      passOk(body.password);
      await store.update('users', { id: user.id }, { pass_hash: await hashPassword(body.password) });
      for (const s of await store.find('sessions', { user_id: user.id })) if (s.id !== (await sha256(token))) await store.remove('sessions', { id: s.id });
      await log(user.email, 'password.changed', user.email); return { ok: true };
    },
    'POST watch-start': async ({ user, body }) => { const { id, s } = await learnerModule(user, body); return s.progress[id]?.watch ? { ok: true } : (await store.merge(user.id, id, { watchStart: iso() }, iso()), { ok: true }); },
    'POST watch': async ({ user, body }) => {
      const { id, s } = await learnerModule(user, body), p = s.progress[id] || {};
      if (p.watch) return { state: s };
      const set = await settings(), cover = Number(body.coverage) || 0;
      const seconds = set.videos[id]?.seconds || videoSeconds(game.modules[id].video);
      const spent = p.watchStart ? (now() - new Date(p.watchStart)) / 1000 : 0;
      // NC-01: at least 90% played, and enough real time has passed at the fastest speed.
      if (cover < 0.9 || spent < (seconds * 0.9) / PLAY_RATE - 2) fail(409, 'Watch the whole video to finish this step.');
      return patchModule(user, id, { watch: 1 });
    },
    'POST lesson': async ({ user, body }) => { const { id } = await learnerModule(user, body); if (!['read', 'eli7'].includes(body.lesson)) fail(400, 'Unknown lesson.'); return patchModule(user, id, { [body.lesson]: 1 }); },
    'POST play': async ({ user, body }) => {
      const { id, s } = await learnerModule(user, body, true);
      const g = game.modules[id]?.game || { ...tracks.missions.find((m) => m.id === id), type: 'scenario' }, total = gameTotal(g), score = body.score;
      if (!Number.isInteger(score) || score < 0 || score > total) fail(400, 'That score is not possible.');
      const prev = s.progress[id] || {};
      return patchModule(user, id, { play: Math.max(prev.play || 0, starsFor(score, total)), score: Math.max(prev.score || 0, score), plays: (prev.plays || 0) + 1, playedAt: iso() });
    },
    'POST check': async ({ user, body }) => {
      const { id, s } = await learnerModule(user, body), m = course.modules.find((x) => x.id === id), prev = s.progress[id];
      if (prev?.check !== undefined) return { state: s, answer: m.check.a };
      if (!Number.isInteger(body.choice) || !m.check.options[body.choice]) fail(400, 'Choose an answer.');
      return { ...(await patchModule(user, id, { check: body.choice, checkOk: body.choice === m.check.a, answer: m.check.a })), answer: m.check.a };
    },
    'POST outcome': async ({ user, body }) => { const { id, s } = await learnerModule(user, body), n = course.modules.find((m) => m.id === id).outcomes.length; if (!(Number.isInteger(body.i) && body.i >= 0 && body.i < n)) fail(400, 'Unknown outcome.'); return patchModule(user, id, { outc: { ...(s.progress[id]?.outc || {}), [body.i]: !!body.on } }); },
    'POST warmup': async ({ user, body }) => {
      const a = body.answers; if (!Array.isArray(a) || a.length !== course.warmup.length) fail(400, 'Answer all the questions.');
      const res = course.warmup.map((q, i) => ({ ok: a[i] === q.a, answer: q.a, mod: q.mod }));
      await store.merge(user.id, '_me', { focus: [...new Set(res.filter((r) => !r.ok).map((r) => r.mod))].sort(), warmAt: iso() }, iso());
      return { results: res, state: await stateOf(user.id) };
    },
    'POST fast-start': async ({ user, body }) => {
      const { id, s, t } = await learnerModule(user, body);
      if (!t.fastPass) fail(403, 'Fast Pass is not part of your track.');
      if (s.progress[id]?.fast !== undefined) fail(409, 'You already used the Fast Pass for this level.');
      return openAttempt(user, 'fast', id, () => shuffle(bank.items.filter((b) => b.module === id)).slice(0, 3));
    },
    'POST fast-submit': async ({ user, body }) => { const a = (await store.find('attempts', { id: str(body.id), user_id: user.id, kind: 'fast' }))[0] || fail(404, 'Test not found.'); const r = await submitAttempt(user, 'fast', body, 3); return { ...r, ...(await patchModule(user, a.module_id, { fast: r.passed })) }; },
    'POST boss-start': async ({ user }) => {
      const s = await stateOf(user.id);
      if (!bossUnlocked(s.progress) && !can(user, 'preview')) fail(403, 'Finish all nine levels to unlock the Boss Level.');
      if (s.boss?.replay.length) fail(409, 'Replay the games you need first.');
      return openAttempt(user, 'boss', 'boss', () => bank.slots.map((sl) => shuffle(bank.items.filter((b) => b.slot === sl))[0]));
    },
    'POST boss-submit': async ({ user, body }) => { const r = await submitAttempt(user, 'boss', body, (await settings()).passMark); return { ...r, state: await stateOf(user.id) }; },
    'POST survey': async ({ user, body }) => {
      const a = body.answers; if (!Array.isArray(a) || a.length !== 3 || !a.every((x) => Number.isInteger(x) && x >= 1 && x <= 5)) fail(400, 'Give each line 1 to 5 stars.');
      if ((await store.find('surveys', { user_id: user.id }))[0]) fail(409, 'You already sent your feedback.');
      await store.insert('surveys', { user_id: user.id, at: iso(), answers: a, note: str(body.note, 500) }); return { ok: true };
    },

    'GET people': async ({ user }) => ({ people: await peopleFor(user), today: day() }),
    'POST signoff': async ({ user, body }) => {
      need(user, 'signoff');
      const p = (await peopleFor(user)).find((x) => x.id === body.id) || fail(404, 'Person not found in your team.');
      if (p.id === user.id) fail(403, 'Someone else must sign your check.');
      if (p.progress !== 'complete') fail(409, 'This person has not finished the course yet.');
      const items = body.items; if (!Array.isArray(items) || items.length !== 4 || !items.every((x) => typeof x === 'boolean')) fail(400, 'Mark all four checks.');
      await store.insert('signoffs', { id: randomToken(12), user_id: p.id, by_id: user.id, by_name: user.name, at: iso(), items, note: str(body.note, 500) });
      await log(user.email, 'signoff', p.email, { items }); return { people: await peopleFor(user) };
    },
    'GET invites': async ({ user }) => { need(user, 'invite'); return { mail: { ready: mail.ready, from: mail.from, name: (await settings()).senderName }, invites: (await store.find('invites', { kind: 'invite' }, { order: 'created_at', desc: true, limit: 500 })).map((i) => ({ id: i.id, email: i.email, name: i.name, role: i.role, track: i.track, team: i.team, created_at: i.created_at, created_by: i.created_by, expires_at: i.expires_at, mailed_at: i.mailed_at || null, mail_error: i.mail_error || null, state: inviteState(i) })) }; },
    'POST invites': async ({ user, body }) => {
      need(user, 'invite');
      const rows = body.people; if (!Array.isArray(rows) || !rows.length || rows.length > 100) fail(400, 'Add 1 to 100 people at a time.');
      const byMail = body.email === true; if (byMail && !mail.ready) fail(409, 'Email is not set up yet. Create the links and send them yourself.'); if (byMail && rows.length > 10) fail(400, 'Email up to 10 people in one request.');
      const toMail = [];
      const out = [], seen = new Set();
      for (const r of rows) {
        const f = { email: str(r?.email, 160).toLowerCase(), name: str(r?.name, 100), role: r?.role || 'learner', track: r?.track || 'newbie', team: str(r?.team, 80), hired_on: str(r?.hired_on), due_on: str(r?.due_on) };
        const bad = !emailOk(f.email) ? 'This email does not look right.' : seen.has(f.email) ? 'This email is listed twice.' : !ROLES[f.role] || !trackIds.includes(f.track) ? 'Unknown role or track.' : !['learner', 'lead'].includes(f.role) && !can(user, 'invite.staff') ? 'Only a System Admin can invite this role.' : (f.hired_on && !dateOk(f.hired_on)) || (f.due_on && !dateOk(f.due_on)) ? 'Use dates like 2027-01-31.' : f.role === 'lead' && !f.team ? 'A Team Lead needs a team.' : (await store.find('users', { email: f.email }))[0] ? 'This person already has an account.' : null;
        seen.add(f.email);
        if (bad) { out.push({ email: f.email || '(empty)', error: bad }); continue; }
        await store.update('invites', { email: f.email, kind: 'invite', accepted_at: null, revoked_at: null }, { revoked_at: iso() }); // only the newest link works
        const made = await makeInvite(user, f); out.push(made); toMail.push({ made, f }); await log(user.email, 'invite.sent', f.email, { role: f.role, track: f.track, team: f.team });
      }
      if (byMail && toMail.length) await mailInvites(user, toMail);
      return { results: out };
    },
    // A link cannot be read back, so sending again makes a new link and cancels the old one.
    'POST invite-again': async ({ user, body }) => {
      need(user, 'invite');
      const i = (await store.find('invites', { id: str(body.id), kind: 'invite', accepted_at: null, revoked_at: null }))[0] || fail(404, 'Invitation not found.');
      if (!['learner', 'lead'].includes(i.role)) need(user, 'invite.staff');
      if (body.email === true && !mail.ready) fail(409, 'Email is not set up yet. Create the link and send it yourself.');
      if ((await store.find('users', { email: i.email }))[0]) fail(409, 'This person already has an account.');
      if (!(await store.update('invites', { id: i.id, accepted_at: null, revoked_at: null }, { revoked_at: iso() })).length) fail(409, 'This invitation was just used or replaced.');
      const made = await makeInvite(user, i); await log(user.email, 'invite.sent', i.email, { role: i.role, track: i.track, team: i.team, again: true });
      if (body.email === true) await mailInvites(user, [{ made, f: i }]);
      return { results: [made] };
    },
    'POST mail-test': async ({ user }) => {
      need(user, 'invite'); if (!mail.ready) fail(409, 'Email is not set up yet.');
      const [r] = await mail.send([testMail({ to: user.email, name: user.name, link: env.APP_URL || '' })], (await settings()).senderName); await log(user.email, 'mail.test', user.email, { ok: r.ok });
      if (!r.ok) fail(502, r.error); return { to: user.email };
    },
    'POST invite-cancel': async ({ user, body }) => { need(user, 'invite'); const i = (await store.find('invites', { id: str(body.id), accepted_at: null }))[0] || fail(404, 'Invitation not found.'); if (!['learner', 'lead'].includes(i.role)) need(user, 'invite.staff'); await store.update('invites', { id: i.id, accepted_at: null }, { revoked_at: iso() }); await log(user.email, 'invite.cancelled', i.email); return { ok: true }; },
    'POST user': async ({ user, body }) => {
      need(user, 'user.edit');
      const u = await targetUser(user, body.id), p = {}, b = body.patch || {};
      if (b.name !== undefined) p.name = str(b.name, 100) || fail(400, 'Type a name.');
      if (b.team !== undefined) p.team = str(b.team, 80);
      if (b.track !== undefined) p.track = trackIds.includes(b.track) ? b.track : fail(400, 'Unknown track.');
      for (const k of ['due_on', 'hired_on']) if (b[k] !== undefined) p[k] = b[k] ? (dateOk(b[k]) ? b[k] : fail(400, 'Use dates like 2027-01-31.')) : null;
      if (b.role !== undefined && b.role !== u.role) { if (!can(user, 'user.role')) fail(403, 'Only a System Admin can change roles.'); if (!ROLES[b.role]) fail(400, 'Unknown role.'); await keepOneAdmin(u); p.role = b.role; }
      if (b.status !== undefined && b.status !== u.status) { if (!['active', 'disabled'].includes(b.status)) fail(400, 'Unknown status.'); if (b.status === 'disabled') { if (u.id === user.id) fail(409, 'You cannot switch off your own account.'); await keepOneAdmin(u); } p.status = b.status; }
      if ((p.role ?? u.role) === 'lead' && !(p.team ?? u.team)) fail(400, 'A Team Lead needs a team.');
      const changed = Object.fromEntries(Object.entries(p).filter(([k, v]) => v !== u[k]).map(([k, v]) => [k, { from: u[k], to: v }]));
      if (Object.keys(changed).length) { await store.update('users', { id: u.id }, p); await log(user.email, 'user.changed', u.email, changed); }
      if (p.status === 'disabled') await store.remove('sessions', { user_id: u.id });
      return { people: await peopleFor(user) };
    },
    'POST user-reset-link': async ({ user, body }) => { need(user, 'user.edit'); const u = await targetUser(user, body.id); await store.update('invites', { user_id: u.id, kind: 'reset', accepted_at: null, revoked_at: null }, { revoked_at: iso() }); await log(user.email, 'password.reset_link', u.email); const made = await makeInvite(user, u, 'reset', u.id); if (!mail.ready) return { ...made, mailed: false }; const [r] = await mail.send([resetMail({ to: u.email, name: u.name, link: made.link, by: user })], (await settings()).senderName); return { ...made, mailed: r.ok, mailError: r.error || null }; },
    'POST user-refresh': async ({ user, body }) => {
      // Starts the course again (annual refresher). The old results are copied into the append-only log first.
      need(user, 'user.edit');
      const u = await targetUser(user, body.id), s = await stateOf(u.id), t = trackCfg(await settings(), u.track);
      await log(user.email, 'user.refresher', u.email, { archived: { progress: s.progress, boss: s.boss, complete: complete(s) } });
      await store.remove('attempts', { user_id: u.id }); await store.remove('progress', { user_id: u.id }); await store.remove('surveys', { user_id: u.id });
      await store.update('users', { id: u.id }, { due_on: day(t.days * DAY) });
      return { people: await peopleFor(user) };
    },
    'GET settings': async ({ user }) => { need(user, 'settings.read'); return { settings: await settings() }; },
    'POST settings': async ({ user, body }) => {
      need(user, 'settings.write');
      const cur = await settings(), b = body.settings || {}, next = { ...cur, tracks: { ...cur.tracks }, videos: { ...cur.videos } };
      if (b.orgName !== undefined) next.orgName = str(b.orgName, 80) || fail(400, 'Type the organization name.');
      if (b.senderName !== undefined) next.senderName = str(b.senderName, 60).replace(/[<>"\\\r\n]/g, '').trim() || fail(400, 'Type the sender name.');
      if (b.passMark !== undefined) next.passMark = [8, 9, 10].includes(b.passMark) ? b.passMark : fail(400, 'The pass mark can be 8, 9 or 10.');
      for (const [id, c] of Object.entries(b.tracks || {})) {
        if (!trackIds.includes(id)) fail(400, 'Unknown track.');
        const o = { ...(next.tracks[id] || {}) };
        if (c.order !== undefined) o.order = ['linear', 'open'].includes(c.order) ? c.order : fail(400, 'Unknown level order.');
        if (c.fastPass !== undefined) o.fastPass = !!c.fastPass;
        if (c.relaxed !== undefined) o.relaxed = !!c.relaxed;
        if (c.days !== undefined) o.days = Number.isInteger(c.days) && c.days >= 1 && c.days <= 365 ? c.days : fail(400, 'Days must be 1 to 365.');
        if (c.missions !== undefined) o.missions = tracks.missions.map((m) => m.id).filter((m) => Array.isArray(c.missions) && c.missions.includes(m));
        next.tracks[id] = o;
      }
      for (const [id, v] of Object.entries(b.videos || {})) {
        if (!MODULE_IDS.includes(id)) fail(400, 'Unknown level.');
        if (!v) { delete next.videos[id]; continue; }
        const good = (x) => typeof x === 'string' && x.length < 500 && /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(x);
        if (!good(v.url) || (v.captions && !good(v.captions)) || !(v.seconds >= 10 && v.seconds <= 1800)) fail(400, 'A video needs an https link and its length in seconds.');
        next.videos[id] = { url: v.url, captions: v.captions || '', seconds: Number(v.seconds) };
      }
      await store.setting('app', next); await log(user.email, 'settings.changed', 'course', b); return { settings: next };
    },
    'GET insights': async ({ user }) => {
      need(user, 'items');
      const [att, sv, users] = await Promise.all([store.find('attempts', { kind: 'boss' }), store.find('surveys'), store.find('users')]);
      const st = {}, done = att.filter((a) => a.submitted_at).sort((a, b) => (a.submitted_at < b.submitted_at ? -1 : 1)), first = new Map();
      done.forEach((a) => { if (!first.has(a.user_id)) first.set(a.user_id, a); a.questions.forEach((q, i) => { const r = (st[q.id] ||= { n: 0, ok: 0 }); r.n++; if (q.order[a.answers[i]] === item(q.id).a) r.ok++; }); });
      const f = [...first.values()], avg = (x) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
      return { items: bank.items.map((b) => ({ id: b.id, module: b.module, q: b.q, n: st[b.id]?.n || 0, ok: st[b.id]?.ok || 0 })), boss: { people: f.length, firstPass: f.filter((a) => a.passed).length, firstAvg: avg(f.map((a) => a.score)), attempts: done.length }, survey: { n: sv.length, avg: [0, 1, 2].map((i) => avg(sv.map((x) => x.answers[i]))), notes: sv.filter((x) => x.note).map((x) => x.note).slice(-20) }, active: users.filter((u) => u.status === 'active').length };
    },
    'GET audit': async ({ user }) => { need(user, 'audit'); return { events: await store.find('events', {}, { order: 'at', desc: true, limit: 500 }) }; },
    'POST export': async ({ user, body }) => { if (!can(user, 'people.all')) need(user, 'people.team'); await log(user.email, 'records.exported', str(body.what, 40)); return { ok: true }; },
  };

  async function handle({ method, route, query = {}, body = {}, token = null }) {
    try {
      const key = `${method} ${route}`;
      if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
      if (has(open, key)) { const { session, ...data } = await open[key]({ query, body, token }); return { status: 200, data, session }; }
      const user = await auth(token);
      if (!user) return { status: 401, data: { error: 'Please sign in.' } };
      if (!has(priv, key)) return { status: 404, data: { error: 'Not found.' } };
      return { status: 200, data: await priv[key]({ user, query, body, token }) };
    } catch (e) {
      if (e instanceof Fail) return { status: e.status, data: { error: e.message } };
      deps.onError?.(e); return { status: 500, data: { error: 'Something went wrong. Please try again.' } };
    }
  }
  return handle;
}

// App shell: sign-in, routes and learner pages.
import { esc, em, $, $$, stars, toast, busy, copy, dialog, fmtDate, shuffle } from './util.js';
import { LESSONS, MODULE_IDS, lessonDone, moduleDone, moduleXP, levelsDone, unlocked, bossUnlocked, totalXP, levelOf, starsFor, gameTotal } from './rules.js';
import { quinn } from './quinn.js';
import { playerHTML, initPlayer, initFile, stopPlayer } from './player.js';
import { gameIntro, gameResult, stopGame } from './games.js';
import { readHTML } from './reading.js';
import { adminPage } from './admin.js';

let ctx = null, X = null; // ctx = {api, demo}; X = data for the signed-in person
const L = 'ABCD';
const mod = (id) => X.course.modules.find((m) => m.id === id);
const may = (p) => X?.can.includes(p);
const G = () => X.state.progress;
const xpNow = () => totalXP(G(), X.state.boss);
const isOpen = (id) => unlocked(G(), id, X.track, may('preview'));
const complete = () => bossUnlocked(G()) && !!X.state.boss?.passed;
const main = () => $('#main');
const post = (r, b) => ctx.api('POST', r, b);
const shuffledOptions = (opts, cls, attr) => shuffle(opts.map((o, i) => [o, i])).map(([o, i], k) => `<button class="opt ${cls}" ${attr}="${i}"><span class="l">${L[k]}</span>${esc(o)}</button>`).join('');

/* Applies a server answer and celebrates what changed. */
function gain(res) {
  if (!res?.state) return;
  const b = { xp: xpNow(), done: MODULE_IDS.filter((id) => moduleDone(G()[id])), lv: levelOf(X.game.levels, xpNow()).idx };
  X.state = res.state;
  const xp = xpNow(), lv = levelOf(X.game.levels, xp);
  if (xp > b.xp) toast(`+${xp - b.xp} XP`);
  MODULE_IDS.filter((id) => moduleDone(G()[id]) && !b.done.includes(id)).forEach((id) => toast(`Badge unlocked: ${X.game.modules[id].badge.name}`, 'gold'));
  if (lv.idx > b.lv) toast(`Level up! You are now a ${lv.lv.name}`, 'gold');
  topBar();
}

function topBar(crumb) {
  const t = $('#top');
  if (!X) { t.innerHTML = `<a class="logo" href="#home"><img src="${ctx.icon || 'icon.svg'}" alt="" width="36" height="36">Quality Quest</a><div class="grow"></div>`; return; }
  if (crumb !== undefined) topBar.c = crumb;
  const xp = xpNow(), lv = levelOf(X.game.levels, xp), pct = lv.next ? ((xp - lv.lv.xp) / (lv.next.xp - lv.lv.xp)) * 100 : 100;
  const badges = levelsDone(G()) + (complete() ? 1 : 0), staff = may('people.team') || may('people.all');
  t.innerHTML = `<a class="logo" href="#home"><img src="${ctx.icon || 'icon.svg'}" alt="" width="36" height="36"><span>Quality Quest</span></a><nav class="crumbs" aria-label="You are here">${topBar.c || ''}</nav>
  ${staff ? `<a class="pill" href="#admin">${may('people.all') ? 'Admin' : 'My team'}</a>` : ''}
  <div class="xpbox"><div class="lvl">${esc(lv.lv.name)}<small>${xp} XP${lv.next ? ` · ${lv.next.xp - xp} to next` : ' · top level'}</small></div><div class="xpbar"><i style="width:${pct}%"></i></div><a class="pill gold" href="#badges" aria-label="${badges} of 10 badges">${em('🏅')} ${badges}/10</a></div>
  <button class="avatar" id="meBtn" aria-label="My account">${esc(X.user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase())}</button>`;
  $('#meBtn').onclick = account;
}
async function account() {
  if (ctx.local) return ctx.local.account(X);
  await dialog(`<h3>${esc(X.user.name)}</h3><p class="mini">${esc(X.user.email)}</p><p>${em(X.track.e)} <strong>${esc(X.track.name)}</strong> · ${esc(X.roles[X.user.role].name)}${X.user.team ? ' · ' + esc(X.user.team) : ''}</p>
  <details><summary>Change my password</summary><form id="pwf"><label>Current password<input type="password" name="old" autocomplete="current-password" required></label><label>New password (10 or more characters)<input type="password" name="password" minlength="10" autocomplete="new-password" required></label><button class="btn">Save</button></form></details>
  <div class="navbtns"><button class="btn sec" id="out">Sign out</button><button class="btn" data-close="">Close</button></div>`, { onOpen: (d) => {
    $('#pwf', d).onsubmit = (e) => { e.preventDefault(); busy(e.submitter, async () => { await post('password', Object.fromEntries(new FormData(e.target))); toast('Password changed'); d.close(); }); };
    $('#out', d).onclick = (e) => busy(e.target, async () => { await post('logout'); X = null; d.close(); location.hash = 'login'; render(); });
  } });
}

/* ---------- sign in and join ---------- */
const authCard = (inner) => `<div class="auth"><div class="auth-art">${quinn('wave')}<h1>Quality Quest</h1><p>Learn quality by playing. Three worlds, nine levels and one Boss.</p></div><div class="auth-form">${inner}</div></div>`;
function login() {
  main().innerHTML = authCard(`<h2>Sign in</h2><form id="lf"><label>Work email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="btn amber full">Sign in</button></form><p class="mini">New here? Open the link in your invitation. Forgot your password? Ask your training admin for a new link.</p>`);
  $('#lf').onsubmit = (e) => { e.preventDefault(); busy(e.submitter, async () => { await post('login', Object.fromEntries(new FormData(e.target))); await load(); go('home'); }); };
}
async function join(tok) {
  let i; try { i = await post('join-info', { token: tok }); } catch (e) { main().innerHTML = authCard(`<h2>This link does not work</h2><p>${esc(e.message)}</p><a class="btn" href="#login">Go to sign in</a>`); return; }
  const reset = i.kind === 'reset';
  main().innerHTML = authCard(`<h2>${reset ? 'Set a new password' : `Welcome to ${esc(i.orgName)}’s Quality Quest`}</h2>${reset ? '' : `<div class="trackcard">${em(i.track.e, 'big')}<div><strong>${esc(i.track.name)}</strong><br>${esc(i.track.promise)}</div></div>`}<form id="jf"><label>Email<input type="email" value="${esc(i.email)}" autocomplete="username" readonly></label>${reset ? '' : `<label>Your full name (it goes on your certificate)<input name="name" value="${esc(i.name)}" autocomplete="name" required></label>`}<label>Choose a password (10 or more characters)<input name="password" type="password" minlength="10" autocomplete="new-password" required></label><button class="btn amber full">${reset ? 'Save and sign in' : 'Start my quest'}</button></form>`);
  $('#jf').onsubmit = (e) => { e.preventDefault(); busy(e.submitter, async () => { await post('join', { token: tok, ...Object.fromEntries(new FormData(e.target)) }); await load(); go('home'); }); };
}

/* ---------- home ---------- */
const focusTag = (m) => { const mine = X.state.me.focus?.includes(m.id), lv = m.focus?.level; if (!mine && (!lv || lv === 'Meets target')) return ''; return `<span class="ftag ${mine ? 'mine' : lv === 'Priority' ? 'pri' : 'mod'}">${mine ? '★ Your focus' : 'Team focus'}</span>`; };
function node(id, nextId) {
  const m = mod(id), g = X.game.modules[id], p = G()[id] || {}, op = isOpen(id), dn = moduleDone(p), steps = LESSONS.filter((l) => lessonDone(p, l.k)).length;
  const inner = `<span class="orb">${op ? em(g.badge.e) : em('🔒')}${dn ? '<b class="tick">✓</b>' : ''}</span><span class="nn">Level ${m.num} · ${m.minutes} min</span><span class="nt">${esc(m.title)}</span>${focusTag(m)}<span class="st">${dn ? stars(p.play) : op ? (steps ? `${steps} of 5 steps done` : 'Ready to play') : 'Locked'}</span>`;
  return op ? `<a class="node ${id === nextId ? 'next' : ''} ${dn ? 'done' : ''}" href="#${id}">${inner}</a>` : `<div class="node locked" aria-label="Level ${m.num} locked. Finish level ${m.num - 1} first.">${inner}</div>`;
}
function home() {
  const p = G(), n = levelsDone(p), nextId = MODULE_IDS.find((id) => !moduleDone(p[id]) && isOpen(id)), t = X.track, boss = X.state.boss, first = X.user.name.split(' ')[0], started = Object.keys(p).length > 0;
  const cta = complete() ? '<a class="btn amber" href="#record">See my certificate →</a>' : nextId ? `<a class="btn amber" href="#${nextId}">${started ? `Continue: Level ${mod(nextId).num}` : 'Start Level 1'} →</a>` : '<a class="btn amber" href="#boss">Go to the Boss Level →</a>';
  const due = X.user.due_on && !complete() ? `<span>Finish by ${fmtDate(X.user.due_on)}</span>` : '';
  const colors = ['w1', 'w2', 'w3'];
  main().innerHTML = `<div class="wrap">
  <section class="hero"><div><p class="tag">${em(t.e)} ${esc(t.name)} track</p><h1>${started ? `Welcome back, ${esc(first)}!` : `Hi ${esc(first)}, ready to play?`}</h1><p>${esc(t.promise)}</p><div class="stats"><span>${n} of 9 levels done</span>${due}<span>${t.order === 'open' ? 'Play in any order' : 'One level at a time'}</span>${t.fastPass ? '<span>Fast Pass on</span>' : ''}</div><div class="navbtns start">${cta}${complete() ? '' : `<a class="btn ghost" href="#warmup">${X.state.me.focus ? 'Redo warm-up' : '2-minute warm-up'}</a>`}</div></div><div>${playerHTML(X.game.trailer)}</div></section>
  ${started ? '' : `<h2>How every level works</h2><div class="grid g5 mb">${X.game.phases.map((f, i) => `<div class="card tint phase">${em(f.e, 'big')}<h3>${i + 1}. ${esc(f.k)}</h3><div class="mini">${esc(f.d)}</div><strong>${f.k === 'Play' ? 'up to 90' : f.xp} XP</strong></div>`).join('')}</div>`}
  <h2 id="map">Your quest map</h2>
  ${X.game.worlds.map((w, i) => `<section class="world ${colors[i]}"><h3>${esc(w.name)}</h3><div class="trail">${w.modules.map((id) => node(id, nextId)).join('')}</div></section>`).join('')}
  <a class="bossnode ${bossUnlocked(p) ? '' : 'locked'}" href="#boss">${em(bossUnlocked(p) ? '🏰' : '🔒', 'big')}<div><h3>${esc(X.game.boss.name)}</h3><div>Answer 10 questions. Score ${X.passMark} or more to open the gate. Get new questions each time you try.</div>${boss ? `<strong class="goldt">Best: ${boss.best} of 10${boss.passed ? ' · Passed' : ''}</strong>` : ''}</div></a>
  ${X.missions.length ? `<h2>Bonus missions for the ${esc(t.name)} track</h2><div class="grid g3 mb">${X.missions.map((m) => `<a class="card mission" href="#${m.id}">${em(m.e, 'big')}<h3>${esc(m.name)}</h3><div class="mini">${esc(m.how)}</div><strong>${p[m.id]?.play ? stars(p[m.id].play) : 'Up to 60 XP'}</strong></a>`).join('')}</div>` : ''}
  ${X.course.tna.needs.length ? `<details class="card teamneeds"><summary><strong>Where our team needs the most practice</strong></summary><p class="mini">${esc(X.course.tna.source)}. The number is the share of colleagues who answered correctly.</p>${X.course.tna.needs.filter((q) => q.mod).map((q) => `<div class="needrow"><span>${esc(q.gap)} <a href="#${isOpen(q.mod) ? q.mod : 'home'}">Level ${mod(q.mod).num}</a></span><span class="bar"><i class="${q.level === 'Priority' ? 'pri' : ''}" style="width:${q.pct}%"></i></span><b>${q.pct.toFixed(1)}%</b></div>`).join('')}</details>` : ''}
  <h2 id="badges">Badge collection</h2><div class="badges">${X.course.modules.map((m) => { const b = X.game.modules[m.id].badge, d = moduleDone(p[m.id]); return `<div class="bdg ${d ? '' : 'off'}">${em(b.e, 'e')}<span class="n">${esc(b.name)}</span><div class="mini">${d ? 'Earned' : 'Level ' + m.num}</div></div>`; }).join('')}<div class="bdg ${complete() ? '' : 'off'}">${em('🏆', 'e')}<span class="n">Quality Hero</span><div class="mini">${complete() ? 'Earned' : 'Boss Level'}</div></div></div>
  <p class="mini gt"><a href="#record">My record</a> · ${ctx.local ? 'Your progress is saved in this browser only.' : 'Your progress is saved in your company account.'}</p>${foot()}</div>`;
  initPlayer(X.game.trailer);
}
const foot = () => `<footer class="docfoot"><strong>${esc(X.course.control.file)}</strong> · Owner: ${esc(X.course.control.owner)} · ${esc(X.course.control.status)}${X.course.confidentiality ? '<br>' + esc(X.course.confidentiality) : ''}</footer>`;

/* ---------- lessons ---------- */
function syllabus(m, k) {
  const p = G()[m.id] || {}, g = X.game.modules[m.id], sub = { watch: `Video · ${g.video.duration}`, read: 'Reading · 4 min', eli7: 'Story · 1 min', play: 'Game · ' + g.game.name, prove: 'Quick question' };
  return `<div class="mk">Level ${m.num}</div><h2>${esc(m.title)}</h2><div class="meta">${m.minutes} min · ${moduleXP(p)} of 160 XP</div>${focusTag(m)}
  <nav aria-label="Lessons">${LESSONS.map((x) => { const d = lessonDone(p, x.k); return `<a class="les ${d ? 'done' : ''} ${x.k === k ? 'on' : ''}" href="#${m.id}-${x.k}" ${x.k === k ? 'aria-current="step"' : ''}><span class="ic">${d ? '✓' : em(x.e)}</span><span class="tx">${esc(x.n)}<small>${esc(sub[x.k])}${d ? (p.fast && !p[x.k] && ['watch', 'read', 'eli7'].includes(x.k) ? ' · Fast Pass' : ' · done') : ''}</small></span></a>`; }).join('')}</nav>
  <div class="badgeprev ${moduleDone(p) ? '' : 'off'}">${em(g.badge.e, 'b')}<div><strong>${esc(g.badge.name)}</strong><br>${moduleDone(p) ? 'Badge earned!' : 'Finish all 5 to win this badge'}</div></div>`;
}
const reSyl = (m, k) => { const s = $('.syl'); if (s) s.innerHTML = syllabus(m, k); };
function lesson(m, k) {
  const i = MODULE_IDS.indexOf(m.id), g = X.game.modules[m.id], p = G()[m.id] || {}, idx = LESSONS.findIndex((x) => x.k === k);
  const prev = idx ? `#${m.id}-${LESSONS[idx - 1].k}` : '#home', next = idx < 4 ? `<a class="btn" id="nextL" href="#${m.id}-${LESSONS[idx + 1].k}">Next: ${esc(LESSONS[idx + 1].n)} →</a>` : '<a class="btn sec" href="#home">Quest map</a>';
  const canFast = X.track.fastPass && p.fast === undefined && !moduleDone(p) && ['watch', 'read', 'eli7'].some((x) => !p[x]);
  let b = '';
  if (k === 'watch') b = `<h1>${esc(g.video.title)}</h1>${canFast ? `<div class="card fast"><div><strong>Know this already?</strong> Answer 3 of 3 questions to skip Watch, Read and Explain. You get one try.</div><button class="btn amber" id="fastB">Use Fast Pass</button></div>` : ''}${playerHTML(g.video, { file: X.videos[m.id], script: may('blueprint') })}<p class="mini" id="wnote">${p.watch ? 'You finished this video. You can jump to any scene.' : 'Watch to the end to earn 20 XP. One question pops up on the way.'}</p>`;
  if (k === 'read') b = `<h1>${esc(m.title)}</h1><div class="card trackcard">${em(X.track.e, 'big')}<div><strong>For you, ${esc(X.track.name)}</strong><br>${esc(X.notes[i])}</div></div>${readHTML(m)}<div class="card tint center"><p><strong>Finished reading?</strong></p><button class="btn" id="done" ${p.read ? 'disabled' : ''}>${p.read ? '✓ Marked as read' : "I've read this (+20 XP)"}</button></div>`;
  if (k === 'eli7') b = `<h1>Explain it like I'm 7</h1><div class="story"><div>${em(g.eli7.e, 'huge')}</div><p>${esc(g.eli7.text)}</p></div><div class="card tint gt"><strong>Your turn:</strong> ${esc(m.reflect)}</div><div class="center"><button class="btn amber" id="done" ${p.eli7 ? 'disabled' : ''}>${p.eli7 ? '✓ Got it' : 'Got it! (+10 XP)'}</button></div>`;
  if (k === 'play') b = '<h1>Game time!</h1><div id="gamearea"></div>';
  if (k === 'prove') {
    const c = m.check, a = p.check, right = p.answer;
    b = `<h1>Prove it!</h1><div class="card"><div class="kicker">Quick question · your first answer counts</div><h2 class="q">${esc(c.q)}</h2><div id="chk">${a === undefined ? shuffledOptions(c.options, '', 'data-chk') : c.options.map((o, j) => `<div class="opt ${j === right ? 'right' : j === a ? 'wrong' : ''}"><span class="l">${j === right ? '✓' : j === a ? '✘' : ''}</span>${esc(o)}</div>`).join('')}</div>${a === undefined ? '' : `<div class="gfb ${p.checkOk ? 'ok' : 'mid'}">${p.checkOk ? '✔ Correct! +20 XP' : `Good try, +10 XP. The answer is: ${esc(c.options[right])}`}</div>`}</div>
    <div class="card tint outc"><h2>Tick what you can do now</h2><p class="mini">This is just for you to look back on. It does not change your score.</p>${m.outcomes.map((o, j) => `<label><input type="checkbox" data-out="${j}" ${p.outc?.[j] ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>`;
    if (moduleDone(p)) { const nx = MODULE_IDS.find((id) => !moduleDone(G()[id]) && isOpen(id)); b += `<div class="card hl center win">${quinn('jump')}<h2>Level ${m.num} complete!</h2><p>You earned the <strong>${esc(g.badge.name)}</strong> badge ${em(g.badge.e)}</p><a class="btn" href="#${nx || 'boss'}">${nx ? 'Go to Level ' + mod(nx).num : 'Go to the Boss Level'} →</a></div>`; }
    else b += `<div class="card center"><p class="m0">To finish this level, do: <strong>${LESSONS.filter((x) => !lessonDone(p, x.k)).map((x) => esc(x.n)).join(', ')}</strong></p></div>`;
  }
  main().innerHTML = `<div class="lesson-layout"><aside class="syl">${syllabus(m, k)}</aside><section class="stage"><div class="kicker">Lesson ${idx + 1} of 5</div>${b}<div class="navbtns"><a class="btn sec" href="${prev}">← Back</a>${next}</div></section></div>`;

  const on = $('.les.on'); if (on) on.parentElement.scrollLeft = on.offsetLeft - on.parentElement.offsetLeft - 40;
  if (k === 'watch') {
    const done = (coverage) => { if (!lessonDone({ watch: G()[m.id]?.watch }, 'watch')) busy(null, async () => { gain(await post('watch', { module: m.id, coverage })); reSyl(m, k); const w = $('#wnote'); if (w) w.textContent = 'Great watching! Next, read a little more.'; $('#nextL')?.classList.add('pulse'); }); };
    const begin = () => post('watch-start', { module: m.id }).catch(() => {});
    if (X.videos[m.id]) { $('#mp4').addEventListener('play', begin, { once: true }); initFile(done); } else initPlayer(g.video, { seen: !!p.watch, onStart: begin, onEnd: done });
    if (canFast) $('#fastB').onclick = (e) => busy(e.target, () => fastPass(m));
  }
  if (k === 'read' || k === 'eli7') $('#done').onclick = (e) => busy(e.target, async () => { gain(await post('lesson', { module: m.id, lesson: k })); lesson(m, k); $('#nextL').focus(); $('#nextL').classList.add('pulse'); });
  if (k === 'play') playArea(m.id, g.game, `<a class="btn amber" href="#${m.id}-prove">Next: Prove it →</a>`, 'Earn up to <strong>3 stars</strong> and <strong>90 XP</strong>. Play again as often as you like. Your best score counts.', () => reSyl(m, k));
  if (k === 'prove') {
    $$('[data-chk]').forEach((o) => (o.onclick = () => busy(o, async () => { gain(await post('check', { module: m.id, choice: +o.dataset.chk })); const y = scrollY; lesson(m, k); scrollTo(0, y); })));
    $$('[data-out]').forEach((o) => (o.onchange = () => busy(null, async () => { X.state = (await post('outcome', { module: m.id, i: +o.dataset.out, on: o.checked })).state; })));
  }
}
function playArea(id, g, next, xpText, after) {
  const area = $('#gamearea'), intro = () => gameIntro(area, g, { best: G()[id]?.play, relaxed: X.track.relaxed, xpText, onFinish: (score, total) => busy(null, async () => {
    const was = G()[id]?.play || 0, x0 = xpNow(); gain(await post('play', { module: id, score })); const st = starsFor(score, total);
    if (area.isConnected) gameResult(area, g, { st, score, total, newBest: st > was, xpGain: xpNow() - x0, onAgain: intro, next }); after?.();
  }) }); intro();
}
async function fastPass(m) {
  const paper = await post('fast-start', { module: m.id }); stopPlayer();
  main().innerHTML = `<div class="wrap narrow"><div class="kicker">Fast Pass · Level ${m.num}</div><h1>Show what you know</h1><p>Get 3 of 3 right to skip the lessons. You still play the game and answer Prove it.</p>${questions(paper)}<div class="navbtns"><a class="btn sec" href="#${m.id}-watch">← Back</a><button class="btn amber" id="send">Check my answers</button></div></div>`;
  wire(paper, 'fast-submit', (r) => { gain(r); main().innerHTML = `<div class="wrap narrow center">${quinn(r.passed ? 'jump' : 'wave')}<h1>${r.passed ? 'Fast Pass earned!' : `${r.score} of 3. Let’s learn this one together.`}</h1><p>${r.passed ? 'Watch, Read and Explain are done. Now play the game.' : 'Some facts may have changed. The lessons take about ten minutes.'}</p><a class="btn amber" href="#${m.id}-${r.passed ? 'play' : 'watch'}">${r.passed ? 'Play the game' : 'Start the video'} →</a></div>`; });
}
const questions = (paper) => paper.questions.map((q, i) => `<fieldset class="card"><legend><span class="dot">${i + 1}</span> ${esc(q.q)}</legend>${q.options.map((o, k) => `<label class="opt pickable"><input type="radio" name="q${i}" value="${k}"><span>${esc(o)}</span></label>`).join('')}</fieldset>`).join('');
function wire(paper, route, onDone) {
  $('#send').onclick = (e) => busy(e.target, async () => {
    const a = paper.questions.map((_, i) => $(`input[name=q${i}]:checked`)?.value), miss = a.findIndex((x) => x === undefined);
    if (miss >= 0) { toast(`Question ${miss + 1} still needs an answer`, 'bad'); $(`input[name=q${miss}]`).focus(); return; }
    onDone(await post(route, { id: paper.id, answers: a.map(Number) })); scrollTo(0, 0);
  });
}

/* ---------- warm-up, boss, missions, record ---------- */
function warmup() {
  const W = X.course.warmup;
  main().innerHTML = `<div class="wrap narrow"><div class="kicker">Warm-up · 7 questions · about 2 minutes</div><h1>Find your focus levels</h1><p>This is not a test. If you are not sure, pick your best guess. We mark the levels that will help you most.</p>${W.map((q, i) => `<fieldset class="card" id="w${i}"><legend><span class="dot">${i + 1}</span> ${esc(q.q)}</legend>${shuffle(q.options.map((o, k) => [o, k])).map(([o, k]) => `<label class="opt pickable"><input type="radio" name="q${i}" value="${k}"><span>${esc(o)}</span></label>`).join('')}</fieldset>`).join('')}<div class="navbtns"><a class="btn sec" href="#home">← Quest map</a><button class="btn amber" id="send">Show my focus levels</button></div></div>`;
  $('#send').onclick = (e) => busy(e.target, async () => {
    const a = W.map((_, i) => $(`input[name=q${i}]:checked`)?.value), miss = a.findIndex((x) => x === undefined);
    if (miss >= 0) { toast(`Question ${miss + 1} still needs an answer`, 'bad'); $(`input[name=q${miss}]`).focus(); return; }
    const r = await post('warmup', { answers: a.map(Number) }); X.state = r.state; const f = X.state.me.focus;
    main().innerHTML = `<div class="wrap narrow center">${quinn(f.length ? 'wave' : 'jump')}<h1>${f.length ? 'Here are your focus levels' : 'You know all seven!'}</h1><p>${f.length ? 'Give these levels extra attention. They have a star on your map.' : 'No focus levels. Every level still counts to finish the course.'}</p><div class="grid g2 left">${f.map((id) => `<div class="card tint m0"><strong>${em('★')} Level ${mod(id).num}</strong><br>${esc(mod(id).title)}</div>`).join('')}</div><p class="gt"><a class="btn amber" href="#home">Open my map →</a></p></div>`; scrollTo(0, 0);
  });
}
function boss() {
  const s = X.state.boss;
  if (!bossUnlocked(G()) && !may('preview')) { const left = MODULE_IDS.filter((id) => !moduleDone(G()[id])); main().innerHTML = locked('The Quality Gate is locked', `Finish ${left.length === 9 ? 'all nine levels' : 'these levels'} first${left.length < 9 ? ': ' + left.map((id) => mod(id).num).join(', ') : ''}.`); return; }
  if (s?.replay.length) { main().innerHTML = `<div class="wrap narrow center">${quinn('wave')}<h1>Almost there! You scored ${s.last} of 10.</h1><p>Replay ${s.replay.length === 1 ? 'this game' : 'these games'}, then come back for a new set of questions.</p><div class="grid g2 left">${s.replay.map((id) => `<a class="card mission" href="#${id}-play">${em(X.game.modules[id].game.e, 'big')}<h3>Level ${mod(id).num}: ${esc(X.game.modules[id].game.name)}</h3><div class="mini">${esc(mod(id).title)}</div></a>`).join('')}</div><p class="gt"><a class="btn sec" href="#home">Quest map</a></p></div>`; return; }
  main().innerHTML = `<div class="wrap narrow"><div class="gamebox bossbox">${em('🏰', 'huge')}<h1>${esc(X.game.boss.name)}</h1><p>Answer 10 questions, with no timer. Score ${X.passMark} or more to open the gate. Each right answer is worth 20 XP.</p>${s ? `<p class="gstat inline">Best: ${s.best} of 10${s.passed ? ' · Passed' : ''}</p>` : ''}<p><button class="btn amber" id="bstart">${s ? 'Try new questions' : 'Enter the gate'}</button></p></div></div>`;
  $('#bstart').onclick = (e) => busy(e.target, async () => {
    const paper = await post('boss-start');
    main().innerHTML = `<div class="wrap narrow"><h1>${em('🏰')} The Quality Gate</h1>${questions(paper)}<div class="navbtns"><a class="btn sec" href="#home">Finish later</a><button class="btn amber" id="send">Open the gate</button></div></div>`; scrollTo(0, 0);
    wire(paper, 'boss-submit', (r) => {
      gain(r); if (!r.passed) return boss();
      main().innerHTML = `<div class="wrap narrow"><div class="gamebox center">${quinn('jump')}<h1>The gate is open!</h1><p class="stars">${r.score} of 10</p><p>${complete() ? 'You are a <strong>Quality Hero</strong>. Your certificate is ready.' : 'Passed. Finish the levels that are still open to get your certificate.'}</p><p><a class="btn amber" href="#record">See my record →</a></p></div><h2 class="gt">Look back at your answers</h2>${r.review.map((q) => `<div class="card"><strong>${q.right ? '✔' : '✘'} ${esc(q.q)}</strong><p class="m0">${esc(q.answer)}. <span class="mini">${esc(q.why)}</span></p></div>`).join('')}</div>`;
    });
  });
}
function mission(m) {
  main().innerHTML = `<div class="wrap narrow"><div class="kicker">Bonus mission · World ${m.world}</div><h1>${esc(m.name)}</h1><div id="gamearea"></div><div class="navbtns"><a class="btn sec" href="#home">← Quest map</a></div></div>`;
  playArea(m.id, { ...m, type: 'scenario' }, '<a class="btn amber" href="#home">Back to the map →</a>', 'Earn up to <strong>3 stars</strong> and <strong>60 bonus XP</strong>. Missions are extra. They are not needed for your certificate.');
}
function record() {
  const b = X.state.boss, ok = complete(), xp = xpNow(), lv = levelOf(X.game.levels, xp).lv.name;
  const cert = !ok ? `<div class="card tint center">${quinn('wave')}<h2>Your certificate is waiting</h2><p>${levelsDone(G())} of 9 levels done${b ? ` · Boss best ${b.best} of 10` : ''}. Finish all nine levels and pass the Boss Level.</p><a class="btn amber" href="#home">Keep going →</a></div>` : `<section class="cert" aria-label="Certificate"><div class="cert-in"><img src="${ctx.icon || 'icon.svg'}" alt="" width="56" height="56"><p class="kicker">Certificate of completion</p><h1>${esc(X.user.name)}</h1><p>finished <strong>Quality Quest: Quality Management Systems Awareness</strong><br>ISO 9001:2026, all nine levels and the Boss Level</p><dl><div><dt>Score</dt><dd>${b.best} of 10</dd></div><div><dt>Date</dt><dd>${fmtDate(b.passedAt)}</dd></div><div><dt>Certificate no.</dt><dd>${esc(b.certNo)}</dd></div></dl><p class="mini">${ctx.local ? 'Recorded in this browser with a name typed by the learner. Not an official training record.' : `Issued by ${esc(X.orgName)} for internal awareness training (ISO 9001:2026 clauses 7.2 and 7.3).`} Course ${esc(X.course.control.code)}. This is not a professional auditor qualification.</p></div></section><div class="navbtns center noprint">${ctx.demo ? '' : '<button class="btn" id="print">Print or save as PDF</button>'}<button class="btn sec" id="cp">Copy record text</button></div>`;
  const svy = ok && !ctx.local && !X.survey ? `<form class="card noprint" id="svy"><h2>One last minute: how was it?</h2>${['I enjoyed it', 'It was easy to understand', 'I can use it in my work'].map((q, i) => `<fieldset class="rate"><legend>${q}</legend>${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="s${i}" value="${n}" required><span aria-hidden="true">★</span><span class="vh">${n} of 5</span></label>`).join('')}</fieldset>`).join('')}<label>What should we change? (optional)<textarea name="note" rows="2" maxlength="500"></textarea></label><button class="btn">Send feedback</button></form>` : '';
  main().innerHTML = `<div class="wrap narrow"><h1 class="noprint">My record</h1>${cert}${svy}<div class="card noprint"><h2>Progress</h2><table class="tbl"><thead><tr><th>Level</th><th>Status</th><th>Game</th></tr></thead><tbody>${X.course.modules.map((m) => { const p = G()[m.id] || {}; return `<tr><td>${m.num}. ${esc(m.title)}</td><td>${moduleDone(p) ? 'Done' : LESSONS.filter((l) => lessonDone(p, l.k)).length + ' of 5'}</td><td>${p.play ? stars(p.play) : ''}</td></tr>`; }).join('')}</tbody></table><p class="m0">${xp} XP · ${esc(lv)}</p></div></div>`;
  if ($('#print')) $('#print').onclick = () => print();
  if ($('#cp')) $('#cp').onclick = (e) => copy(`TRAINING COMPLETION RECORD\nCourse: Quality Quest, Quality Management Systems Awareness (ISO 9001:2026)\nCourse document: ${X.course.control.file}\nName: ${X.user.name}${ctx.local ? '\nSelf-recorded in a browser, not an official training record' : '\nEmail: ' + X.user.email}\nTeam: ${X.user.team || '-'}\nLevels completed: 9 of 9\nBoss Level: ${b.best}/10 (PASS)\nDate: ${fmtDate(b.passedAt)}\nCertificate no.: ${b.certNo}`, e.target);
  if ($('#svy')) $('#svy').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target); busy(e.submitter, async () => { await post('survey', { answers: [0, 1, 2].map((i) => +f.get('s' + i)), note: f.get('note') }); X.survey = true; toast('Thank you!', 'gold'); e.target.remove(); }); };
}
const locked = (h, p) => `<div class="wrap narrow center lockmsg">${em('🔒', 'huge')}<h1>${esc(h)}</h1><p>${esc(p)}</p><a class="btn" href="#home">Back to the quest map</a></div>`;

/* ---------- routes ---------- */
const go = (h) => { if (location.hash.slice(1) === h) render(); else location.hash = h; };
export async function load() { X = await ctx.api('GET', 'me'); return X; }
let lastView = '';
async function render() {
  stopPlayer(); stopGame();
  const id = location.hash.slice(1) || 'home', map = '<a href="#home">Quest map</a>';
  document.body.classList.toggle('plain', !X);
  if (id.startsWith('join-')) { X = null; topBar(); document.body.classList.add('plain'); await join(id.slice(5)); return; }
  if (!X) { topBar(); login(); return; }
  if (id === 'login') { go('home'); return; }
  const [a, k0] = id.split('-'), m = MODULE_IDS.includes(a) && mod(a);
  let title = 'Quest map';
  if (m) {
    topBar(`${map} › Level ${m.num}`); title = `Level ${m.num}`;
    if (!isOpen(m.id)) main().innerHTML = locked(`Level ${m.num} is locked`, `Finish Level ${m.num - 1} first to unlock it.`);
    else { const k = LESSONS.some((x) => x.k === k0) ? k0 : (LESSONS.find((x) => !lessonDone(G()[m.id], x.k)) || LESSONS[0]).k; topBar(`${map} › Level ${m.num} › ${esc(LESSONS.find((x) => x.k === k).n)}`); lesson(m, k); }
  } else if (X.missions.some((x) => x.id === a)) { topBar(`${map} › Bonus mission`); mission(X.missions.find((x) => x.id === a)); title = 'Bonus mission'; }
  else if (a === 'boss') { topBar(`${map} › Boss Level`); boss(); title = 'Boss Level'; }
  else if (a === 'warmup') { topBar(`${map} › Warm-up`); warmup(); title = 'Warm-up'; }
  else if (a === 'record') { topBar(`${map} › My record`); record(); title = 'My record'; }
  else if (a === 'admin' && (may('people.team') || may('people.all'))) { topBar(`${map} › Admin`); title = 'Admin'; await busy(null, () => adminPage(main(), k0, { X, api: ctx.api, demo: ctx.demo, reload: load })); }
  else { topBar(''); home(); if (a === 'badges') { $('#badges').scrollIntoView(); return; } }
  document.title = `${title} · Quality Quest`;
  if (lastView !== id) scrollTo(0, 0); lastView = id;
}
export async function start(c) {
  ctx = c; window.addEventListener('hashchange', render);
  try { if (!location.hash.startsWith('#join-')) await load(); } catch (e) { if (e.status !== 401) toast(e.message, 'bad'); X = null; }
  await render();
  return { reload: async () => { X = null; await load(); lastView = ''; go('home'); } };
}

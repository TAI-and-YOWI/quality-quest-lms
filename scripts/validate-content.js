// Stops the build when content is broken. Run after every content edit: npm run validate
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { loadContent } from '../server/node.js';
import { MODULE_IDS } from '../public/js/rules.js';
const { course, game, bank, tracks } = loadContent(), errors = [];
const ok = (c, m) => { if (!c) errors.push(m); };
const idx = (a, list, m) => ok(Number.isInteger(a) && a >= 0 && a < list.length, m);
ok(course.modules.map((m) => m.id).join() === MODULE_IDS.join(), 'course.json: modules must be m1 to m9 in order');
for (const m of course.modules) {
  idx(m.check.a, m.check.options, `${m.id}: quick check answer`);
  const g = game.modules[m.id]; ok(g, `${m.id}: missing in game.json`); if (!g) continue;
  const v = g.video; idx(v.stop.a, v.stop.options, `${m.id}: video question answer`); ok(v.stop.after < v.scenes.length - 1, `${m.id}: video question must come before the last scene`);
  v.scenes.forEach((s, i) => ok(s.n && s.os && s.v && /^\d:[0-5]\d$/.test(s.t), `${m.id} scene ${i + 1}: needs t, v, n, os`));
  const G = g.game;
  if (G.type === 'thisorthat') G.rounds.forEach((r, i) => ok(r[r.ok], `${m.id} round ${i + 1}`));
  if (G.type === 'sort') G.items.forEach((x) => ok(G.bins.includes(x[1]), `${m.id}: bin "${x[1]}"`));
  if (G.type === 'pick') G.items.forEach((x) => ok(G.options.includes(x[1]), `${m.id}: option "${x[1]}"`));
  if (G.type === 'scenario') G.steps.forEach((s, i) => ok(s.c.filter((c) => c[1] === 2).length === 1, `${m.id} situation ${i + 1}: needs one best answer`));
}
tracks.missions.forEach((x) => x.steps.forEach((s, i) => ok(s.c.filter((c) => c[1] === 2).length === 1, `${x.id} situation ${i + 1}: needs one best answer`)));
for (const t of tracks.tracks) ok(tracks.notes[t.id]?.length === 9, `track ${t.id}: needs 9 notes`);
course.warmup.forEach((q, i) => idx(q.a, q.options, `warm-up ${i + 1}`));
bank.slots.forEach((s) => ok(bank.items.filter((b) => b.slot === s).length >= 3, `bank slot ${s}: needs 3 or more items`));
ok(bank.slots.length === 10, 'bank: needs 10 slots'); ok(new Set(bank.items.map((b) => b.id)).size === bank.items.length, 'bank: ids must be unique');
MODULE_IDS.forEach((m) => ok(bank.items.filter((b) => b.module === m).length >= 3, `bank: ${m} needs 3 items for the Fast Pass`));
bank.items.forEach((b) => { idx(b.a, b.options, `bank ${b.id}: answer`); ok(b.options.length === 4, `bank ${b.id}: 4 options`); });
const longest = bank.items.filter((b) => b.options.every((o, i) => i === b.a || o.length < b.options[b.a].length)).length;
ok(longest / bank.items.length <= 0.35, `bank: the right answer is the longest option in ${longest} of ${bank.items.length} items, which gives it away`);
// The answer keys must never reach the public folder.
const walk = (d, skip) => readdirSync(d).map((f) => `${d}/${f}`).filter((f) => !skip?.test(f)).flatMap((f) => (statSync(f).isDirectory() ? walk(f, skip) : [f]));
const pub = new URL('../public', import.meta.url).pathname;
for (const f of walk(pub)) { const t = readFileSync(f, 'utf8'); ok(!bank.items.some((b) => t.includes(b.q)), `answer bank text found in public file ${f}`); }
// Nothing private may sit in a file that git would publish.
const keep = new Set([...bank.items.map((b) => b.q), ...course.tna.stats.map((x) => x[1]), course.modules[0].check.q]);
const tracked = walk(new URL('..', import.meta.url).pathname.replace(/\/$/, ''), /node_modules|\.git$|content\/private$|demo-dist|\.data/).filter((f) => /\.(js|json|md|py|sql|html|css|yml)$/.test(f));
for (const f of tracked) { const t = readFileSync(f, 'utf8'); for (const k of keep) ok(!t.includes(k), `private text found in ${f}`); }
if (errors.length) { console.error('Content problems:\n- ' + errors.join('\n- ')); process.exit(1); }
console.log(`Content OK: 9 levels, ${Object.values(game.modules).reduce((a, m) => a + m.video.scenes.length, 0) + game.trailer.scenes.length} video scenes, ${bank.items.length} test items, ${tracks.tracks.length} tracks, ${tracks.missions.length} missions`);

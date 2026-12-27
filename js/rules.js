// Shared by the server and the browser: progress, XP and unlock rules (SRS section 6).
export const LESSONS = [
  { k: 'watch', n: 'Watch', e: '🎬', xp: 20 },
  { k: 'read', n: 'Read', e: '📖', xp: 20 },
  { k: 'eli7', n: "Explain like I'm 7", e: '🧸', xp: 10 },
  { k: 'play', n: 'Play', e: '🎮', xp: 90 },
  { k: 'prove', n: 'Prove it', e: '✅', xp: 20 },
];
export const MODULE_IDS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'];
const FAST = ['watch', 'read', 'eli7']; // a Fast Pass credits these three; Play and Prove it stay required

export function lessonDone(p = {}, k) {
  if (FAST.includes(k)) return !!p[k] || !!p.fast;
  if (k === 'play') return (p.play || 0) > 0;
  return p.check !== undefined && p.check !== null;
}
export const moduleDone = (p = {}) => LESSONS.every((l) => lessonDone(p, l.k));
export function moduleXP(p = {}) {
  let x = 0;
  for (const k of FAST) if (lessonDone(p, k)) x += LESSONS.find((l) => l.k === k).xp;
  x += (p.play || 0) * 30;
  if (lessonDone(p, 'prove')) x += p.checkOk ? 20 : 10;
  return x;
}
export const isDone = (progress, id) => moduleDone(progress[id]);
export const levelsDone = (progress) => MODULE_IDS.filter((id) => isDone(progress, id)).length;
export function unlocked(progress, id, track, preview = false) {
  if (preview || track?.order === 'open') return true;
  const i = MODULE_IDS.indexOf(id);
  return i === 0 || (i > 0 && isDone(progress, MODULE_IDS[i - 1]));
}
export const bossUnlocked = (progress) => levelsDone(progress) === MODULE_IDS.length;
export function totalXP(progress, boss) {
  let x = MODULE_IDS.reduce((a, id) => a + moduleXP(progress[id]), 0);
  for (const id of ['x1', 'x2', 'x3']) x += (progress[id]?.play || 0) * 20; // bonus missions, up to 60 each
  return x + (boss?.best || 0) * 20;
}
export function levelOf(levels, xp) {
  let i = 0;
  levels.forEach((l, k) => { if (xp >= l.xp) i = k; });
  return { idx: i, lv: levels[i], next: levels[i + 1] || null };
}
export const starsFor = (score, total) => { const r = total ? score / total : 0; return r >= 0.9 ? 3 : r >= 0.6 ? 2 : 1; };
export function gameTotal(g) {
  switch (g.type) {
    case 'thisorthat': return g.rounds.length;
    case 'match': return g.pairs.length;
    case 'sequence': return g.steps.length;
    case 'scenario': return g.steps.length * 2;
    default: return g.items.length;
  }
}
export const sceneSeconds = (s) => Math.max(4.5, s.n.split(/\s+/).length / 2.6);
export const videoSeconds = (v) => v.scenes.reduce((a, s) => a + sceneSeconds(s), 0);

// Suggests an experience label from the hire date. A person always makes the final choice.
export function suggestTrack(hiredOn, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hiredOn || '')) return null;
  const months = (today - new Date(hiredOn + 'T00:00:00Z')) / (864e5 * 30.44);
  return months < 6 ? 'newbie' : months < 24 ? 'novice' : months < 60 ? 'experienced' : 'tenured';
}

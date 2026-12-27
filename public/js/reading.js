// Reading pages: sections plus the picture blocks of each level.
import { esc } from './util.js';
const sec = (s) => `<div class="card"><h3>${esc(s.h)}</h3>${s.p ? `<p class="m0">${esc(s.p)}</p>` : ''}${s.list ? `<ul class="clean">${s.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>`;
const tile = (n, k, d, hot) => `<div class="card tint tile ${hot ? 'hl' : ''}"><span class="dot ${hot ? 'dark' : ''}">${n}</span><h4>${esc(k)}</h4><div>${esc(d)}</div></div>`;
function special(m) {
  let h = '';
  if (m.principles) h += `<div class="grid g2 mb">${m.principles.map((p, i) => `<div class="card tint m0"><div class="row mid"><span class="dot">${i + 1}</span><h3 class="m0">${esc(p.n)}</h3></div><p>${esc(p.d)}</p><div class="forme">For me: ${esc(p.me)}</div></div>`).join('')}</div>`;
  if (m.process) { const sub = ['Supplier, other team', 'Materials, info, decisions', 'The work we do', 'Products, services, decisions', 'Customer or next process']; h += `<div class="card"><h3>The parts of a process</h3><div class="flow">${m.process.map((x, i) => `<div><b>${esc(x)}</b><small>${sub[i]}</small></div>`).join('')}</div><p class="note">▲ Checkpoints along the way monitor and measure performance</p></div>`; }
  if (m.pdca) h += `<div class="card"><h3>Plan-Do-Check-Act, with leadership in the middle</h3><div class="grid g4">${m.pdca.map((q, i) => `<div class="pd p${i}"><h3>${q.k}</h3><strong>${esc(q.c)}</strong><div>${esc(q.d)}</div></div>`).join('')}</div></div>`;
  if (m.awareness) h += `<div class="card"><h3>Clause 7.3: everyone must be aware of…</h3><div class="grid g5">${m.awareness.map((a, i) => tile('abcde'[i], a.k, a.d, i === 4)).join('')}</div></div>`;
  if (m.ncSteps) h += `<div class="card"><h3>Six steps when you find a nonconformity</h3><div class="grid g3">${m.ncSteps.map((s, i) => tile(i + 1, s.k, s.d, i < 2)).join('')}</div><p class="note">Your part: steps 1 and 2, every time.</p></div>`;
  if (m.fiveWhys) h += `<div class="card"><h3>Example: the 5 Whys</h3>${m.fiveWhys.map((w, i) => `<div class="why ${i === 4 ? 'root' : ''}" style="margin-left:${i * 2.2}%">${esc(w)}</div>`).join('')}</div>`;
  if (m.wastes) h += `<div class="card"><h3>The eight wastes: DOWNTIME</h3><div class="grid g4">${m.wastes.map((w) => `<div class="card tint waste tile"><div class="k">${w.k}</div><strong>${esc(w.n)}</strong><div>${esc(w.d)}</div></div>`).join('')}</div></div>`;
  if (m.tools) h += `<div class="card"><h3>Improvement tools everyone can use</h3>${m.tools.map((t) => `<div class="row"><span class="dot wide">${esc(t.k)}</span><div>${esc(t.d)}</div></div>`).join('')}</div>`;
  if (m.audits) h += `<div class="grid g3 mb">${m.audits.map((a, i) => `<div class="pd a${i}"><h3>${esc(a.k)}</h3><strong class="goldt">${esc(a.n)}</strong><div>${esc(a.d)}</div></div>`).join('')}</div>`;
  return h;
}
const bust = (m) => (!m.bust ? '' : `<div class="card bust"><div class="kicker red">Myth buster${m.bust[0].seen ? ' · from our assessment' : ''}</div><h3>What ${m.bust[0].seen ? 'colleagues mixed' : 'people often mix'} up, and the truth</h3>${m.bust.map((b) => `<div class="bustrow"><div class="bw"><span class="tagx">✘ Myth</span> ${esc(b.wrong)}${b.seen ? `<div class="mini">${esc(b.seen)}</div>` : ''}</div><div class="bt"><span class="tagok">✔ Truth</span> ${esc(b.truth)}</div></div>`).join('')}</div>`);
export function readHTML(m) {
  const s = m.sections.map(sec);
  return `<div class="objbox"><h3>In this level you will learn to…</h3><ul>${m.objectives.map((o) => `<li>${esc(o)}</li>`).join('')}</ul></div>${bust(m)}` + (m.principles || m.audits ? s.join('') + special(m) : m.awareness ? special(m) + s.join('') : s[0] + special(m) + s.slice(1).join(''));
}

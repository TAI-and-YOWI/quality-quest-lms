// The six game engines (SRS 5.6 and 5.7). finish(score, total) reports the result.
import { esc, em, $, $$, shuffle, stars } from './util.js';
import { quinn } from './quinn.js';
let timer = null, token = 0;
export function stopGame() { clearInterval(timer); timer = null; token++; }
const fb = (kind, text) => `<div class="gfb ${kind}" role="status">${text}</div>`;

export function gameIntro(area, g, { best, relaxed, xpText, onFinish }) {
  stopGame();
  area.innerHTML = `<div class="gamebox intro"><div class="gi-q">${quinn('wave')}</div><div><h2>${em(g.e)} ${esc(g.name)}</h2>${best ? `<p class="gstat inline">Best: ${stars(best)}</p>` : ''}<p class="how">${esc(g.how)}</p><p class="how">${xpText}</p>
  ${g.type === 'mythfact' ? `<label class="toggle"><input type="checkbox" id="relaxed" ${relaxed ? 'checked' : ''}> Relaxed mode (no timer)</label>` : ''}<p><button class="btn amber" id="gstart">▶ Start game</button></p></div></div>`;
  $('#gstart', area).onclick = () => run(area, g, $('#relaxed', area)?.checked, (score, total) => { stopGame(); onFinish(score, total); });
}
export function gameResult(area, g, { st, score, total, newBest, xpGain, onAgain, next }) {
  const msg = st === 3 ? "Amazing! You're a natural." : st === 2 ? 'Great job! Play again for 3 stars?' : 'Good try! Every play makes you stronger.';
  area.innerHTML = `<div class="gamebox"><div class="result">${quinn(st === 3 ? 'jump' : 'wave')}<h2>${msg}</h2><div class="stars">${stars(st)}</div><p>Score: ${score} of ${total}</p>${newBest ? `<div class="xp">New best!${xpGain ? ` +${xpGain} XP` : ''}</div>` : ''}<div class="navbtns center"><button class="btn ghost" id="gagain">↺ Play again</button>${next}</div></div></div>`;
  $('#gagain', area).onclick = onAgain; $('h2', area).setAttribute('tabindex', '-1'); $('h2', area).focus();
}
function run(area, g, relaxed, finish) {
  const my = ++token, live = () => my === token;
  area.innerHTML = `<div class="gamebox"><div class="ghead"><h3>${em(g.e)} ${esc(g.name)}</h3><span class="gstat" id="gstat"></span></div><div id="gbody"></div></div>`;
  const stat = (t) => ($('#gstat', area).textContent = t), body = (h) => ($('#gbody', area).innerHTML = h);
  const next = (label, fn) => { const b = document.createElement('button'); b.className = 'btn amber'; b.textContent = label; b.onclick = fn; $('#gfb', area).append(b); b.focus(); };

  if (g.type === 'thisorthat') {
    let i = 0, sc = 0;
    const round = () => {
      const r = g.rounds[i]; stat(`Round ${i + 1} of ${g.rounds.length} · ${sc} correct`);
      body(`<h3>Which one shows quality?</h3><div class="tot">${shuffle(['a', 'b']).map((k) => `<button class="choice" data-c="${k}">${esc(r[k])}</button>`).join('')}</div><div id="gfb"></div>`);
      $$('.choice', area).forEach((b) => (b.onclick = () => {
        const ok = b.dataset.c === r.ok; sc += ok;
        $$('.choice', area).forEach((x) => { x.disabled = true; if (x.dataset.c === r.ok) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); });
        $('#gfb', area).innerHTML = fb(ok ? 'ok' : 'no', (ok ? '✔ Correct! ' : '✘ Not this time. ') + esc(r.why)); i++;
        next(i < g.rounds.length ? 'Next round →' : 'See results', () => (i < g.rounds.length ? round() : finish(sc, g.rounds.length)));
      }));
    }; round();
  }
  if (g.type === 'mythfact') {
    const items = shuffle(g.items); let k = 0, sc = 0, left = g.seconds;
    stat(relaxed ? 'Relaxed mode' : left + ' s');
    if (!relaxed) timer = setInterval(() => { left--; stat(`${left} s · ${sc} correct`); const t = $('#tbar', area); if (t) t.style.width = (left / g.seconds) * 100 + '%'; if (left <= 0) finish(sc, items.length); }, 1000);
    const card = () => {
      const it = items[k];
      body(`${relaxed ? '' : `<div class="timer"><i id="tbar" style="width:${(left / g.seconds) * 100}%"></i></div>`}<p class="how">Statement ${k + 1} of ${items.length}</p><div class="cardq">${esc(it.s)}</div><div class="tot short"><button class="choice" data-f="0">${em('🙅')} Myth</button><button class="choice" data-f="1">${em('👍')} Fact</button></div><div id="gfb"></div>`);
      $$('.choice', area).forEach((b) => (b.onclick = () => {
        const ok = (b.dataset.f === '1') === it.fact; sc += ok; $$('.choice', area).forEach((x) => (x.disabled = true)); b.classList.add(ok ? 'right' : 'wrong');
        $('#gfb', area).innerHTML = fb(ok ? 'ok' : 'no', `${ok ? '✔' : '✘'} ${it.fact ? 'Fact.' : 'Myth.'} ${esc(it.why)}`);
        const go = () => { if (!live()) return; k++; k < items.length ? card() : finish(sc, items.length); };
        relaxed ? next(k < items.length - 1 ? 'Next →' : 'See results', go) : setTimeout(go, 1700);
      }));
    }; card();
  }
  if (g.type === 'match') {
    const map = Object.fromEntries(g.pairs), n = g.pairs.length; let sel = null, miss = 0, got = 0;
    stat(`0 of ${n} matched`);
    body(`<div class="matchgrid"><div>${shuffle(Object.keys(map)).map((x) => `<button class="mt" data-l="${esc(x)}" aria-pressed="false"><strong>${esc(x)}</strong></button>`).join('')}</div><div>${shuffle(Object.values(map)).map((x) => `<button class="mt" data-r="${esc(x)}">${esc(x)}</button>`).join('')}</div></div><div id="gfb"></div>`);
    $$('[data-l]', area).forEach((b) => (b.onclick = () => { $$('[data-l]', area).forEach((x) => { x.classList.remove('sel'); x.setAttribute('aria-pressed', 'false'); }); b.classList.add('sel'); b.setAttribute('aria-pressed', 'true'); sel = b; }));
    $$('[data-r]', area).forEach((b) => (b.onclick = () => {
      if (!sel) { $('#gfb', area).innerHTML = fb('mid', 'Tap a principle on the left first.'); return; }
      if (map[sel.dataset.l] === b.dataset.r) { [sel, b].forEach((x) => { x.classList.remove('sel'); x.classList.add('done'); x.disabled = true; }); $('#gfb', area).innerHTML = fb('ok', `✔ ${esc(sel.dataset.l)}: ${esc(b.dataset.r)}`); sel = null; got++; }
      else { miss++; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); $('#gfb', area).innerHTML = fb('no', '✘ Not a match. Try another one.'); }
      stat(`${got} of ${n} matched · ${miss} oops`); if (got === n) setTimeout(() => live() && finish(Math.max(0, n - miss), n), 900);
    }));
  }
  if (g.type === 'sort' || g.type === 'pick') {
    const its = shuffle(g.items), bins = g.bins || g.options; let j = 0, sc = 0;
    const card = () => {
      const it = its[j]; stat(`Card ${j + 1} of ${its.length} · ${sc} correct`);
      body(`<div class="cardq">${esc(it[0])}</div><div class="bins ${bins.length > 4 ? 'many' : 'n' + bins.length}">${bins.map((b) => `<button data-b="${esc(b)}">${esc(b)}</button>`).join('')}</div><div id="gfb"></div>`);
      $$('[data-b]', area).forEach((b) => (b.onclick = () => {
        const ok = b.dataset.b === it[1]; sc += ok; $$('[data-b]', area).forEach((x) => { x.disabled = true; x.classList.add(x.dataset.b === it[1] ? 'yes' : 'dim'); });
        $('#gfb', area).innerHTML = fb(ok ? 'ok' : 'no', `${ok ? '✔ Yes!' : '✘ Not quite.'} It belongs in: ${esc(it[1])}`); j++;
        next(j < its.length ? 'Next card →' : 'See results', () => (j < its.length ? card() : finish(sc, its.length)));
      }));
    }; card();
  }
  if (g.type === 'sequence') {
    const n = g.steps.length, pool = shuffle(g.steps); let pos = 0, miss = 0;
    const placed = () => `<ol class="seqdone">${g.steps.slice(0, pos).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
    const draw = () => {
      stat(`Step ${Math.min(pos + 1, n)} of ${n} · ${miss} oops`);
      body(`${placed()}${pos < n ? '<h3>What comes next?</h3>' : ''}${pool.filter((s) => g.steps.indexOf(s) >= pos).map((s) => `<button class="choice" data-s="${esc(s)}">${esc(s)}</button>`).join('')}<div id="gfb"></div>`);
      $$('[data-s]', area).forEach((b) => (b.onclick = () => {
        if (b.dataset.s === g.steps[pos]) { pos++; draw(); if (pos === n) setTimeout(() => live() && finish(Math.max(0, n - miss), n), 1000); }
        else { miss++; b.classList.add('wrong'); stat(`Step ${pos + 1} of ${n} · ${miss} oops`); $('#gfb', area).innerHTML = fb('no', '✘ Not yet. Which step comes before that one?'); setTimeout(() => b.classList.remove('wrong'), 600); }
      }));
    }; draw();
  }
  if (g.type === 'scenario' || !g.type) {
    let n = 0, pts = 0;
    const step = () => {
      const s = g.steps[n]; stat(`Situation ${n + 1} of ${g.steps.length} · ${pts} points`);
      body(`<div class="cardq left">${esc(s.s)}</div>${shuffle(s.c.map((_, i) => i)).map((i) => `<button class="choice" data-i="${i}">${esc(s.c[i][0])}</button>`).join('')}<div id="gfb"></div>`);
      $$('[data-i]', area).forEach((b) => (b.onclick = () => {
        const c = s.c[+b.dataset.i]; pts += c[1];
        $$('[data-i]', area).forEach((x) => { x.disabled = true; if (s.c[+x.dataset.i][1] === 2) x.classList.add('right'); }); if (c[1] < 2) b.classList.add(c[1] ? 'part' : 'wrong');
        $('#gfb', area).innerHTML = fb(c[1] === 2 ? 'ok' : c[1] ? 'mid' : 'no', `${c[1] === 2 ? '⭐ Best choice!' : c[1] ? '🙂 Almost.' : '✘ Hmm.'} ${esc(c[2])}`); n++;
        next(n < g.steps.length ? 'Next situation →' : 'See results', () => (n < g.steps.length ? step() : finish(pts, g.steps.length * 2)));
      }));
    }; step();
  }
}

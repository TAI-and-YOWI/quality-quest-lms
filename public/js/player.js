// Storyboard video player: Quinn acts out each scene with voice and captions.
// First viewing cannot be skipped ahead (NC-01). A finished MP4 can replace it per level in Course settings.
import { esc, em, $, $$ } from './util.js';
import { quinn } from './quinn.js';
import { sceneSeconds } from './rules.js';
let P = null;
const speech = () => ('speechSynthesis' in window ? window.speechSynthesis : null);
export function stopPlayer() { if (!P) return; clearTimeout(P.timer); clearTimeout(P.guard); cancelAnimationFrame(P.raf); speech()?.cancel(); P = null; }
const pref = (k, d) => { try { return JSON.parse(localStorage.getItem('qq.' + k)) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem('qq.' + k, JSON.stringify(v)); } catch { /* private mode */ } };

export function playerHTML(v, { file, script } = {}) {
  const t = `<details class="script"><summary>Read the words instead (transcript)</summary><div class="scrollx"><table><thead><tr><th>Time</th>${script ? '<th>Picture</th>' : ''}<th>Quinn says</th><th>On screen</th></tr></thead><tbody>${v.scenes.map((s) => `<tr><td>${s.t}</td>${script ? `<td>${esc(s.v)}</td>` : ''}<td>${esc(s.n)}</td><td><strong>${esc(s.os)}</strong></td></tr>`).join('')}</tbody></table></div></details>`;
  if (file) return `<div class="player"><video id="mp4" controls playsinline preload="metadata" crossorigin="anonymous" src="${esc(file.url)}">${file.captions ? `<track kind="captions" srclang="en" label="English" src="${esc(file.captions)}" default>` : ''}</video></div>${t}`;
  return `<div class="player" id="player"><div class="screen" id="pscreen"></div><div class="cap" id="pcap"></div>
  <div class="ctrl"><button id="pplay" aria-label="Play">▶</button><button id="pprev" aria-label="Previous scene">⏮</button><button id="pnext" aria-label="Next scene">⏭</button>
  <div class="segs">${v.scenes.map((_, i) => `<i data-seg="${i}"><b></b></i>`).join('')}</div>
  <button id="pspeed" aria-label="Speed">1×</button><button id="pvoice" aria-label="Quinn's voice" aria-pressed="true">${em('🔊')}</button><button id="pcc" aria-label="Captions" aria-pressed="true">CC</button></div>
  <button class="bigplay" id="pbig" aria-label="Play video"><span>▶</span></button></div>${t}`;
}
export function initFile(onEnd) { // produced MP4: counts real played time
  const el = $('#mp4'); let sent = false; if (!el) return;
  el.addEventListener('timeupdate', () => { let s = 0; for (let i = 0; i < el.played.length; i++) s += el.played.end(i) - el.played.start(i); if (!sent && el.duration && s / el.duration >= 0.9) { sent = true; onEnd(s / el.duration); } });
}
export function initPlayer(v, { seen = true, onStart, onEnd } = {}) {
  stopPlayer();
  const n = v.scenes.length, total = v.scenes.reduce((a, s) => a + sceneSeconds(s), 0);
  const me = P = { i: 0, playing: false, max: seen ? n - 1 : 0, done: new Set(), rate: 1, asked: seen, cc: pref('cc', true), voice: pref('voice', true) && !!speech(), started: false, ended: false };
  const alive = () => P === me;
  const segs = () => $$('[data-seg]');
  function draw() {
    const s = v.scenes[me.i];
    $('#pscreen').className = 'screen bg' + (me.i % 5) + (me.playing ? ' talking' : '');
    $('#pscreen').innerHTML = `<div class="scn">Scene ${me.i + 1} of ${n}</div><div class="set"><div class="who">${quinn()}</div><div class="prop">${em(s.e, 'big')}<div class="extras">${em(s.p || '')}</div></div></div><div class="os">${esc(s.os)}</div>`;
    paint();
  }
  function paint() {
    $('#pcap').innerHTML = me.cc ? `<span>${esc(v.scenes[me.i].n)}</span>` : '';
    segs().forEach((el, k) => { el.firstChild.style.width = k < me.i ? '100%' : k === me.i ? el.firstChild.style.width : '0'; el.classList.toggle('lock', k > me.max); });
    $('#pplay').textContent = me.playing ? '⏸' : '▶'; $('#pplay').setAttribute('aria-label', me.playing ? 'Pause' : 'Play');
    $('#pscreen').classList.toggle('talking', me.playing);
    $('#pnext').disabled = me.i >= me.max; $('#pprev').disabled = me.i === 0;
    $('#pvoice').setAttribute('aria-pressed', me.voice); $('#pvoice').innerHTML = em(me.voice ? '🔊' : '🔇'); $('#pcc').setAttribute('aria-pressed', me.cc);
  }
  function halt() { clearTimeout(me.timer); clearTimeout(me.guard); cancelAnimationFrame(me.raf); speech()?.cancel(); }
  function run() {
    halt(); const i = me.i, s = v.scenes[i], ms = sceneSeconds(s) * 1000 / me.rate, t0 = performance.now();
    let timeUp = false, spoken = !me.voice;
    const go = () => { if (alive() && me.playing && timeUp && spoken) finishScene(i); };
    me.timer = setTimeout(() => { timeUp = true; go(); }, ms);
    if (me.voice) {
      const u = new SpeechSynthesisUtterance(s.n); u.lang = 'en-US'; u.rate = me.rate; u.pitch = 1.15;
      const vo = speech().getVoices().find((x) => /en[-_](US|GB|AU|PH)/i.test(x.lang)); if (vo) u.voice = vo;
      u.onend = u.onerror = () => { if (me.i === i) { spoken = true; go(); } };
      speech().speak(u); me.guard = setTimeout(() => { spoken = true; go(); }, ms * 1.6 + 1500); // never wait forever for a voice
    }
    const bar = segs()[i]?.firstChild;
    const tick = () => { if (!alive() || !me.playing) return; if (bar) bar.style.width = Math.min(100, (performance.now() - t0) / ms * 100) + '%'; me.raf = requestAnimationFrame(tick); }; tick();
  }
  function finishScene(i) {
    me.done.add(i); const st = v.stop;
    if (st && !me.asked && i === st.after) return ask(st);
    advance();
  }
  function advance() {
    if (me.i + 1 >= n) return end();
    me.i++; me.max = Math.max(me.max, me.i); draw(); if (me.playing) run();
  }
  function ask(st) { // in-video question: answer to move on
    halt(); me.playing = false; paint();
    const box = document.createElement('div'); box.className = 'stopq';
    box.innerHTML = `<div class="stopin"><div class="kicker">Quick question</div><h3>${esc(st.q)}</h3>${st.options.map((o, k) => `<button class="choice" data-k="${k}">${esc(o)}</button>`).join('')}<div class="fb" aria-live="polite"></div></div>`;
    $('#player').append(box); $('button', box).focus();
    $$('.choice', box).forEach((b) => (b.onclick = () => {
      const ok = +b.dataset.k === st.a; b.classList.add(ok ? 'right' : 'wrong');
      if (!ok) { b.disabled = true; $('.fb', box).innerHTML = '<div class="gfb no">Not that one. Try again!</div>'; return; }
      $$('.choice', box).forEach((x) => (x.disabled = true));
      $('.fb', box).innerHTML = `<div class="gfb ok">✔ Yes! ${esc(st.why)}</div><button class="btn amber">Keep watching →</button>`;
      const c = $('.fb .btn', box); c.focus(); c.onclick = () => { box.remove(); me.asked = true; me.playing = true; advance(); };
    }));
  }
  function end() {
    halt(); me.playing = false; me.ended = true; paint(); segs().at(-1).firstChild.style.width = '100%';
    $('#pbig').hidden = false; $('#pbig').innerHTML = '<span>↺</span>'; $('#pbig').setAttribute('aria-label', 'Watch again');
    const cover = [...me.done].reduce((a, k) => a + sceneSeconds(v.scenes[k]), 0) / total; onEnd?.(cover);
  }
  function play() {
    if (me.ended) { me.i = 0; me.ended = false; draw(); }
    if (!me.started) { me.started = true; onStart?.(); }
    me.playing = true; $('#pbig').hidden = true; paint(); run();
  }
  const pause = () => { me.playing = false; halt(); paint(); };
  const jump = (i) => { if (i < 0 || i > me.max) return; me.i = i; me.ended = false; segs().forEach((s, k) => (s.firstChild.style.width = k < i ? '100%' : '0')); draw(); if (me.playing) run(); else halt(); };
  $('#pbig').onclick = play; $('#pplay').onclick = () => (me.playing ? pause() : play());
  $('#pprev').onclick = () => jump(me.i - 1); $('#pnext').onclick = () => jump(me.i + 1);
  segs().forEach((s, i) => (s.onclick = () => jump(i)));
  $('#pcc').onclick = () => { me.cc = !me.cc; keep('cc', me.cc); paint(); };
  $('#pvoice').onclick = () => { if (!speech()) return; me.voice = !me.voice; keep('voice', me.voice); paint(); if (me.playing) run(); };
  $('#pspeed').onclick = () => { me.rate = me.rate === 1 ? 1.25 : me.rate === 1.25 ? 1.5 : 1; $('#pspeed').textContent = me.rate + '×'; if (me.playing) run(); };
  if (!speech()) $('#pvoice').hidden = true;
  draw();
}

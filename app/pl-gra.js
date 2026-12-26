/* Mała gra z Bailey i Ivo: 60 sekund łapania smakołyków, unikanie odkurzacza. Wczytywana dopiero po stuknięciu w kotki na ekranie startowym.

   pl_game/{who}: who ('a'|'b'), best {bailey, ivo} (najlepszy wynik), bestAt {bailey, ivo} (RRRR-MM-DD), games (ile gier).
   Sterowanie jednym palcem: kot idzie tam, gdzie palec. Dźwięk domyślnie wyłączony. Pauza, gdy ekran znika.
   Spokojna wersja (sama, gdy telefon ma ograniczony ruch): wolniej, mniej rzeczy, bez błysków i trzęsienia. */
import {esc, one, on, add, patch, pname, me, setMe, today, LS} from './wspolne.js';
import {cat} from './cats.js';

export const LEN = 60;   // sekundy
export const ITEMS = {treat: {pts: 1, r: 16, w: 62}, fish: {pts: 3, r: 18, w: 18}, vac: {pts: -5, r: 24, w: 20}};
const NAMES = {bailey: 'Bailey', ivo: 'Ivo'};

/* ---------- czyste funkcje (testowane) ---------- */
export const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/* ile rzeczy na sekundę i jak szybko spadają (px/s), zależnie od czasu gry i trybu */
export function pace(t, calm = false, h = 700) { const k = Math.min(1, t / LEN); return calm ? {rate: 0.9 + 0.5 * k, speed: h * (0.22 + 0.10 * k)} : {rate: 1.3 + 1.5 * k, speed: h * (0.30 + 0.28 * k)}; }
/* losowanie rodzaju według wag; odkurzacz dopiero po 3 s */
export function kindAt(r, t) { const w = Object.entries(ITEMS).map(([k, v]) => [k, k === 'vac' && t < 3 ? 0 : v.w]), sum = w.reduce((a, x) => a + x[1], 0); let x = r * sum; for (const [k, v] of w) { if ((x -= v) < 0) return k; } return 'treat'; }
export const hit = (cx, cy, cw, ix, iy, ir) => Math.abs(ix - cx) < cw / 2 + ir * 0.6 && iy + ir > cy && iy - ir < cy + 40;
export const scoreAfter = (s, kind) => Math.max(0, s + ITEMS[kind].pts);
export function newBest(doc, catName, score) { const cur = doc?.best?.[catName] || 0; return score > cur; }

/* ---------- okno gry ---------- */
let ov = null, offs = [], st = null;
const sound = () => LS.get('pl-game-sound', false);
let actx = null;
function beep(f, d = 0.08, type = 'sine') { if (!sound()) return; try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = 0.06; g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch {} }

const spriteCache = {};
function sprite(who, face) {
  const k = who + face; if (spriteCache[k]) return spriteCache[k];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 210">${cat(who, {pose: 'peek', face})}</svg>`;
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); spriteCache[k] = im; return im;
}

export function open() {
  close();
  ov = document.createElement('div'); ov.className = 'pl-game dom-root'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Gra z Bailey i Ivo');
  document.body.append(ov); document.documentElement.style.overflow = 'hidden';
  offs.push(on('pl_game', () => { if (ov?.dataset.view === 'menu') menu(); }));
  const vis = () => { if (document.hidden) pause(); };
  document.addEventListener('visibilitychange', vis); window.addEventListener('pagehide', pause); window.addEventListener('blur', pause);
  offs.push(() => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', pause); window.removeEventListener('blur', pause); });
  const esc2 = e => { if (e.key === 'Escape') { if (st && !st.over) pause(); else close(); } }; document.addEventListener('keydown', esc2); offs.push(() => document.removeEventListener('keydown', esc2));
  /* „Start” w nagłówku albo zmiana pokoju zamyka grę */
  const room = () => close(); document.addEventListener('dom:room', room); offs.push(() => document.removeEventListener('dom:room', room));
  menu();
}
export function close() { if (st) { cancelAnimationFrame(st.raf); st = null; } for (const f of offs) f(); offs = []; ov?.remove(); ov = null; document.documentElement.style.overflow = ''; }

function recordsHtml() {
  const row = w => { const d = one('pl_game', w) || {}; return `<div class="pl-grec"><b>${esc(pname(w))}</b>${['bailey', 'ivo'].map(c => `<span>${NAMES[c]}: <b>${d.best?.[c] || 0}</b></span>`).join('')}<span class="dom-mini">${d.games ? `${d.games} ${d.games === 1 ? 'gra' : d.games < 5 ? 'gry' : 'gier'}` : 'jeszcze bez gry'}</span></div>`; };
  return `<div class="pl-grecs" aria-label="Rekordy">${row('a')}${row('b')}</div>`;
}
function menu() {
  if (!ov) return;
  const who = me(), calm = LS.get('pl-game-calm', null) ?? reduced();
  ov.dataset.view = 'menu';
  ov.innerHTML = `<div class="pl-gmenu"><button type="button" class="dom-btn sm pl-gx" data-gclose aria-label="Zamknij grę">✕</button>
    <h2>🐟 Łap smakołyki</h2><p class="dom-mini">60 sekund. Prowadź kota palcem, łap smakołyki (+1) i rybki (+3), uciekaj przed odkurzaczem (−5).</p>
    ${who ? `<p class="dom-mini">Gra: <b>${esc(pname(who))}</b> · <button type="button" class="pl-glink" data-gwho="${who === 'a' ? 'b' : 'a'}">to ${esc(pname(who === 'a' ? 'b' : 'a'))} gra</button></p>` : `<div class="dom-g2">${['a', 'b'].map(w => `<button type="button" class="dom-btn" data-gwho="${w}">Gra ${esc(pname(w))}</button>`).join('')}</div>`}
    <div class="pl-gcats">${['bailey', 'ivo'].map(c => `<button type="button" class="pl-gcat" data-gcat="${c}" ${who ? '' : 'disabled'} aria-label="Graj jako ${NAMES[c]}"><svg viewBox="0 0 230 210" aria-hidden="true">${cat(c, {pose: 'peek', face: 'happy'})}</svg><b>${NAMES[c]}</b></button>`).join('')}</div>
    ${recordsHtml()}
    <label class="dom-tglrow"><span>🔊 Dźwięk</span><button type="button" class="dom-tgl" role="switch" data-gsound aria-checked="${sound()}" aria-label="Dźwięk"></button></label>
    <label class="dom-tglrow"><span>🐢 Spokojna wersja</span><button type="button" class="dom-tgl" role="switch" data-gcalm aria-checked="${!!calm}" aria-label="Spokojna wersja"></button></label></div>`;
  ov.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.gclose !== undefined) return close();
    if (d.gwho) { setMe(d.gwho); return menu(); }
    if (d.gsound !== undefined) { LS.set('pl-game-sound', !sound()); if (sound()) beep(660); return menu(); }
    if (d.gcalm !== undefined) { LS.set('pl-game-calm', !calm); return menu(); }
    if (d.gcat) start(d.gcat, !!calm);
  };
}

/* ---------- rozgrywka ---------- */
function start(c, calm) {
  ov.dataset.view = 'play';
  ov.innerHTML = `<canvas class="pl-gcv" aria-label="Plansza gry. Przesuwaj palcem w lewo i w prawo."></canvas>
    <div class="pl-ghud"><span data-gscore aria-live="off">0</span><span data-gtime>60</span><button type="button" class="dom-btn sm" data-gpause aria-label="Pauza">⏸</button></div><div class="pl-gpause" hidden></div>`;
  const cv = ov.querySelector('canvas'), g = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = () => { cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size(); window.addEventListener('resize', size); offs.push(() => window.removeEventListener('resize', size));
  st = {c, calm, t: 0, score: 0, x: innerWidth / 2, tx: innerWidth / 2, items: [], pops: [], spawn: 0.6, last: 0, paused: false, over: false, ouch: 0, caught: {treat: 0, fish: 0, vac: 0}, raf: 0,
    happy: sprite(c, 'happy'), sad: sprite(c, 'surprised')};
  const move = e => { if (!st || st.paused) return; const p = e.touches ? e.touches[0] : e; if (p) st.tx = p.clientX; };
  cv.addEventListener('pointerdown', move); cv.addEventListener('pointermove', move); cv.addEventListener('touchmove', e => { e.preventDefault(); move(e); }, {passive: false});
  const keys = e => { if (!st || st.paused) return; if (e.key === 'ArrowLeft') st.tx -= 60; if (e.key === 'ArrowRight') st.tx += 60; };
  document.addEventListener('keydown', keys); offs.push(() => document.removeEventListener('keydown', keys));
  ov.onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.gpause !== undefined) pause(); else if (d.gresume !== undefined) resume(); else if (d.gquit !== undefined) { cancelAnimationFrame(st.raf); st = null; menu(); }
    else if (d.gagain !== undefined) start(c, calm); else if (d.gmenu !== undefined) { st = null; menu(); } else if (d.gclose !== undefined) close(); };
  beep(520);
  st.last = performance.now(); st.raf = requestAnimationFrame(loop);
}
function pause() { if (!st || st.over || st.paused) return; st.paused = true; cancelAnimationFrame(st.raf); const p = ov.querySelector('.pl-gpause'); p.hidden = false;
  p.innerHTML = `<div class="pl-gcard"><h2>⏸ Pauza</h2><p class="dom-mini">Wynik: ${st.score} · zostało ${Math.ceil(LEN - st.t)} s</p><button type="button" class="dom-btn pri" data-gresume>▶️ Graj dalej</button><button type="button" class="dom-btn" data-gquit>Zakończ</button></div>`; }
function resume() { if (!st?.paused) return; st.paused = false; ov.querySelector('.pl-gpause').hidden = true; st.last = performance.now(); st.raf = requestAnimationFrame(loop); }
function loop(now) {
  if (!st || st.paused || !ov) return;
  const dt = Math.min(0.05, (now - st.last) / 1000); st.last = now; step(dt); paint();
  if (st.t >= LEN) return finish();
  st.raf = requestAnimationFrame(loop);
}
export function step(dt, rnd = Math.random, W = innerWidth, H = innerHeight) {
  const s = st; s.t = Math.min(LEN, s.t + dt);
  const catW = Math.min(140, W * 0.32), cy = H - catW * 0.95;
  s.tx = Math.max(catW / 2, Math.min(W - catW / 2, s.tx));
  s.x += (s.tx - s.x) * Math.min(1, dt * (s.calm ? 10 : 16));
  const p = pace(s.t, s.calm, H);
  s.spawn -= dt; if (s.spawn <= 0) { s.spawn = 1 / p.rate * (0.7 + rnd() * 0.6); const k = kindAt(rnd(), s.t), r = ITEMS[k].r; s.items.push({k, x: r + rnd() * (W - 2 * r), y: -r, v: p.speed * (0.85 + rnd() * 0.3), rot: rnd() * 6}); }
  for (const it of s.items) { it.y += it.v * dt; it.rot += dt * (s.calm ? 0.5 : 2); }
  for (const it of s.items) if (!it.gone && hit(s.x, cy, catW, it.x, it.y, ITEMS[it.k].r)) {
    it.gone = true; s.caught[it.k]++; s.score = scoreAfter(s.score, it.k);
    if (it.k === 'vac') { s.ouch = s.calm ? 0.4 : 0.8; beep(180, 0.25, 'square'); if (navigator.vibrate && !s.calm) try { navigator.vibrate(60); } catch {} } else beep(it.k === 'fish' ? 880 : 700);
    s.pops.push({x: it.x, y: cy - 10, txt: (ITEMS[it.k].pts > 0 ? '+' : '') + ITEMS[it.k].pts, t: 0, bad: it.k === 'vac'});
  }
  s.items = s.items.filter(it => !it.gone && it.y < H + 40);
  for (const q of s.pops) q.t += dt; s.pops = s.pops.filter(q => q.t < 0.8);
  s.ouch = Math.max(0, s.ouch - dt);
  return s;
}
function drawItem(g, it) {
  const r = ITEMS[it.k].r; g.save(); g.translate(it.x, it.y);
  if (it.k === 'treat') { g.rotate(it.rot); g.fillStyle = '#d6a16a'; g.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 2 * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a + Math.PI / 5) * r * 0.55, Math.sin(a + Math.PI / 5) * r * 0.55); } g.closePath(); g.fill(); g.fillStyle = '#f3d2a2'; g.beginPath(); g.arc(0, 0, r * 0.32, 0, 7); g.fill(); }
  else if (it.k === 'fish') { g.rotate(Math.sin(it.rot) * 0.3); g.fillStyle = '#fb923c'; g.beginPath(); g.ellipse(0, 0, r, r * 0.6, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(r * 0.8, 0); g.lineTo(r * 1.5, -r * 0.6); g.lineTo(r * 1.5, r * 0.6); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-r * 0.45, -r * 0.1, r * 0.18, 0, 7); g.fill(); g.fillStyle = '#1f2937'; g.beginPath(); g.arc(-r * 0.45, -r * 0.1, r * 0.08, 0, 7); g.fill(); }
  else { g.fillStyle = '#94a3b8'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = '#cbd5e1'; g.beginPath(); g.arc(0, -2, r * 0.78, 0, 7); g.fill(); g.fillStyle = '#475569'; g.fillRect(-r * 0.9, r * 0.35, r * 1.8, r * 0.22); g.fillStyle = '#38bdf8'; g.beginPath(); g.arc(0, -r * 0.35, r * 0.16, 0, 7); g.fill(); g.strokeStyle = '#64748b'; g.lineWidth = 2; g.beginPath(); g.arc(0, -2, r * 0.5, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  g.restore();
}
function paint() {
  const s = st, cv = ov.querySelector('canvas'), g = cv.getContext('2d'), W = innerWidth, H = innerHeight, catW = Math.min(140, W * 0.32), cy = H - catW * 0.95;
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#e0f2fe'); sky.addColorStop(1, '#fdf2f8'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f5e6d3'; g.fillRect(0, H - catW * 0.25, W, catW * 0.25);
  for (const it of s.items) drawItem(g, it);
  const shake = s.ouch && !s.calm ? Math.sin(s.t * 80) * 4 : 0, im = s.ouch ? s.sad : s.happy;
  if (im.complete && im.naturalWidth) g.drawImage(im, s.x - catW / 2 + shake, cy, catW, catW * 210 / 230); else { g.fillStyle = '#e3cdb0'; g.beginPath(); g.arc(s.x, cy + catW / 2, catW / 2, 0, 7); g.fill(); }
  if (s.ouch && !s.calm) { g.fillStyle = `rgba(239,68,68,${s.ouch * 0.15})`; g.fillRect(0, 0, W, H); }
  g.font = '800 20px system-ui,sans-serif'; g.textAlign = 'center';
  for (const q of s.pops) { g.globalAlpha = 1 - q.t / 0.8; g.fillStyle = q.bad ? '#b91c1c' : '#166534'; g.fillText(q.txt, q.x, q.y - (s.calm ? 0 : q.t * 40)); }
  g.globalAlpha = 1;
  ov.querySelector('[data-gscore]').textContent = '⭐ ' + s.score; ov.querySelector('[data-gtime]').textContent = '⏱ ' + Math.ceil(LEN - s.t);
}
async function finish() {
  const s = st; s.over = true; cancelAnimationFrame(s.raf);
  const who = me(), doc = one('pl_game', who) || null, rec = who && newBest(doc, s.c, s.score);
  beep(rec ? 990 : 440, 0.3);
  if (who) {
    try {
      const d = today(), best = {...(doc?.best || {})}, bestAt = {...(doc?.bestAt || {})}; if (rec) { best[s.c] = s.score; bestAt[s.c] = d; }
      if (doc) await patch('pl_game', who, {games: (doc.games || 0) + 1, ...(rec ? {best, bestAt} : {}), last: d}); else await add('pl_game', {who, best, bestAt, games: 1, last: d}, who);
    } catch {}
  }
  const p = ov.querySelector('.pl-gpause'); p.hidden = false;
  p.innerHTML = `<div class="pl-gcard"><h2>${rec ? '🏆 Nowy rekord!' : '⏱ Koniec czasu'}</h2><p style="font-size:34px;margin:4px 0"><b>${s.score}</b></p>
    <p class="dom-mini">${NAMES[s.c]}: złapane smakołyki ${s.caught.treat}, rybki ${s.caught.fish}${s.caught.vac ? `, spotkania z odkurzaczem ${s.caught.vac}` : ', bez spotkania z odkurzaczem'}.</p>
    ${recordsHtml()}<button type="button" class="dom-btn pri" data-gagain>🔁 Jeszcze raz</button><button type="button" class="dom-btn" data-gmenu>Zmień kota</button><button type="button" class="dom-btn" data-gclose>Zamknij</button></div>`;
  st = null; p.querySelector('[data-gagain]')?.focus();
}
/* do testów: ustaw stan rozgrywki bez okna */
export const _test = {set: s => { st = s; }, get: () => st};

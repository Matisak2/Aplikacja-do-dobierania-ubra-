/* Wspólne narzędzia pokoi „Dom” i „Plany” (i ekranu startowego):
   - baza: jedna subskrypcja na kolekcję, zapisy pojedynczych pól, usuwanie jako deleted:true z „Cofnij”,
   - kwoty w groszach, daty lokalne RRRR-MM-DD,
   - wygląd: kolory z Budżetu M&W (HUES, pastel, SEASON, kolory osób), okienko od dołu, komunikat, kotki.
   Tekst od ludzi i od AI zawsze przez esc() albo textContent, odnośniki tylko https://. */
import {scene} from './cats.js';

/* ---------- drobiazgi ---------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const safeUrl = u => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u.trim())) ? u.trim() : '';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

/* ---------- kwoty: zawsze grosze (liczby całkowite) ---------- */
export const zl = (gr, opt = {}) => {
  if (gr == null || isNaN(gr)) return '–';
  const v = Math.round(gr), neg = v < 0, a = Math.abs(v);
  const s = Math.floor(a / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (opt.short && a % 100 === 0 ? '' : ',' + String(a % 100).padStart(2, '0'));
  return (neg ? '−' : '') + s + '\u00a0zł';
};
/* „45,5” / „45.50” / „1 200” → grosze; puste albo błędne → null */
export const parseZl = t => {
  if (t == null) return null;
  const s = String(t).replace(/\s|zł/gi, '').replace(',', '.');
  if (s === '' || !/^-?\d+(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
};
/* zaokrąglenie wyniku obliczeń do pełnych groszy (połówki w górę) */
export const grosze = x => Math.round(x + 1e-9);

/* ---------- daty: lokalne, nigdy toISOString do „dzisiaj” ---------- */
const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export const parseYmd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
const MON = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const MONF = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const DOW = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
export const fmtD = s => { if (!s) return ''; const d = parseYmd(s); return `${d.getDate()} ${MON[d.getMonth()]}` + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); };
export const fmtLong = d => `${DOW[d.getDay()]}, ${d.getDate()} ${MONF[d.getMonth()]}`;
export const nowIso = () => new Date().toISOString();
export const plural = (n, a, b, c) => n === 1 ? a : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? b : c;

/* ---------- kolory z Budżetu M&W (js/data.js) ---------- */
export const HUES = [150, 205, 28, 340, 265, 48, 185, 12, 295, 95, 228, 320, 62, 168, 245, 0];
export const SEASON = [
  ['#e4eef9', '#cbdcf0', '❄️'], ['#ebe7f6', '#d6cfee', '❄️'], ['#e2f4e4', '#c5e6c9', '🌱'], ['#fbe5ee', '#f3c9d9', '🌸'],
  ['#efe4f7', '#dccbee', '💜'], ['#fdf4cf', '#f3e3a0', '☀️'], ['#fde6d6', '#f6cbae', '🍑'], ['#fbeccb', '#f0d79f', '🌾'],
  ['#eef0d6', '#dadfb0', '🍐'], ['#fce1cf', '#f2c2a3', '🍂'], ['#ede5e0', '#d9cbc3', '🍁'], ['#e1efe7', '#c3dece', '🎄']];
export const pastel = h => `--c:hsl(${h} 72% 89%);--c2:hsl(${h} 70% 97%);--c3:hsl(${h} 50% 26%);--c4:hsl(${h} 58% 68%)`;
/* osoby: Mati niebieski, Wercia różowy, wspólne miętowy (jak w budżecie); w Szafie a = Mati, b = Wercia */
export const OWN_COL = {a: '#7fb0ec', b: '#f0a3c3', ab: '#6fd0a8'};
export function seasonVars(el) { const s = SEASON[new Date().getMonth()]; el.style.setProperty('--hd', s[0]); el.style.setProperty('--hd2', s[1]); return s[2]; }

/* ---------- baza ---------- */
let dbP = null;
export const getDb = () => dbP || (dbP = (async () => { try { return await window.claude?.use?.('db') ?? null; } catch { return null; } })());
export const use = async n => { try { return await window.claude?.use?.(n) ?? null; } catch { return null; } };
let uidP = null;
export const userId = () => uidP || (uidP = (async () => { try { const u = await use('user'); return u ? await u.id() : null; } catch { return null; } })());

/* jedna subskrypcja na kolekcję; komponenty słuchają przez on(); docs bez deleted:true w live(), wszystkie w all() */
const STORE = new Map();
export function watch(path) {
  let s = STORE.get(path);
  if (s) return s;
  s = {path, docs: [], byId: new Map(), loaded: false, fns: new Set(), err: null};
  STORE.set(path, s);
  getDb().then(db => {
    if (!db) { s.loaded = true; s.err = 'nodb'; emit(s); return; }
    const t = setTimeout(() => { if (!s.loaded) { s.loaded = true; s.slow = true; emit(s); } }, 10000);
    try {
      db.collection(path).onSnapshot(snap => {
        s.docs = snap.docs.map(d => ({id: d.id, ...d.data()}));
        s.byId = new Map(s.docs.map(d => [d.id, d]));
        if (!snap.metadata?.fromCache) { clearTimeout(t); s.slow = false; }
        s.loaded = true; emit(s);
      }, e => { clearTimeout(t); s.loaded = true; s.err = e?.code || 'error'; emit(s); });
    } catch (e) { s.loaded = true; s.err = 'error'; emit(s); }
  });
  return s;
}
const emit = s => { for (const f of s.fns) { try { f(s); } catch (e) { console.error(e); } } };
export function on(path, fn) { const s = watch(path); s.fns.add(fn); if (s.loaded) queueMicrotask(() => fn(s)); return () => s.fns.delete(fn); }
export const live = path => watch(path).docs.filter(d => !d.deleted);
export const one = (path, id) => watch(path).byId.get(id);

/* zapisy: zawsze pojedyncze pola (update), żeby dwa telefony nie nadpisywały sobie danych; kolejka na dokument */
const queues = new Map();
function queued(key, fn) { const p = (queues.get(key) || Promise.resolve()).then(fn, fn); queues.set(key, p.catch(() => {})); return p; }
export async function add(path, data, id) {
  const db = await getDb(); if (!db) throw {code: 'nodb'};
  const ref = id ? db.collection(path).doc(id) : db.collection(path).doc();
  const body = {...data, createdAt: nowIso(), updatedAt: nowIso(), by: me() || null, deleted: false};
  await queued(ref.path, () => ref.set(body));
  return ref.id;
}
/* zmiana pól; jeśli dokumentu jeszcze nie ma (np. ustawienia), tworzy go z tymi polami */
export async function patch(path, id, fields) {
  const db = await getDb(); if (!db) throw {code: 'nodb'};
  const ref = db.collection(path).doc(id);
  return queued(ref.path, async () => {
    const known = STORE.get(path)?.byId.has(id);
    try { await ref.update({...fields, updatedAt: nowIso()}); }
    catch (e) {
      if (known || e?.code !== 'invalid_argument') throw e;
      const snap = await ref.get();
      if (snap.exists) await ref.update({...fields, updatedAt: nowIso()}); else await ref.set({...fields, createdAt: nowIso(), updatedAt: nowIso()});
    }
  });
}
/* dwa telefony naraz: zapisuję tylko pola zmienione w tej karcie (w porównaniu z tym, co było przy otwarciu: orig),
   a listy elementów z id łączę z tym, co jest teraz w bazie (cur): moje dodane i zmienione + cudze, bez tych, które usunąłem */
export function merge3(base = [], mine = [], theirs = []) {
  const B = new Map(base.map(x => [x.id, x])), M = new Map(mine.map(x => [x.id, x]));
  const out = theirs.filter(x => !(B.has(x.id) && !M.has(x.id))).map(x => M.has(x.id) && JSON.stringify(M.get(x.id)) !== JSON.stringify(B.get(x.id)) ? M.get(x.id) : x);
  for (const x of mine) if (!B.has(x.id) && !out.some(y => y.id === x.id)) out.push(x);
  return out;
}
const idList = v => Array.isArray(v) && v.length > 0 && v.every(x => x && typeof x === 'object' && x.id);
export function changes(orig = {}, data = {}, cur = null) {
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    const o = orig?.[k] ?? (Array.isArray(v) ? [] : null);
    if (JSON.stringify(v ?? null) === JSON.stringify(o)) continue;
    out[k] = Array.isArray(v) && Array.isArray(cur?.[k]) && (idList(v) || idList(o)) ? merge3(o || [], v, cur[k]) : v;
  }
  return out;
}
/* usuwanie: deleted:true i komunikat z „Cofnij” */
export async function remove(path, id, label = 'Usunięto') {
  await patch(path, id, {deleted: true, deletedAt: nowIso()});
  toast(label, {undo: () => patch(path, id, {deleted: false, deletedAt: null})});
}

/* ---------- kto używa tego telefonu (jedno konto Claude dla obojga) ---------- */
export const me = () => { const v = LS.get('dom-me', null); if (v === 'a' || v === 'b') return v; const p = LS.get('pid', null); return p === 'a' || p === 'b' ? p : null; };
export const setMe = v => LS.set('dom-me', v);
export const pname = p => (live('people').find(x => x.id === p)?.name) || ({a: 'Mati', b: 'Wercia', ab: 'Wspólne'}[p] || '');
watch('people');

/* ---------- ustawienia: dom_settings/main ---------- */
export const DEF = {
  kotki: 'lots',                                   // lots | few | off
  sellers: {vinted: 'b', olx: 'a', allegro: 'a'},  // kto ma konto sprzedawcy na portalu
  family: []                                       // imiona rodziny (właściciele rzeczy)
  /* sprzedaż (domyślne w dom-sprzedaz.js): discDays, discPct, relistDays, startPct, minPct, famShare, myRate, eurRate */
};
export const settings = () => { const d = watch('dom_settings').byId.get('main') || {}; return {...DEF, ...d, sellers: {...DEF.sellers, ...(d.sellers || {})}}; };
export const setSetting = fields => patch('dom_settings', 'main', fields);

/* ---------- komunikat z „Cofnij” ---------- */
let toastT = null;
export function toast(msg, opt = {}) {
  let el = $('#dom-toast');
  if (!el) { el = document.createElement('div'); el.id = 'dom-toast'; el.className = 'dom-toast dom-root'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.dataset.kind = opt.bad ? 'bad' : '';
  el.textContent = msg;
  if (opt.undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Cofnij'; b.onclick = async () => { el.hidden = true; try { await opt.undo(); } catch { toast('Nie udało się cofnąć.', {bad: true}); } }; el.append(b); }
  el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, opt.undo ? 7000 : 3500);
}

/* ---------- okienko od dołu ---------- */
let sheetEl = null;
export function sheet({title, body, foot, onOpen, wide}) {
  closeSheet();
  const ov = document.createElement('div');
  ov.className = 'dom-ov dom-root';
  ov.innerHTML = `<div class="dom-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body}${foot === false ? '' : `<div class="dom-foot">${foot || '<button type="button" class="dom-btn pri" data-close>Zamknij</button>'}</div>`}</div>`;
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) closeSheet(); });
  document.body.append(ov); sheetEl = ov;
  document.documentElement.style.overflow = 'hidden';
  onOpen?.(ov.firstElementChild);
  return ov.firstElementChild;
}
export function closeSheet() { if (sheetEl) { sheetEl.remove(); sheetEl = null; document.documentElement.style.overflow = ''; } }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetEl) closeSheet(); });
/* pytanie zamiast confirm() (zablokowanego w ramce) */
export const ask = (title, text, yes = 'Tak', no = 'Nie') => new Promise(res => {
  const el = sheet({title, body: `<p class="dom-p">${esc(text)}</p>`, foot: `<button type="button" class="dom-btn" data-no>${esc(no)}</button><button type="button" class="dom-btn pri" data-yes>${esc(yes)}</button>`});
  el.querySelector('[data-no]').onclick = () => { closeSheet(); res(false); };
  el.querySelector('[data-yes]').onclick = () => { closeSheet(); res(true); };
});

/* ---------- Bailey i Ivo ---------- */
/* który rysunek pasuje do dnia: urodziny kotków, święta, pory roku */
export function sceneOfDay(d = new Date()) {
  const m = d.getMonth() + 1, day = d.getDate();
  if (m === 10 && day === 13) return ['birthdayB', String(d.getFullYear() - 2025)];
  if (m === 3 && day === 16) return ['birthdayI', String(d.getFullYear() - 2026)];
  if (m === 12 && day >= 20 || m === 1 && day <= 1) return ['christmas'];
  if (m === 2 && day === 14) return ['valentine'];
  if (m === 10 && day === 31) return ['halloween'];
  if (m <= 2 || m === 12) return ['winter'];
  if (m <= 5) return ['spring'];
  if (m <= 8) return ['summer'];
  return ['autumn'];
}
export const cats = (name = 'duo', cls = 'kot', arg = '1') => { try { return scene(name, cls, arg); } catch { return ''; } };
/* pusty ekran: kotki według ustawienia (dużo: duże, mało: małe, wyłączone: bez) */
export function empty(title, text, sc = 'box') {
  const k = settings().kotki;
  return `<div class="dom-empty">${k === 'off' ? '' : `<div class="cats${k === 'few' ? ' sm' : ''}">${cats(sc)}</div>`}<b>${esc(title)}</b>${text ? `<span>${text}</span>` : ''}</div>`;
}
/* sukces: kotki tylko przy „dużo” */
export const success = msg => toast(settings().kotki === 'lots' ? msg + ' 🐾' : msg);

/* ---------- kopia wszystkich danych do pliku ---------- */
export const SZAFA_COLS = ['items', 'people', 'worn', 'plan', 'feedback', 'favorites', 'wishlist', 'manual', 'weather'];
export const NEW_COLS = ['dom_items', 'dom_sales', 'dom_boxes', 'dom_stock', 'dom_docs', 'dom_coupons', 'dom_repairs', 'dom_cards', 'dom_prints', 'dom_filaments', 'dom_models', 'dom_ideas', 'dom_phone', 'dom_settings',
  'pl_trips', 'pl_parties', 'pl_routes', 'pl_goals', 'pl_game'];
export async function backup(btn) {
  const db = await getDb(), dl = await use('downloads');
  if (!db || !dl) { toast('Zapisywanie plików nie działa w tym widoku.', {bad: true}); return; }
  const old = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Zbieram dane…'; }
  try {
    const out = {app: 'Szafa we dwoje', savedAt: nowIso(), collections: {}};
    const id = await userId();
    const cols = [...SZAFA_COLS, ...NEW_COLS, ...(id ? ['data/users/' + id] : [])];
    for (const c of cols) {
      const snap = await db.collection(c).get();
      out.collections[c.startsWith('data/users/') ? 'data/users/(to konto)' : c] = snap.docs.map(d => ({id: d.id, ...d.data()}));
    }
    const n = Object.values(out.collections).reduce((a, l) => a + l.length, 0);
    if (btn) btn.textContent = 'Zapisuję…';
    await dl.save({filename: `szafa-kopia-${today()}.json`, data: JSON.stringify(out, null, 1)});
    toast(`Kopia zapisana: ${n} ${plural(n, 'wpis', 'wpisy', 'wpisów')}.`);
  } catch (e) {
    if (e?.code === 'declined') toast('Nie zapisano kopii.');
    else if (e?.code === 'host_unavailable') toast('Ta aplikacja nie zapisuje plików. Otwórz stronę w przeglądarce na komputerze.', {bad: true});
    else toast('Nie udało się zrobić kopii.', {bad: true});
  } finally { if (btn) { btn.disabled = false; btn.textContent = old; } }
}

/* ---------- ustawienia (⚙️), wspólne dla „Domu” i „Planów” ---------- */
export async function openSettings(onChange) {
  const dl = await use('downloads');
  const draw = () => {
    const s = settings(), m = me();
    const seg = (name, val, opts) => `<div class="dom-seg" role="group">${opts.map(([v, l]) => `<button type="button" data-set="${name}" data-v="${v}" aria-pressed="${val === v}">${l}</button>`).join('')}</div>`;
    return `
      <div class="dom-fld"><span>Kto używa tego telefonu</span>${seg('me', m, [['a', pname('a') || 'Mati'], ['b', pname('b') || 'Wercia']])}</div>
      <p class="dom-mini" style="margin:-4px 0 0">Używacie jednego konta Claude, więc wszystko, co tu zapiszecie, widzicie oboje. Ten wybór zmienia tylko powitanie i to, czyje rzeczy pokazuję najpierw.</p>
      <div class="dom-fld"><span>Bailey i Ivo</span>${seg('kotki', s.kotki, [['lots', 'Dużo'], ['few', 'Mało'], ['off', 'Wyłączone']])}</div>
      <div class="dom-fld"><span>Kto sprzedaje na portalach (licznik podatkowy)</span>
        ${[['vinted', 'Vinted'], ['olx', 'OLX'], ['allegro', 'Allegro Lokalnie']].map(([k, l]) => `<div class="dom-r1"><span>${l}</span><div style="width:190px">${seg('seller:' + k, s.sellers[k], [['a', pname('a') || 'Mati'], ['b', pname('b') || 'Wercia']])}</div></div>`).join('')}</div>
      <div class="dom-fld"><span>Rodzina (imiona, oddzielone przecinkiem), np. właściciele rzeczy do sprzedania</span><input data-num="family" value="${esc((s.family || []).join(', '))}" autocomplete="off" placeholder="np. Mama, Tata"></div>
      <div class="dom-fld"><span>Sprzedaż: obniżki i ceny</span>
        <div class="dom-g2">${[['discDays', 'Obniżka po ilu dniach', 14], ['discPct', 'Obniżka o ile %', 10], ['relistDays', 'Bez polubień: wystaw od nowa po dniach', 30], ['startPct', 'Cena startowa: % mediany', 110], ['minPct', 'Cena minimalna: % mediany', 80], ['famShare', 'Podział z rodziną: % dla nich', 50]].map(([k, l, d]) => `<label class="dom-fld"><span>${l}</span><input data-num="${k}" inputmode="numeric" value="${esc(s[k] ?? d)}"></label>`).join('')}
        <label class="dom-fld"><span>Moja stawka (zł/h)</span><input data-num="myRate" inputmode="decimal" value="${s.myRate ? String(s.myRate / 100).replace('.', ',') : ''}" placeholder="np. 40"></label>
        <label class="dom-fld"><span>Kurs euro (zł za 1 €)</span><input data-num="eurRate" inputmode="decimal" value="${s.eurRate ? String(s.eurRate).replace('.', ',') : ''}" placeholder="np. 4,25"></label></div>
        <span class="dom-mini">Kurs euro wpisujesz sam (np. z NBP), służy tylko do licznika progu 2000 €.</span></div>
      <div class="dom-fld"><span>Druk 3D: koszt wydruku</span><div class="dom-g2">
        <label class="dom-fld"><span>Prąd (zł za 1 kWh)</span><input data-num="kwhPrice" inputmode="decimal" value="${s.kwhPrice ? String(s.kwhPrice / 100).replace('.', ',') : ''}" placeholder="z rachunku"></label>
        <label class="dom-fld"><span>Średnia moc drukarki (W)</span><input data-num="printerW" inputmode="numeric" value="${esc(s.printerW ?? '')}" placeholder="zmierz w gniazdku"></label>
        <label class="dom-fld"><span>Zapas na nieudane (%)</span><input data-num="failPct" inputmode="numeric" value="${esc(s.failPct ?? 10)}"></label></div>
        <span class="dom-mini">Creality K1 Max ma moc znamionową 1000 W, ale średnio pobiera mniej. Najdokładniej zmierzysz miernikiem w gniazdku.</span></div>
      <div class="dom-card info"><b>Kopia danych</b><span class="dom-mini">Wszystko z Szafy, Domu i Planów w jednym pliku JSON. Zdjęcia zostają w aplikacji (w pliku są ich numery).</span>
        ${dl ? '<button type="button" class="dom-btn pri" data-backup>💾 Zapisz kopię do pliku</button>' : '<span class="dom-mini">Zapisywanie plików nie działa w tym widoku.</span>'}</div>`;
  };
  const el = sheet({title: '⚙️ Ustawienia', body: `<div id="dom-setbody" style="display:flex;flex-direction:column;gap:12px">${draw()}</div>`});
  const redraw = () => { const b = el.querySelector('#dom-setbody'); if (b) b.innerHTML = draw(); };
  const off = on('dom_settings', redraw);
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-set]');
    if (b) {
      const k = b.dataset.set, v = b.dataset.v;
      try {
        if (k === 'me') { setMe(v); redraw(); }
        else if (k === 'kotki') await setSetting({kotki: v});
        else if (k.startsWith('seller:')) await setSetting({sellers: {[k.slice(7)]: v}});
        onChange?.();
      } catch { toast('Nie udało się zapisać ustawienia.', {bad: true}); }
    }
    if (e.target.closest('[data-backup]')) backup(e.target.closest('[data-backup]'));
  });
  el.addEventListener('change', async e => {
    const k = e.target.dataset.num; if (!k) return;
    const raw = e.target.value.trim();
    let val;
    if (k === 'family') val = raw.split(',').map(x => x.trim()).filter(Boolean).slice(0, 12);
    else if (k === 'myRate') { val = raw === '' ? null : parseZl(raw); if (raw && val == null) { toast('Stawka: wpisz liczbę, np. 40.', {bad: true}); return; } }
    else if (k === 'kwhPrice') { const n = Number(raw.replace(',', '.')); val = raw === '' ? null : Math.round(n * 10000) / 100; if (raw && !(n > 0 && n < 20)) { toast('Prąd: wpisz kwotę za 1 kWh, np. 1,10 albo 1,2345.', {bad: true}); return; } }
    else if (k === 'printerW') { val = raw === '' ? null : Number(raw); if (raw && !(Number.isInteger(val) && val > 0 && val <= 3000)) { toast('Moc: wpisz liczbę watów, np. 350.', {bad: true}); return; } }
    else if (k === 'eurRate') { val = raw === '' ? null : Number(raw.replace(',', '.')); if (raw && !(val > 0)) { toast('Kurs: wpisz liczbę, np. 4,25.', {bad: true}); return; } }
    else { val = Number(raw); if (!Number.isInteger(val) || val < 0 || val > 365) { toast('Wpisz liczbę całkowitą.', {bad: true}); return; } }
    try { await setSetting({[k]: val}); toast('Zapisano.'); onChange?.(); } catch { toast('Nie udało się zapisać ustawienia.', {bad: true}); }
  });
  const obs = new MutationObserver(() => { if (!el.isConnected) { off(); obs.disconnect(); } });
  obs.observe(document.body, {childList: true});
}

/* ---------- szkielet pokoju: nagłówek, zakładki, ＋ ---------- */
export function shell(root, {title, tabs, tab, accent}) {
  root.classList.add('dom-root'); if (accent) root.classList.add(accent);
  seasonVars(root);
  root.innerHTML = `<header class="dom-top"><div class="in">
      <button type="button" class="dom-hb dom-back" data-go="start">‹ Start</button>
      <h1>${esc(title)}</h1>
      <div class="dom-acts"><button type="button" class="dom-hb" data-act="search" aria-label="Szukaj" hidden>🔍</button>
      <button type="button" class="dom-hb" data-act="settings" aria-label="Ustawienia">⚙️</button></div></div></header>
    <main class="dom-main" id="${root.id}-main"></main>
    <nav class="dom-tabs" aria-label="Zakładki"><div class="in">${tabs.map(([id, e, l]) => `<button type="button" data-tab="${id}" ${id === tab ? 'aria-current="page"' : ''}><span class="e">${e}</span>${esc(l)}</button>`).join('')}</div></nav>
    <button type="button" class="dom-fab" data-act="add" aria-label="Dodaj" hidden>+</button>`;
  return root.querySelector('main');
}
export function markTab(root, t) { for (const b of root.querySelectorAll('[data-tab]')) { if (b === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); } }

/* ---------- zdjęcia: duża wersja i miniatura w assets, w bazie tylko identyfikatory; to samo zdjęcie nie jest wgrywane drugi raz ---------- */
export async function fileHash(file) {
  const buf = await file.arrayBuffer();
  try { const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join(''); }
  catch { let h = 2166136261; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 7) { h ^= u[i]; h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16) + u.length.toString(16); }
}
export async function decodeImg(file) {
  try { return await createImageBitmap(file, {imageOrientation: 'from-image'}); } catch {}
  const url = URL.createObjectURL(file);
  try { const im = new Image(); im.src = url; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
export function toJpeg(src, max, q) {
  const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight, k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('jpeg')), 'image/jpeg', q));
}
/* wszystkie znane zdjęcia z bazy (pole sha) – żeby nie wgrywać ponownie tego samego pliku */
export const PHOTO_COLS = ['dom_items', 'dom_boxes', 'dom_repairs', 'dom_prints', 'dom_models', 'pl_routes', 'pl_trips', 'pl_parties', 'dom_phone'];
/* to samo zdjęcie (ten sam skrót sha) nie trafia do assets drugi raz */
export function knownPhoto(sha) {
  for (const c of PHOTO_COLS) for (const d of watch(c).docs) for (const p of [...(d.photos || []), d.photo, d.broken, ...(d.before || []), ...(d.after || []), ...(d.walks || []).map(w => w.photo), d]) if (p?.sha === sha && p.assetId) return {assetId: p.assetId, thumbId: p.thumbId || p.assetId, sha};
  return null;
}
export async function uploadPhoto(file) {
  const assets = await use('assets'); if (!assets) throw {code: 'noassets'};
  const sha = await fileHash(file);
  const known = knownPhoto(sha); if (known) return {...known, reused: true};
  const src = await decodeImg(file);
  const big = await toJpeg(src, 1600, 0.85), th = await toJpeg(src, 360, 0.75); src.close?.();
  const a = await assets.upload(big), t = await assets.upload(th);
  return {assetId: a.id, thumbId: t.id, sha};
}
export const blob = id => id ? '/_blob/' + encodeURIComponent(id) : '';
/* przycisk wyboru zdjęć: aparat (capture) albo galeria */
export function pickFiles({camera = false, multiple = false, accept = 'image/*'} = {}) {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; if (camera) i.capture = 'environment'; if (multiple) i.multiple = true;
    i.style.display = 'none'; document.body.append(i);
    i.onchange = () => { res([...(i.files || [])]); i.remove(); };
    i.click();
  });
}

/* ---------- szukanie: bez wielkości liter i polskich znaków, każde słowo musi pasować ---------- */
export const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
export const matches = (q, ...fields) => { const words = norm(q).split(/\s+/).filter(Boolean); if (!words.length) return false; const hay = norm(fields.flat().filter(Boolean).join(' ')); return words.every(w => hay.includes(w)); };

/* skrypt z plików strony, wczytywany na żądanie (np. qr.js) */
const scripts = {};
export const loadScript = src => scripts[src] || (scripts[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); }));

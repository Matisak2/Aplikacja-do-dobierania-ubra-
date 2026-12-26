/* Ekran startowy: trzy kafelki (Szafa, Dom, Plany), powitanie i Bailey z Ivo.
   Przełączanie pokoi robi mały skrypt w index.html (działa od razu, zanim cokolwiek się wczyta); tu: treść kafelków,
   wczytywanie „Domu” i „Planów” dopiero po wejściu do nich (błąd w jednym pokoju nie psuje reszty). */
import {$, on, live, today, fmtLong, me, pname, settings, sceneOfDay, cats, toast, seasonVars} from './wspolne.js';

const body = document.body;
const mods = {};
const load = r => mods[r] || (mods[r] = (r === 'dom' ? import('./dom.js') : import('./plany.js')).then(m => (mods[r + 'M'] = m)));

async function enter(r) {
  if (r === 'start') { drawStart(); return; }
  if (r !== 'dom' && r !== 'plany') return;
  const el = document.getElementById(r === 'dom' ? 'dom-app' : 'pl-app');
  const bx = /^pudlo-(\d+)$/.exec(location.hash.slice(1));
  if (el.dataset.mounted) { if (bx && r === 'dom') mods.domM?.openBox?.(Number(bx[1])); return; }
  if (!el.innerHTML) el.innerHTML = '<p class="dom-mini" style="padding:24px;text-align:center">Wczytuję…</p>';
  try {
    const m = await load(r);
    el.dataset.mounted = '1';
    const h = location.hash.slice(1), box = /^pudlo-(\d+)$/.exec(h);
    m.mount(el, {...(hotData[r] || {}), ...(box ? {tab: 'pudla', box: Number(box[1])} : {})});
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="dom-main"><div class="dom-card warn"><b>Nie udało się otworzyć tego pokoju.</b><span class="dom-mini">Szafa i pozostałe pokoje działają. Spróbuj odświeżyć stronę.</span><button type="button" class="dom-btn pri" data-go="start">‹ Start</button></div></div>`;
  }
}
document.addEventListener('dom:room', e => enter(e.detail));
/* „🏷️ Sprzedaj” w karcie ubrania w Szafie: kod mostu wczytuje się dopiero po stuknięciu */
window.domSellFromSzafa = id => import('./dom-szafa.js').then(m => m.sellFromSzafa(id)).catch(() => toast('Nie udało się otworzyć Sprzedaży.', {bad: true}));
/* link do pudła, gdy Dom jest już otwarty (np. #dom → #pudlo-3) */
addEventListener('hashchange', () => { if (/^#pudlo-\d+$/.test(location.hash) && body.dataset.room === 'dom') enter('dom'); });

/* ---------- ekran startowy ---------- */
let catsDrawn = '';
function drawStart() {
  const st = $('#dom-start'); if (!st) return;
  const em = seasonVars(st);
  const h = new Date().getHours(), p = me(), n = p ? pname(p) : '';
  const hi = h < 5 ? 'Dobranoc' : h < 18 ? 'Dzień dobry' : 'Dobry wieczór';
  $('#dom-hi').textContent = `${hi}${n ? ', ' + n : ''} ${em}`;
  $('#dom-date').textContent = fmtLong(new Date());
  const k = settings().kotki, box = $('#dom-cats'), [sc, arg] = sceneOfDay();
  box.hidden = k === 'off'; $('#dom-catsoff').hidden = k !== 'off';
  const key = sc + arg;
  if (k !== 'off' && catsDrawn !== key) { catsDrawn = key; requestAnimationFrame(() => setTimeout(() => { box.innerHTML = cats(sc, 'kot', arg || '1'); }, 0)); }
  drawSzafa();
}

/* Szafa: temperatura tylko z prognozy pobranej dzisiaj albo z pogody wpisanej ręcznie na dziś */
function drawSzafa() {
  const t = today(), el = $('#dom-tSz'); if (!el) return;
  const man = live('manual').find(x => x.id === t);
  const w = live('weather').find(x => x.id === 'szczecin');
  let txt = '';
  if (man && typeof man.t === 'number') txt = `${Math.round(man.t)}°C${man.rain ? ', deszcz' : ''} (wpisane)`;
  else if (w?.updatedAt && localDay(w.updatedAt) === t) {
    const d = (w.days || []).find(x => x.date === t);
    const v = d?.slots?.dzien?.t ?? d?.tmax;
    if (typeof v === 'number') txt = `${Math.round(v)}°C${d.text ? ', ' + d.text : ''}`;
  }
  el.textContent = txt;
}
const localDay = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
on('weather', drawSzafa); on('manual', drawSzafa); on('people', () => body.dataset.room === 'start' && drawStart()); on('dom_settings', () => body.dataset.room === 'start' && drawStart());

/* Dom i Plany: liczby na kafelkach, gdy przeglądarka ma chwilę wolnego */
const idle = f => (window.requestIdleCallback ? requestIdleCallback(f, {timeout: 2500}) : setTimeout(f, 600));
idle(async () => {
  try { (await load('dom')).count(n => { $('#dom-tDom').textContent = n ? `${n} ${n === 1 ? 'sprawa' : n < 5 ? 'sprawy' : 'spraw'} na dziś` : 'Nic pilnego na dziś'; }); } catch {}
  try { (await load('plany')).watchNearest(s => { $('#dom-tPl').textContent = s || 'Nic zaplanowanego'; }); } catch {}
});

/* kotki: mała gra, kod wczytuje się dopiero po stuknięciu */
const game = () => import('./pl-gra.js').then(m => m.open()).catch(() => toast('Nie udało się otworzyć gry.', {bad: true}));
$('#dom-cats')?.addEventListener('click', game);
$('#dom-catsoff')?.addEventListener('click', game);

/* nowa wersja strony przeładowuje ją wszystkim: wracamy tam, gdzie ktoś był */
let hotData = {};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({room: body.dataset.room, dom: mods.domM?.state?.(), plany: mods.planyM?.state?.()}));
const boot = d => { hotData = d || {}; if (d?.room && d.room !== 'start' && body.dataset.room === 'start' && window.domGo) window.domGo(d.room); };
if (hot?.ready) hot.ready(boot); else boot(hot?.data);

enter(body.dataset.room);

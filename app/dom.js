/* Pokój „Dom”: sprzedaż na Vinted i OLX, pudła w piwnicy, zapasy i terminy, druk 3D, porządki w telefonie.

   DANE (pełny opis w README.md, sekcja „Dom”). Wspólne dla każdego dokumentu: createdAt, updatedAt (ISO), by ('a' Mati | 'b' Wercia),
   deleted (true = usunięte, da się cofnąć), deletedAt. Kwoty zawsze w groszach (4500 = 45,00 zł). Daty RRRR-MM-DD.
   Zdjęcia: {assetId, thumbId} z assets, w bazie tylko identyfikatory. Osoby: 'a' Mati, 'b' Wercia, 'ab' wspólne, 'fam:<imię>' rodzina.
   - dom_settings/main   kotki ('lots'|'few'|'off'), sellers {vinted,olx,allegro: 'a'|'b'}   (kolejne ustawienia w następnych etapach)
   - dom_items, dom_boxes rzeczy i pudła: opis pól na początku dom-pudla.js
   - dom_sales, dom_ideas sprzedaż i „Czy to się opłaca?”: opis pól na początku dom-sprzedaz.js; zasady i progi w dom-zasady.js
   - items (Szafa)        tylko nowe, opcjonalne pola forSale, saleId, soldHidden: opis w dom-szafa.js; Znajdź (walk, found, reviewed): dom-znajdz.js
   - dom_stock            zapasy i karma (5)         - dom_docs       terminy dokumentów, bez numerów i skanów (5)
   - dom_coupons          kody, cashback, wyprzedaże (5)   - dom_repairs  drobne naprawy (5)   - dom_cards  poradnik: Siri, Skróty, opiekun kotów (5)
   - dom_prints           wydruki 3D (6)             - dom_filaments  szpule (6)   - dom_models  moje modele 3D (6)
   - dom_phone            porządki w telefonie, osobno 'a' i 'b' (7)
   Kod tego pokoju nie zmienia kolekcji Szafy, poza opcjonalnymi nowymi polami w items (etap 4). */
import {esc, shell, empty, on, openSettings, seasonVars, markTab, sheet, closeSheet, toast} from './wspolne.js';
import * as pudla from './dom-pudla.js';
import * as sprzedaz from './dom-sprzedaz.js';

/* zakładki gotowe: moduł z render(el, ctx), leave(), click(e), fab(), search(q) */
const READY = {sprzedaz, pudla};

export const TABS = [['sprzedaz', '🏷️', 'Sprzedaż'], ['pudla', '📦', 'Pudła'], ['zapasy', '🗓️', 'Zapasy'], ['druk', '🖨️', 'Druk 3D'], ['telefon', '📱', 'Telefon']];
const SOON = {
      zapasy: ['Karma Bailey i Ivo: kiedy się skończy i kiedy zamówić', 'Zapasy domowe, terminy dokumentów, kody rabatowe, wyprzedaże', 'Drobne naprawy i poradnik: lampy MiLight, Siri, Skróty', 'Instrukcja dla opiekuna kotów na wyjazd 11 lutego'],
  druk: ['Kolejka wydruków na Creality K1 Max i koszt każdego wydruku', 'Filamenty, które same ubywają po wydruku', 'Kocie gadżety, części zamienne, moje modele 3D'],
  telefon: ['Porządki w zdjęciach: sesje po 10 minut', 'Rok w 100 zdjęciach', 'Nazwy plików, kontakty (.vcf), przegląd uprawnień']
};
const STAGE = {sprzedaz: 'etapach 3 i 4', pudla: 'etapie 2', zapasy: 'etapie 5', druk: 'etapie 6', telefon: 'etapie 7'};

let root = null, main = null, tab = 'sprzedaz', offs = [], ctx = null, cur = null;

/* sprawy „Na dziś”: zbierane z zakładek (każda ma tasks(): [{id, icon, text, act, run, snooze}]) */
export function todayTasks() { return Object.values(READY).flatMap(m => { try { return m.tasks?.() || []; } catch { return []; } }); }
/* liczba spraw na dziś dla kafelka na ekranie startowym */
export function count(cb) { const f = () => cb(todayTasks().length); const offs = ['dom_settings', 'dom_sales', 'dom_items'].map(c => on(c, f)); return () => offs.forEach(o => o()); }
function todaySheet() {
  const el = sheet({title: '☀️ Na dziś', body: '<div data-tl style="display:flex;flex-direction:column;gap:8px"></div>', foot: `<button type="button" class="dom-btn" data-copyl>📋 Skopiuj listę</button><button type="button" class="dom-btn pri" data-close>Zamknij</button>`});
  let list = [];
  const fill = () => { list = todayTasks(); el.querySelector('[data-tl]').innerHTML = list.length ? list.map((t, i) => `<div class="dom-card"><div class="dom-r1" style="align-items:flex-start"><span style="font-size:20px">${t.icon}</span><span style="flex:1">${esc(t.text)}</span></div><div class="dom-g2"><button type="button" class="dom-btn sm" data-sn="${i}">Przypomnij później</button><button type="button" class="dom-btn sm pri" data-run="${i}">${esc(t.act)}</button></div></div>`).join('') : empty('Nic pilnego', 'Wszystko załatwione. Bailey i Ivo mogą spać spokojnie.', 'sleep'); };
  fill();
  el.addEventListener('click', async e => {
    const r = e.target.closest('[data-run]'), n = e.target.closest('[data-sn]');
    if (r) { const t = list[Number(r.dataset.run)]; closeSheet(); await t?.run?.(); }
    else if (n) { await list[Number(n.dataset.sn)]?.snooze?.(); setTimeout(fill, 150); }
    else if (e.target.closest('[data-copyl]')) { const txt = list.length ? 'Na dziś:\n' + list.map(t => '• ' + t.text).join('\n') : 'Na dziś: nic pilnego.'; try { await navigator.clipboard.writeText(txt); toast('Lista skopiowana. Wklej ją do Przypomnień albo do rozmowy z Claude.'); } catch { toast('Nie udało się skopiować.', {bad: true}); } }
  });
}

export function mount(el, opt = {}) {
  root = el; if (opt.tab && TABS.some(t => t[0] === opt.tab)) tab = opt.tab;
  ctx = opt.box != null ? {box: opt.box} : null;
  main = shell(root, {title: 'Dom', tabs: TABS, tab});
  root.querySelector('[data-act=search]').hidden = false;
  window.domOpen = open;
  if (!root.dataset.bound) {
    root.dataset.bound = '1';
    root.addEventListener('click', e => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; markTab(root, t); draw(); window.scrollTo(0, 0); return; }
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'settings') return openSettings(draw);
      if (a === 'search') return searchSheet();
      if (a === 'today') return todaySheet();
      if (a === 'add') return READY[tab]?.fab?.();
      if (cur?.click?.(e)) return;
    });
  }
  offs.push(on('dom_settings', draw), on('dom_sales', drawToday), on('dom_items', drawToday));
  draw();
}
export function unmount() { for (const f of offs) f(); offs = []; cur?.leave?.(); cur = null; }
export const state = () => ({tab});
/* otwórz zakładkę (np. z kodu QR: open('pudla', {box: 7})) */
export function open(t, c) { tab = t; ctx = c || null; const b = root?.querySelector(`[data-tab="${t}"]`); if (b) markTab(root, b); draw(); window.scrollTo(0, 0); }
export function openBox(n) { if (tab === 'pudla' && cur === pudla) pudla.openBox(n); else open('pudla', {box: n}); }

/* 🔍 szukanie po całym Domu */
function searchSheet() {
  const el = sheet({title: '🔍 Szukaj w Domu', body: `<label class="dom-fld"><span>Czego szukasz?</span><input type="search" data-q placeholder="np. narty, ładowarka, pudło 3" enterkeyhint="search" autocomplete="off"></label><div class="dom-sres" data-res></div>`});
  const q = el.querySelector('[data-q]'), res = el.querySelector('[data-res]'); let hits = [];
  const run = () => {
    const v = q.value.trim(); hits = v ? Object.values(READY).flatMap(m => m.search?.(v) || []).slice(0, 60) : [];
    res.innerHTML = !v ? '<p class="dom-mini">Szuka w pudłach i rzeczach. Kolejne zakładki dochodzą w następnych etapach.</p>'
      : hits.length ? hits.map((h, i) => `<button type="button" class="dom-row" data-hit="${i}" style="width:100%;text-align:left"><span style="font-size:22px">${h.icon}</span><span class="t"><b>${esc(h.title)}</b><span class="dom-mini">${esc(h.sub)}</span></span>${h.badge ? `<span class="dom-num" style="font-size:22px">${esc(h.badge)}</span>` : ''}</button>`).join('')
      : empty('Nic nie znalazłem', 'Spróbuj innego słowa.', 'lupa');
  };
  q.addEventListener('input', run); run();
  res.addEventListener('click', e => { const b = e.target.closest('[data-hit]'); if (b) hits[Number(b.dataset.hit)]?.open(); });
  setTimeout(() => q.focus(), 50);
}

function drawToday() { const b = main?.querySelector('.dom-today'); if (!b) return; const n = todayTasks().length; b.querySelector('span:last-child').textContent = n ? n + ' ›' : 'nic pilnego ✓'; }
function draw() {
  if (!main) return;
  seasonVars(root);
  const tasks = todayTasks();
  const mod = READY[tab];
  if (cur && cur !== mod) cur.leave?.();
  cur = mod || null;
  root.querySelector('[data-act=add]').hidden = !mod?.fab;
  const today = `<button type="button" class="dom-today" data-act="today"><span style="font-size:20px">☀️</span><b>Na dziś</b><span>${tasks.length ? tasks.length + ' ›' : 'nic pilnego ✓'}</span></button>`;
  if (mod) {
    let wrap = main.querySelector('[data-tabbody]');
    if (!wrap || wrap.dataset.tabbody !== tab) { main.innerHTML = today + `<div data-tabbody="${tab}" style="display:flex;flex-direction:column;gap:12px"></div>`; wrap = main.querySelector('[data-tabbody]'); mod.render(wrap, ctx); }
    else { main.querySelector('.dom-today').outerHTML = today; if (ctx) mod.render(wrap, ctx); }
    ctx = null; return;
  }
  main.innerHTML = today + `<div class="dom-card">${empty(TABS.find(t => t[0] === tab)[2] + ': już wkrótce', `Ta zakładka powstanie w ${STAGE[tab]}.`, tab === 'pudla' ? 'box' : tab === 'druk' ? 'calc' : tab === 'telefon' ? 'lupa' : tab === 'zapasy' ? 'churu' : 'coin')}
    <ul class="dom-soon">${SOON[tab].map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>`;
}

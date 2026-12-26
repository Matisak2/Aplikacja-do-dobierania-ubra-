/* „Dom” › 🗓️ Zapasy: przełącznik Zapasy · Terminy · Naprawy · Poradnik.

   dom_stock/karma-mokra, dom_stock/karma-sucha (karma Bailey i Ivo; stałe id, żeby dwa telefony nie zrobiły dwóch):
     kind 'food', type 'wet'|'dry', name, qty (mokra: puszki, sucha: gramy), qtyAt (RRRR-MM-DD: kiedy policzone),
     cats (2), meals (mokra: 3 razy dziennie), times [pory karmienia, tekst], perMealG (mokra: gramy na kota na posiłek),
     perDayG (sucha: gramy na kota dziennie), canG (400), containerG (sucha: pojemnik, 7500), leadDays (zamów tyle dni przed końcem, 7),
     switchDate (RRRR-MM-DD: przejście na karmę dla dorosłych po sterylizacji, 2027-03-15), newFood (nazwa nowej karmy)
   dom_stock/{id}: kind 'item', name, cat (CATS), qty, unit, min (minimalny stan), usualPrice (grosze: zwykła cena),
     lastGoodPrice, lastGoodAt (najniższa widziana cena i kiedy), perishable (true: psuje się, nie kupuj na zapas), shop
   dom_docs/{id}: who ('a'|'b'|'fam:<imię>'), type (DOC_TYPES), name, until (RRRR-MM-DD), remindDays. BEZ numerów i skanów.
   dom_coupons/{id}: type 'code'|'cashback'|'sale', shop, code (kod rabatowy), what (na co / co kupić), until (ważny do) albo date (wyprzedaż),
     remindDays (wyprzedaż: ile dni wcześniej przypomnieć)
   dom_repairs/{id}: title, area ('prad'|'gaz'|'woda'|'inne'), steps (tekst, krok w linii), tools, parts, cost (grosze),
     before [zdjęcia], after [zdjęcia], status 'todo'|'done', doneAt
   Poradnik (dom_cards): opis w dom-poradnik.js. */
import {esc, live, one, on, add, patch, remove, toast, success, sheet, closeSheet, empty, settings, pname, zl, parseZl, fmtD, today, addDays,
  daysBetween, plural, blob, uploadPhoto, pickFiles, matches, getDb, watch, me} from './wspolne.js';
import {ownerOpts, ownerName} from './dom-pudla.js';
import * as poradnik from './dom-poradnik.js';

export const COLS = ['dom_stock', 'dom_docs', 'dom_coupons', 'dom_repairs', 'dom_cards', 'dom_settings'];
export const PRICES_URL = 'https://claude.ai/artifact/4nEvAtNEvabdAoL2sQYc3m';   // strona z cenami karmy (osobne zadanie, tu tylko link)
export const FOOD_DEF = {
  'karma-mokra': {kind: 'food', type: 'wet', name: 'Karma mokra', qty: null, qtyAt: null, cats: 2, meals: 3, times: ['rano', 'po południu', 'wieczorem'], perMealG: null, canG: 400, leadDays: 7, switchDate: '2027-03-15'},
  'karma-sucha': {kind: 'food', type: 'dry', name: 'Karma sucha', qty: null, qtyAt: null, cats: 2, perDayG: null, containerG: 7500, leadDays: 7, switchDate: '2027-03-15', newFood: 'Farmina N&D Prime Cat Adult Neutered'}
};
export const CATS = [['chemia', '🧴', 'Chemia'], ['papier', '🧻', 'Papier'], ['kuchnia', '🍝', 'Kuchnia'], ['kot', '🐱', 'Dla kotów'], ['lazienka', '🪥', 'Łazienka'], ['inne', '📦', 'Inne']];
export const DOC_TYPES = [['dowod', '🪪', 'Dowód osobisty', 60], ['paszport', '🛂', 'Paszport', 90], ['prawojazdy', '🚗', 'Prawo jazdy', 60], ['probny', '📝', 'Okres próbny', 21], ['inne', '📄', 'Inny termin', 30]];
export const AREAS = [['inne', '🔧', 'Zwykła naprawa'], ['prad', '⚡', 'Prąd'], ['gaz', '🔥', 'Gaz'], ['woda', '💧', 'Woda']];
/* kiedy wezwać fachowca: ogólne zasady bezpieczeństwa (numery alarmowe w Polsce: 112, pogotowie gazowe 992) */
export const PRO = {
  prad: 'Przed każdą pracą wyłącz właściwy bezpiecznik i sprawdź, że nie ma napięcia. Sam wymienisz żarówkę albo podłączysz urządzenie do gniazdka. Gniazdka, włączniki, lampy na stałe, puszki i tablicę z bezpiecznikami zostaw elektrykowi z uprawnieniami. Wezwij go od razu, gdy coś iskrzy, pachnie spalenizną, bezpiecznik ciągle wybija albo ktoś poczuł prąd.',
  gaz: 'Przy gazie niczego nie naprawiaj sam. Gdy czujesz gaz: zakręć kurek, otwórz okna, nie włączaj światła ani niczego elektrycznego, wyjdź z mieszkania i zadzwoń pod 992 (pogotowie gazowe) albo 112. Kuchenkę i piecyk podłącza i naprawia tylko fachowiec z uprawnieniami gazowymi.',
  woda: 'Najpierw zakręć zawór wody (przy liczniku albo pod zlewem). Sam wymienisz uszczelkę, perlator, wąż prysznica czy syfon. Przy przecieku w ścianie, zalaniu sąsiadów, pękniętej rurze albo braku możliwości zakręcenia wody dzwoń do administracji budynku albo hydraulika. Woda blisko gniazdek: najpierw wyłącz prąd.'
};

/* ---------- obliczenia (czyste funkcje, testowane) ---------- */
/* dzienne zużycie: mokra w puszkach na dzień, sucha w gramach na dzień; null = brakuje danych */
export function foodUse(f) {
  if (f.type === 'wet') return f.perMealG > 0 && f.canG > 0 ? (f.cats || 0) * (f.meals || 0) * f.perMealG / f.canG : null;
  return f.perDayG > 0 ? (f.cats || 0) * f.perDayG : null;
}
/* ile zostało dziś: liczone od ostatniego policzenia */
export function foodNow(f, d = today()) {
  if (f.qty == null || !f.qtyAt) return null;
  const u = foodUse(f); if (u == null) return f.qty;
  return Math.max(0, f.qty - u * Math.max(0, daysBetween(f.qtyAt, d)));
}
/* kiedy się skończy i kiedy zamówić; warn: zapas sięga dalej niż zmiana karmy */
export function foodPlan(f, d = today()) {
  const u = foodUse(f), n = foodNow(f, d);
  if (u == null || n == null) return null;
  const days = Math.floor(n / u + 1e-9), end = addDays(d, days), order = addDays(end, -(f.leadDays ?? 7));
  const overSwitch = f.switchDate && end > f.switchDate && d < f.switchDate;
  return {use: u, now: n, days, end, order, orderNow: order <= d, overSwitch, leftAtSwitch: overSwitch ? n - u * daysBetween(d, f.switchDate) : 0};
}
/* ile maksymalnie dokupić, żeby nie przekroczyć zmiany karmy (mokra: puszki, sucha: gramy); null = bez ograniczenia */
export function maxBeforeSwitch(f, d = today()) {
  const u = foodUse(f), n = foodNow(f, d); if (u == null || n == null || !f.switchDate || d >= f.switchDate) return null;
  return Math.max(0, u * daysBetween(d, f.switchDate) - n);
}
/* „kup więcej”: widziana cena niższa od zwykłej i rzecz się nie psuje */
export const deal = s => !s.perishable && s.seenPrice > 0 && s.usualPrice > 0 && s.seenPrice < s.usualPrice && (!s.seenAt || daysBetween(s.seenAt, today()) <= 7);
export const low = s => s.min != null && s.qty != null && Number(s.qty) <= Number(s.min);
/* termin dokumentu: ile dni zostało i czy przypominać */
export function docState(x, d = today()) {
  if (!x.until) return null;
  const left = daysBetween(d, x.until), rd = x.remindDays ?? (DOC_TYPES.find(t => t[0] === x.type) || [, , , 30])[3];
  return {left, remind: left <= rd, expired: left < 0};
}
export const codeAlive = (c, d = today()) => !c.until || c.until >= d;
export function blackFriday(y) { const n = new Date(y, 10, 1), first = (4 - n.getDay() + 7) % 7 + 1; return `${y}-11-${String(first + 21 + 1).padStart(2, '0')}`; }

/* ---------- dane ---------- */
const foods = () => ['karma-mokra', 'karma-sucha'].map(id => ({id, ...FOOD_DEF[id], ...(one('dom_stock', id) || {})}));
const stock = () => live('dom_stock').filter(s => s.kind === 'item').sort((a, b) => (low(b) - low(a)) || (a.name || '').localeCompare(b.name || '', 'pl'));
const docs = () => live('dom_docs').sort((a, b) => (a.until || '9').localeCompare(b.until || '9'));
const coupons = () => live('dom_coupons');
const repairs = () => live('dom_repairs').sort((a, b) => (a.status === 'done') - (b.status === 'done') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
/* karma: dokumenty startowe tworzę raz (stałe id), tylko z wartościami z założeń; resztę wpisujecie */
let seeding = false;
async function seedFood() {
  const st = watch('dom_stock'); if (seeding || !st.loaded || st.err || st.slow || Object.keys(FOOD_DEF).every(id => st.byId.has(id))) return;
  seeding = true;
  try { const db = await getDb(); for (const id of Object.keys(FOOD_DEF)) if (!st.byId.has(id)) { const r = db.collection('dom_stock').doc(id); const snap = await r.get(); if (!snap.exists) await r.set({...FOOD_DEF[id], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), deleted: false}); } }
  catch {} finally { seeding = false; }
}

/* ---------- Na dziś i szukanie ---------- */
export function tasks(d = today()) {
  const out = [], sn = x => x.snoozeUntil && x.snoozeUntil > d, snooze = (c, x) => () => patch(c, x.id, {snoozeUntil: addDays(d, 3)}).then(() => toast('Przypomnę za 3 dni.'));
  for (const f of foods()) {
    const p = foodPlan(f, d); if (!p || sn(f)) continue;
    if (p.orderNow) out.push({id: 'food-' + f.id, icon: '🐱', text: `${f.name}: ${p.days ? `starczy do ${fmtD(p.end)}` : 'skończyła się'}. Pora zamówić.`, act: 'Otwórz', run: () => window.domOpen?.('zapasy'), snooze: snooze('dom_stock', f)});
  }
  for (const s of stock()) { if (sn(s)) continue; if (low(s)) out.push({id: 'low-' + s.id, icon: '🛒', text: `Kup: ${s.name} (zostało ${s.qty} ${s.unit || ''})`.trim(), act: 'Otwórz', run: () => stockSheet(s), snooze: snooze('dom_stock', s)}); else if (deal(s)) out.push({id: 'deal-' + s.id, icon: '💡', text: `${s.name} taniej: ${zl(s.seenPrice)} zamiast ${zl(s.usualPrice)}. Kup więcej.`, act: 'Otwórz', run: () => stockSheet(s), snooze: snooze('dom_stock', s)}); }
  for (const x of docs()) { const s = docState(x, d); if (s?.remind && !sn(x)) out.push({id: 'doc-' + x.id, icon: '🪪', text: `${docName(x)}${x.who ? ' (' + ownerName(x.who) + ')' : ''}: ${s.expired ? 'termin minął ' + fmtD(x.until) : 'ważne do ' + fmtD(x.until) + `, zostało ${s.left} ${plural(s.left, 'dzień', 'dni', 'dni')}`}.`, act: 'Otwórz', run: () => docSheet(x), snooze: snooze('dom_docs', x)}); }
  for (const c of coupons()) {
    if (sn(c)) continue;
    if (c.type !== 'sale' && c.until && codeAlive(c, d) && daysBetween(d, c.until) <= 3) out.push({id: 'cp-' + c.id, icon: '🎟️', text: `${c.shop}: kod ważny do ${fmtD(c.until)}${c.what ? ' (' + c.what + ')' : ''}.`, act: 'Otwórz', run: () => couponSheet(c), snooze: snooze('dom_coupons', c)});
    if (c.type === 'sale' && c.date && c.date >= d && daysBetween(d, c.date) <= (c.remindDays ?? 3)) out.push({id: 'sale-' + c.id, icon: '🛍️', text: `${c.shop || 'Wyprzedaż'} ${fmtD(c.date)}${c.what ? ': ' + c.what : ''}.`, act: 'Otwórz', run: () => couponSheet(c), snooze: snooze('dom_coupons', c)});
  }
  out.push(...poradnik.tasks(d));
  return out;
}
export function search(q) {
  return [
    ...stock().filter(s => matches(q, s.name, s.shop, catName(s.cat))).map(s => ({icon: catIcon(s.cat), title: s.name, sub: `zapas: ${s.qty ?? '?'} ${s.unit || ''}`, open: () => stockSheet(s)})),
    ...docs().filter(x => matches(q, docName(x), ownerName(x.who))).map(x => ({icon: '🪪', title: docName(x), sub: `${ownerName(x.who)} · do ${fmtD(x.until)}`, open: () => docSheet(x)})),
    ...coupons().filter(c => codeAlive(c) && matches(q, c.shop, c.what, c.code)).map(c => ({icon: c.type === 'sale' ? '🛍️' : '🎟️', title: c.shop || 'Kod', sub: c.what || '', open: () => couponSheet(c)})),
    ...repairs().filter(r => matches(q, r.title, r.tools, r.parts)).map(r => ({icon: areaIcon(r.area), title: r.title, sub: r.status === 'done' ? 'zrobione' : 'do zrobienia', open: () => repairSheet(r)})),
    ...poradnik.search(q)
  ];
}
const catIcon = c => (CATS.find(x => x[0] === c) || CATS[CATS.length - 1])[1], catName = c => (CATS.find(x => x[0] === c) || [, , ''])[2];
const docName = x => x.name || (DOC_TYPES.find(t => t[0] === x.type) || [, , 'Termin'])[2];
const areaIcon = a => (AREAS.find(x => x[0] === a) || AREAS[0])[1];

/* ---------- widok ---------- */
let host = null, offs = [], view = 'zapasy';
export function render(el) { host = el; for (const f of offs) f(); offs = COLS.map(c => on(c, draw)); offs.push(on('dom_stock', s => { if (s.loaded) seedFood(); })); draw(); }
export function leave() { for (const f of offs) f(); offs = []; host = null; }
export function showView(v) { view = v; draw(); }
export function fab() { if (view === 'zapasy') return stockSheet(); if (view === 'terminy') return addTermSheet(); if (view === 'naprawy') return repairSheet(); return poradnik.fab(); }
export function click(e) {
  const t = e.target.closest('[data-zv],[data-food],[data-stock],[data-sq],[data-doc],[data-cp],[data-rep],[data-za]'); if (!t || !host?.contains(t)) return poradnik.click(e, host);
  const d = t.dataset;
  if (d.zv) { view = d.zv; draw(); }
  else if (d.food) foodSheet(d.food);
  else if (d.stock) stockSheet(one('dom_stock', d.stock));
  else if (d.sq) { const s = one('dom_stock', d.sq), n = Math.max(0, (Number(s.qty) || 0) + Number(t.dataset.dq)); patch('dom_stock', s.id, {qty: n}); }
  else if (d.doc) docSheet(one('dom_docs', d.doc));
  else if (d.cp) couponSheet(one('dom_coupons', d.cp));
  else if (d.rep) repairSheet(one('dom_repairs', d.rep));
  else if (d.za === 'doc') docSheet();
  else if (d.za === 'code') couponSheet({type: 'code'});
  else if (d.za === 'sale') couponSheet({type: 'sale'});
  else if (d.za === 'bf') { const y = Number(today().slice(0, 4)); let bf = blackFriday(y); if (bf < today()) bf = blackFriday(y + 1); couponSheet({type: 'sale', shop: 'Black Friday', date: bf}); }
  return true;
}
function draw() {
  if (!host?.isConnected) return;
  const seg = `<div class="dom-seg" role="group" aria-label="Widok">${[['zapasy', 'Zapasy'], ['terminy', 'Terminy'], ['naprawy', 'Naprawy'], ['poradnik', 'Poradnik']].map(([v, l]) => `<button type="button" data-zv="${v}" aria-pressed="${view === v}">${l}</button>`).join('')}</div>`;
  host.innerHTML = seg + (view === 'zapasy' ? vStock() : view === 'terminy' ? vTerms() : view === 'naprawy' ? vRepairs() : poradnik.view());
  if (view === 'poradnik') poradnik.after?.(host);
}

/* --- Zapasy --- */
const qtyTxt = (f, n) => n == null ? '?' : f.type === 'wet' ? `${Math.floor(n + 1e-9)} ${plural(Math.floor(n + 1e-9), 'puszka', 'puszki', 'puszek')}` : `${(n / 1000).toLocaleString('pl-PL', {maximumFractionDigits: 1})} kg`;
function foodCard(f) {
  const p = foodPlan(f), u = foodUse(f), miss = [f.qty == null ? 'ile jest' : '', u == null ? (f.type === 'wet' ? 'gramy na posiłek' : 'gramy dziennie') : ''].filter(Boolean);
  return `<button type="button" class="dom-card${p?.orderNow ? ' warn' : ''}" data-food="${f.id}" style="text-align:left">
    <div class="dom-r1"><b>${f.type === 'wet' ? '🥫' : '🥣'} ${esc(f.name)}</b><span class="dom-badge">${p ? (p.orderNow ? 'zamów' : `do ${esc(fmtD(p.end))}`) : 'uzupełnij'}</span></div>
    ${p ? `<span class="dom-mini">Zostało ok. ${esc(qtyTxt(f, p.now))} · ${f.type === 'wet' ? `${u.toLocaleString('pl-PL', {maximumFractionDigits: 2})} puszki dziennie` : `${Math.round(u)} g dziennie`} · zamów do ${esc(fmtD(p.order))}</span>
      <div class="dom-bar${p.days <= (f.leadDays ?? 7) ? ' low' : p.days <= 2 * (f.leadDays ?? 7) ? ' near' : ''}"><i style="width:${Math.min(100, p.days / 60 * 100)}%"></i></div>
      ${p.overSwitch ? `<span class="dom-mini">⚠️ Zapas sięga za ${esc(fmtD(f.switchDate))}, gdy koty przechodzą na karmę dla dorosłych po sterylizacji. Nie kupuj więcej tej karmy.</span>` : ''}`
      : `<span class="dom-mini">Wpisz: ${esc(miss.join(' i '))}. Wtedy policzę, kiedy się skończy.</span>`}</button>`;
}
function vStock() {
  const list = stock(), byCat = CATS.map(([k, ic, l]) => [ic, l, list.filter(s => (s.cat || 'inne') === k)]).filter(x => x[2].length);
  return `<div class="dom-h2">Karma Bailey i Ivo</div>${foods().map(foodCard).join('')}
    <a class="dom-btn sm" href="${PRICES_URL}" target="_blank" rel="noopener" style="align-self:flex-start">💰 Ceny karmy (osobna strona) ›</a>
    <div class="dom-h2">Zapasy domowe</div>
    ${list.length ? byCat.map(([ic, l, its]) => `<div class="dom-card"><b>${ic} ${esc(l)}</b>${its.map(s => `<div class="dom-row"><button type="button" data-stock="${esc(s.id)}" class="t" style="flex:1;min-width:0;text-align:left"><b>${esc(s.name)}</b><span class="dom-mini">${esc([`${s.qty ?? '?'} ${s.unit || ''}`.trim(), s.min != null ? `min. ${s.min}` : '', s.lastGoodPrice ? `dobra cena ${zl(s.lastGoodPrice)}` : ''].filter(Boolean).join(' · '))}</span>${low(s) ? '<span class="dom-badge">kup</span>' : deal(s) ? '<span class="dom-badge">💡 kup więcej</span>' : ''}</button><div style="display:flex;gap:6px"><button type="button" class="dom-btn sm" data-sq="${esc(s.id)}" data-dq="-1" aria-label="Mniej: ${esc(s.name)}">−</button><button type="button" class="dom-btn sm" data-sq="${esc(s.id)}" data-dq="1" aria-label="Więcej: ${esc(s.name)}">＋</button></div></div>`).join('')}</div>`).join('')
      : `<div class="dom-card">${empty('Brak zapasów', 'Dodaj przyciskiem ＋ rzeczy, które kupujecie regularnie: papier, proszek, żwirek.', 'box')}</div>`}`;
}
const fld = (label, inner) => `<label class="dom-fld"><span>${label}</span>${inner}</label>`;
const inp = (f, v, extra = '') => `<input data-f="${f}" value="${esc(v ?? '')}" ${extra}>`;
const inZl = gr => gr != null ? (gr / 100).toFixed(2).replace('.', ',') : '';
const num = (el, f) => { const t = el.querySelector(`[data-f="${f}"]`)?.value.trim().replace(',', '.'); return t === '' || t == null ? null : Number.isFinite(Number(t)) ? Number(t) : NaN; };
const val = (el, f) => el.querySelector(`[data-f="${f}"]`)?.value.trim() ?? '';

function foodSheet(id) {
  const f = foods().find(x => x.id === id); const wet = f.type === 'wet', p = foodPlan(f), mb = maxBeforeSwitch(f);
  const el = sheet({title: (wet ? '🥫 ' : '🥣 ') + f.name, body: `
    ${p ? `<div class="dom-card ${p.orderNow ? 'warn' : 'ok'}"><b>Zostało ok. ${esc(qtyTxt(f, p.now))}</b><span class="dom-mini">Skończy się ${esc(fmtD(p.end))}. Zamów do ${esc(fmtD(p.order))} (${f.leadDays ?? 7} dni zapasu na dostawę).</span>${p.overSwitch ? `<span class="dom-mini">⚠️ Starczy dłużej niż do ${esc(fmtD(f.switchDate))}: wtedy przejście na karmę dla dorosłych po sterylizacji. Nie dokupuj tej karmy.</span>` : mb != null ? `<span class="dom-mini">Do ${esc(fmtD(f.switchDate))} potrzeba jeszcze najwyżej ${esc(qtyTxt(f, mb))}. Więcej nie kupuj, bo zostanie po zmianie karmy.</span>` : ''}</div>` : ''}
    <div class="dom-card"><b>Mam teraz</b><div class="dom-g2">${fld(wet ? 'Puszki (szt.)' : 'Kilogramy', inp('qty', f.qty == null ? '' : wet ? Math.floor(foodNow(f) ?? f.qty) : ((foodNow(f) ?? f.qty) / 1000).toFixed(1).replace('.', ','), 'inputmode="decimal"'))}${fld(wet ? 'Dokupiłem (szt.)' : 'Dokupiłem (kg)', inp('buy', '', 'inputmode="decimal" placeholder="0"'))}</div><span class="dom-mini">Policz, ile jest, albo wpisz, ile doszło. Dalej liczę sam, dzień po dniu.</span><span class="dom-mini" data-warn></span></div>
    <div class="dom-card"><b>Ile jedzą</b>
      <div class="dom-g2">${fld('Kotów', inp('cats', f.cats, 'inputmode="numeric"'))}${wet ? fld('Posiłków dziennie', inp('meals', f.meals, 'inputmode="numeric"')) : fld('Gramy na kota dziennie', inp('perDayG', f.perDayG, 'inputmode="numeric" placeholder="np. 50"'))}</div>
      ${wet ? `<div class="dom-g2">${fld('Gramy na kota na posiłek', inp('perMealG', f.perMealG, 'inputmode="numeric" placeholder="np. 60"'))}${fld('Puszka (g)', inp('canG', f.canG, 'inputmode="numeric"'))}</div>${fld('Pory karmienia (oddziel przecinkiem)', inp('times', (f.times || []).join(', ')))}`
        : fld('Pojemnik mieści (kg)', inp('containerKg', f.containerG ? String(f.containerG / 1000).replace('.', ',') : '', 'inputmode="decimal"'))}
      <span class="dom-mini">Porcje bierzcie z opakowania albo od weterynarza. Nie wpisałem ich sam, żeby niczego nie zgadywać.</span></div>
    <div class="dom-card"><b>Zmiana karmy</b><div class="dom-g2">${fld('Data zmiany', inp('switchDate', f.switchDate, 'type="date"'))}${fld('Zamawiam dni przed końcem', inp('leadDays', f.leadDays ?? 7, 'inputmode="numeric"'))}</div>
      ${fld('Nazwa karmy', inp('name', f.name))}${!wet ? fld('Nowa karma od zmiany', inp('newFood', f.newFood)) : ''}
      <a class="dom-mini" href="${PRICES_URL}" target="_blank" rel="noopener">Ceny karmy: osobna strona ›</a></div>`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const warn = () => { const b = num(el, 'buy'); const w = el.querySelector('[data-warn]'); w.textContent = '';
    if (b > 0 && mb != null && (wet ? b : b * 1000) > mb + 1e-9) w.textContent = `⚠️ To więcej, niż zjedzą do zmiany karmy (${fmtD(f.switchDate)}). Zostanie ok. ${qtyTxt(f, (wet ? b : b * 1000) - mb)}.`;
    if (!wet && b > 0) { const after = (foodNow(f) ?? 0) + b * 1000, cap = f.containerG || 7500; if (after > cap) w.textContent += ` Do pojemnika zmieści się ${(cap / 1000).toLocaleString('pl-PL')} kg, reszta zostaje w worku.`; } };
  el.addEventListener('input', warn);
  el.querySelector('[data-ok]').onclick = async () => {
    const q = num(el, 'qty'), b = num(el, 'buy') || 0;
    const nums = wet ? ['cats', 'meals', 'perMealG', 'canG', 'leadDays'] : ['cats', 'perDayG', 'leadDays'];
    if ([...nums.map(k => num(el, k)), q, b, wet ? 0 : num(el, 'containerKg')].some(Number.isNaN)) { toast('Wpisz liczby, np. 60 albo 7,5.', {bad: true}); return; }
    const ch = {name: val(el, 'name') || FOOD_DEF[f.id].name, switchDate: val(el, 'switchDate') || null};
    for (const k of nums) ch[k] = num(el, k);
    if (wet) ch.times = val(el, 'times').split(',').map(s => s.trim()).filter(Boolean).slice(0, 6); else { ch.containerG = num(el, 'containerKg') != null ? Math.round(num(el, 'containerKg') * 1000) : null; ch.newFood = val(el, 'newFood'); }
    const before = f.qty == null ? null : wet ? Math.floor(foodNow(f) ?? f.qty) : Number(((foodNow(f) ?? f.qty) / 1000).toFixed(1));
    if (q !== before || b) { const base = q == null ? (foodNow(f) ?? 0) : wet ? q : q * 1000; ch.qty = Math.round((base + (wet ? b : b * 1000)) * 100) / 100; ch.qtyAt = today(); }
    const diff = Object.fromEntries(Object.entries(ch).filter(([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify(f[k] ?? null)));
    try { if (Object.keys(diff).length) await patch('dom_stock', f.id, diff); closeSheet(); toast('Zapisano.'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  };
}

function stockSheet(s) {
  const n = !s; s = s || {cat: 'chemia', unit: 'szt.'};
  const el = sheet({title: n ? 'Nowy zapas' : s.name, body: `
    ${fld('Nazwa', inp('name', s.name, 'placeholder="np. papier toaletowy" autocomplete="off"'))}
    <div class="dom-g2">${fld('Rodzaj', `<select data-f="cat">${CATS.map(([k, ic, l]) => `<option value="${k}"${(s.cat || 'inne') === k ? ' selected' : ''}>${ic} ${l}</option>`).join('')}</select>`)}${fld('Sklep', inp('shop', s.shop, 'autocomplete="off"'))}</div>
    <div class="dom-g4">${fld('Mam', inp('qty', s.qty, 'inputmode="decimal"'))}${fld('Jednostka', inp('unit', s.unit))}${fld('Minimum', inp('min', s.min, 'inputmode="decimal"'))}</div>
    <div class="dom-g2">${fld('Zwykła cena (zł)', inp('usualPrice', inZl(s.usualPrice), 'inputmode="decimal"'))}${fld('Widzę teraz cenę (zł)', inp('seenPrice', '', 'inputmode="decimal" placeholder="np. promocja"'))}</div>
    ${s.lastGoodPrice ? `<span class="dom-mini">Najlepsza cena: ${esc(zl(s.lastGoodPrice))}${s.lastGoodAt ? ' (' + esc(fmtD(s.lastGoodAt)) + ')' : ''}.</span>` : ''}
    <label class="dom-tglrow"><span>Psuje się (nie kupuj na zapas)</span><button type="button" class="dom-tgl" role="switch" data-per aria-checked="${!!s.perishable}" aria-label="Psuje się"></button></label>
    <div data-deal></div>
    ${n ? '' : '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń</button>'}`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  let per = !!s.perishable;
  const money = f => { const t = val(el, f); return t === '' ? null : parseZl(t); };
  const show = () => { const sp = money('seenPrice'), up = money('usualPrice'); el.querySelector('[data-deal]').innerHTML = sp > 0 && up > 0 ? (sp < up ? (per ? '<div class="dom-card info"><span class="dom-mini">Taniej, ale się psuje: kup tylko tyle, ile zużyjecie.</span></div>' : `<div class="dom-card ok"><b>💡 Kup więcej</b><span class="dom-mini">${esc(zl(sp))} zamiast ${esc(zl(up))}, a rzecz się nie psuje.</span></div>`) : '<span class="dom-mini">To nie jest okazja.</span>') : ''; };
  el.addEventListener('input', show);
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-per]')) { per = !per; e.target.closest('[data-per]').setAttribute('aria-checked', per); show(); return; }
    if (e.target.closest('[data-del]')) { closeSheet(); remove('dom_stock', s.id, `Usunięto: ${s.name}`); return; }
    if (!e.target.closest('[data-ok]')) return;
    const name = val(el, 'name'); if (!name) { toast('Wpisz nazwę.', {bad: true}); return; }
    const q = num(el, 'qty'), mi = num(el, 'min'); if (Number.isNaN(q) || Number.isNaN(mi)) { toast('Ilość: wpisz liczbę.', {bad: true}); return; }
    for (const f of ['usualPrice', 'seenPrice']) if (val(el, f) && money(f) == null) { toast('Cena: wpisz liczbę, np. 12,99.', {bad: true}); return; }
    const sp = money('seenPrice');
    const next = {name, cat: val(el, 'cat'), shop: val(el, 'shop'), qty: q, unit: val(el, 'unit'), min: mi, usualPrice: money('usualPrice'), perishable: per, kind: 'item'};
    if (sp > 0) { next.seenPrice = sp; next.seenAt = today(); if (!s.lastGoodPrice || sp <= s.lastGoodPrice) { next.lastGoodPrice = sp; next.lastGoodAt = today(); } }
    try {
      if (n) await add('dom_stock', next);
      else { const ch = Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify(s[k] ?? null))); if (Object.keys(ch).length) await patch('dom_stock', s.id, ch); }
      closeSheet(); success(n ? 'Dodano zapas' : 'Zapisano');
    } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

/* --- Terminy --- */
function vTerms() {
  const d = today(), ds = docs(), live2 = coupons().filter(c => c.type !== 'sale' && codeAlive(c, d)).sort((a, b) => (a.until || '9').localeCompare(b.until || '9')), sales = coupons().filter(c => c.type === 'sale' && c.date >= d).sort((a, b) => a.date.localeCompare(b.date));
  return `<div class="dom-h2">Dokumenty</div>
    <div class="dom-card">${ds.length ? ds.map(x => { const s = docState(x, d); return `<button type="button" class="dom-row" data-doc="${esc(x.id)}" style="text-align:left;width:100%"><span style="font-size:22px">${(DOC_TYPES.find(t => t[0] === x.type) || DOC_TYPES[4])[1]}</span><span class="t"><b>${esc(docName(x))}</b><span class="dom-mini">${esc(ownerName(x.who))}${x.until ? ' · do ' + esc(fmtD(x.until)) : ''}</span></span>${s?.expired ? '<span class="dom-badge">po terminie</span>' : s?.remind ? `<span class="dom-badge">${s.left} ${plural(s.left, 'dzień', 'dni', 'dni')}</span>` : ''}</button>`; }).join('') : '<span class="dom-mini">Dowód, paszport, prawo jazdy, okres próbny w pracy. Zapisuję tylko datę, bez numerów i skanów.</span>'}
      <button type="button" class="dom-btn sm" data-za="doc" style="align-self:flex-start">＋ Termin</button>
      <span class="dom-mini">Gwarancje, umowy, OC, przegląd auta i szczepienia kotów pilnuje Budżet, więc ich tu nie ma.</span></div>
    <div class="dom-h2">Kody i cashback</div>
    <div class="dom-card">${live2.length ? live2.map(c => `<button type="button" class="dom-row" data-cp="${esc(c.id)}" style="text-align:left;width:100%"><span style="font-size:22px">${c.type === 'cashback' ? '💸' : '🎟️'}</span><span class="t"><b>${esc(c.shop || 'Sklep')}${c.code ? ' · ' + esc(c.code) : ''}</b><span class="dom-mini">${esc([c.what, c.until ? 'do ' + fmtD(c.until) : 'bez terminu'].filter(Boolean).join(' · '))}</span></span></button>`).join('') : '<span class="dom-mini">Brak ważnych kodów. Po terminie znikają same.</span>'}
      <button type="button" class="dom-btn sm" data-za="code" style="align-self:flex-start">＋ Kod</button></div>
    <div class="dom-h2">Kalendarz wyprzedaży</div>
    <div class="dom-card">${sales.length ? sales.map(c => `<button type="button" class="dom-row" data-cp="${esc(c.id)}" style="text-align:left;width:100%"><span style="font-size:22px">🛍️</span><span class="t"><b>${esc(c.shop || 'Wyprzedaż')} · ${esc(fmtD(c.date))}</b><span class="dom-mini">${esc(c.what || 'wpisz, co chcecie kupić')}</span></span></button>`).join('') : '<span class="dom-mini">Dodaj wyprzedaż i rzeczy, na które czekacie. Przypomnę kilka dni wcześniej.</span>'}
      <div class="dom-g2"><button type="button" class="dom-btn sm" data-za="sale">＋ Wyprzedaż</button><button type="button" class="dom-btn sm" data-za="bf">＋ Black Friday</button></div></div>`;
}
function addTermSheet() {
  const el = sheet({title: 'Dodaj', body: `<div style="display:flex;flex-direction:column;gap:8px"><button type="button" class="dom-btn" data-t="doc">🪪 Termin dokumentu</button><button type="button" class="dom-btn" data-t="code">🎟️ Kod albo cashback</button><button type="button" class="dom-btn" data-t="sale">🛍️ Wyprzedaż</button></div>`});
  el.addEventListener('click', e => { const t = e.target.closest('[data-t]')?.dataset.t; if (t === 'doc') docSheet(); else if (t) couponSheet({type: t}); });
}
function docSheet(x) {
  const n = !x; x = x || {type: 'dowod'};
  const el = sheet({title: n ? 'Termin dokumentu' : docName(x), body: `
    ${fld('Rodzaj', `<select data-f="type">${DOC_TYPES.map(([k, ic, l]) => `<option value="${k}"${x.type === k ? ' selected' : ''}>${ic} ${l}</option>`).join('')}</select>`)}
    ${fld('Nazwa (opcjonalnie)', inp('name', x.name, 'placeholder="np. okres próbny w nowej pracy" autocomplete="off"'))}
    <div class="dom-g2">${fld('Czyj', `<select data-f="who">${ownerOpts().filter(o => o[0] !== 'ab').map(([k, l]) => `<option value="${esc(k)}"${x.who === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`)}${fld('Ważny do', inp('until', x.until, 'type="date"'))}</div>
    ${fld('Przypomnij dni wcześniej', inp('remindDays', x.remindDays ?? '', `inputmode="numeric" placeholder="${(DOC_TYPES.find(t => t[0] === x.type) || DOC_TYPES[4])[3]}"`))}
    <div class="dom-card info"><span class="dom-mini">Nie wpisuj numeru dokumentu ani zdjęć. Wystarczy data.</span></div>
    ${n ? '' : '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń</button>'}`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-del]')) { closeSheet(); remove('dom_docs', x.id, 'Usunięto termin'); return; }
    if (!e.target.closest('[data-ok]')) return;
    if (!val(el, 'until')) { toast('Wpisz datę.', {bad: true}); return; }
    const rd = num(el, 'remindDays'); if (Number.isNaN(rd)) { toast('Dni: wpisz liczbę.', {bad: true}); return; }
    const next = {type: val(el, 'type'), name: val(el, 'name'), who: val(el, 'who'), until: val(el, 'until'), remindDays: rd};
    try { if (n) await add('dom_docs', next); else await patch('dom_docs', x.id, next); closeSheet(); success('Zapisano termin'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}
function couponSheet(c) {
  const n = !c.id, sale = c.type === 'sale';
  const el = sheet({title: n ? (sale ? 'Wyprzedaż' : 'Kod rabatowy') : (c.shop || 'Kod'), body: `
    ${sale ? '' : `<div class="dom-seg" role="group">${[['code', 'Kod'], ['cashback', 'Cashback']].map(([k, l]) => `<button type="button" data-ct="${k}" aria-pressed="${(c.type || 'code') === k}">${l}</button>`).join('')}</div>`}
    ${fld(sale ? 'Wyprzedaż / sklep' : 'Sklep', inp('shop', c.shop, 'autocomplete="off"'))}
    ${sale ? `<div class="dom-g2">${fld('Data', inp('date', c.date, 'type="date"'))}${fld('Przypomnij dni wcześniej', inp('remindDays', c.remindDays ?? 3, 'inputmode="numeric"'))}</div>${fld('Co chcemy kupić', `<textarea data-f="what" rows="3">${esc(c.what || '')}</textarea>`)}<span class="dom-mini">Daty wyprzedaży sprawdź w sklepie. Black Friday wypada w piątek po czwartym czwartku listopada.</span>`
      : `${fld('Kod', inp('code', c.code, 'autocomplete="off" autocapitalize="characters"'))}<div class="dom-g2">${fld('Na co / ile', inp('what', c.what, 'placeholder="np. −15% na buty"'))}${fld('Ważny do', inp('until', c.until, 'type="date"'))}</div>`}
    ${n ? '' : '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń</button>'}`,
    foot: `${!sale && c.code ? '<button type="button" class="dom-btn" data-copy>Kopiuj kod</button>' : '<button type="button" class="dom-btn" data-close>Anuluj</button>'}<button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  let type = c.type || 'code';
  el.addEventListener('click', async e => {
    const t = e.target.closest('[data-ct]'); if (t) { type = t.dataset.ct; el.querySelectorAll('[data-ct]').forEach(b => b.setAttribute('aria-pressed', b === t)); return; }
    if (e.target.closest('[data-copy]')) { try { await navigator.clipboard.writeText(c.code); toast('Kod skopiowany.'); } catch { toast('Nie udało się skopiować.', {bad: true}); } return; }
    if (e.target.closest('[data-del]')) { closeSheet(); remove('dom_coupons', c.id, 'Usunięto'); return; }
    if (!e.target.closest('[data-ok]')) return;
    if (!val(el, 'shop')) { toast('Wpisz nazwę.', {bad: true}); return; }
    if (sale && !val(el, 'date')) { toast('Wpisz datę.', {bad: true}); return; }
    const next = sale ? {type: 'sale', shop: val(el, 'shop'), date: val(el, 'date'), remindDays: num(el, 'remindDays') || 0, what: val(el, 'what')} : {type, shop: val(el, 'shop'), code: val(el, 'code'), what: val(el, 'what'), until: val(el, 'until') || null};
    try { if (n) await add('dom_coupons', next); else await patch('dom_coupons', c.id, next); closeSheet(); success('Zapisano'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

/* --- Naprawy --- */
function vRepairs() {
  const list = repairs();
  return `${list.length ? `<div class="dom-card">${list.map(r => `<button type="button" class="dom-row" data-rep="${esc(r.id)}" style="text-align:left;width:100%"><div class="dom-ph">${r.after?.[0] || r.before?.[0] ? `<img src="${blob((r.after?.[0] || r.before[0]).thumbId)}" alt="" style="width:100%;height:100%;object-fit:cover">` : areaIcon(r.area)}</div><span class="t"><b>${esc(r.title)}</b><span class="dom-mini">${esc([r.status === 'done' ? '✓ zrobione' + (r.doneAt ? ' ' + fmtD(r.doneAt) : '') : 'do zrobienia', r.cost ? zl(r.cost) : ''].filter(Boolean).join(' · '))}</span></span>${r.area && r.area !== 'inne' ? `<span class="dom-badge">${areaIcon(r.area)}</span>` : ''}</button>`).join('')}</div>`
    : `<div class="dom-card">${empty('Brak napraw', 'Cieknący kran, luźny zawias, skrzypiące drzwi: dodaj przyciskiem ＋ i zapisz kroki, narzędzia i koszt.', 'calc')}</div>`}
    <div class="dom-card info"><b>⚡🔥💧 Prąd, gaz, woda</b><span class="dom-mini">Przy tych naprawach karta pokaże wyraźnie, kiedy wezwać fachowca. Gaz: niczego nie naprawiaj sam.</span></div>`;
}
const photoRow = (arr, k) => `<div class="dom-phs">${(arr || []).map((p, i) => `<div class="dom-phx"><img src="${blob(p.thumbId)}" alt=""><button type="button" data-rmph="${k}:${i}" aria-label="Usuń zdjęcie">×</button></div>`).join('')}<button type="button" class="dom-phadd" data-addph="${k}">📷<span>Dodaj</span></button></div>`;
function repairSheet(r) {
  const n = !r; const d = r ? {...r, before: [...(r.before || [])], after: [...(r.after || [])]} : {area: 'inne', status: 'todo', before: [], after: []};
  const body = () => `
    ${fld('Co naprawić', inp('title', d.title, 'placeholder="np. cieknący kran w kuchni" autocomplete="off"'))}
    <div class="dom-fld"><span>Rodzaj</span><div class="dom-seg" role="group">${AREAS.map(([k, ic, l]) => `<button type="button" data-area="${k}" aria-pressed="${d.area === k}">${ic} ${k === 'inne' ? 'Inne' : l}</button>`).join('')}</div></div>
    ${PRO[d.area] ? `<div class="dom-card warn"><b>Kiedy wezwać fachowca</b><span class="dom-mini" style="white-space:normal">${esc(PRO[d.area])}</span></div>` : ''}
    ${fld('Kroki (każdy w nowej linii)', `<textarea data-f="steps" rows="5" placeholder="1. Zakręć wodę pod zlewem&#10;2. …">${esc(d.steps || '')}</textarea>`)}
    <button type="button" class="dom-btn sm" data-ai hidden>✨ Podpowiedz kroki (AI)</button>
    <div class="dom-g2">${fld('Narzędzia', inp('tools', d.tools))}${fld('Części', inp('parts', d.parts))}</div>
    <div class="dom-g2">${fld('Koszt (zł)', inp('cost', inZl(d.cost), 'inputmode="decimal"'))}${fld('Stan', `<select data-f="status"><option value="todo"${d.status !== 'done' ? ' selected' : ''}>do zrobienia</option><option value="done"${d.status === 'done' ? ' selected' : ''}>zrobione</option></select>`)}</div>
    <div class="dom-fld"><span>Zdjęcie przed</span>${photoRow(d.before, 'before')}</div>
    <div class="dom-fld"><span>Zdjęcie po</span>${photoRow(d.after, 'after')}</div>
    ${n ? '' : '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń</button>'}`;
  const el = sheet({title: n ? 'Nowa naprawa' : d.title, body: `<div data-b style="display:flex;flex-direction:column;gap:12px">${body()}</div>`, foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const grab = () => { for (const f of ['title', 'steps', 'tools', 'parts', 'status']) d[f] = val(el, f); const c = val(el, 'cost'); d.cost = c === '' ? null : parseZl(c); };
  const redraw = () => { grab(); el.querySelector('[data-b]').innerHTML = body(); aiBtn(); };
  const aiBtn = () => import('./dom-ai.js').then(async A => { if (await A.ai() && el.isConnected && A.repair) el.querySelector('[data-ai]')?.removeAttribute('hidden'); }).catch(() => {});
  aiBtn();
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-area]'); if (a) { d.area = a.dataset.area; redraw(); return; }
    const ad = e.target.closest('[data-addph]'); if (ad) { const files = await pickFiles({camera: true}); for (const f of files) { try { d[ad.dataset.addph].push(await uploadPhoto(f)); } catch { toast('Nie udało się wgrać zdjęcia.', {bad: true}); } } redraw(); return; }
    const rm = e.target.closest('[data-rmph]'); if (rm) { const [k, i] = rm.dataset.rmph.split(':'); d[k].splice(Number(i), 1); redraw(); return; }
    if (e.target.closest('[data-ai]')) { grab(); if (!d.title) { toast('Najpierw wpisz, co naprawić.', {bad: true}); return; } (await import('./dom-ai.js')).repair(d, el, v => { for (const [k, x] of Object.entries(v)) { const f = el.querySelector(`[data-f="${k}"]`); if (f) f.value = x; } }); return; }
    if (e.target.closest('[data-del]')) { closeSheet(); remove('dom_repairs', r.id, 'Usunięto naprawę'); return; }
    if (!e.target.closest('[data-ok]')) return;
    grab(); if (!d.title) { toast('Wpisz, co naprawić.', {bad: true}); return; }
    if (val(el, 'cost') && d.cost == null) { toast('Koszt: wpisz liczbę.', {bad: true}); return; }
    const clean = ps => ps.map(p => ({assetId: p.assetId, thumbId: p.thumbId, sha: p.sha || null}));
    const next = {title: d.title, area: d.area, steps: d.steps, tools: d.tools, parts: d.parts, cost: d.cost, status: d.status, before: clean(d.before), after: clean(d.after), doneAt: d.status === 'done' ? (r?.doneAt || today()) : null};
    try {
      if (n) await add('dom_repairs', next);
      else { const ch = Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify(r[k] ?? null))); if (Object.keys(ch).length) await patch('dom_repairs', r.id, ch); }
      closeSheet(); success(d.status === 'done' && r?.status !== 'done' ? 'Naprawione!' : 'Zapisano');
    } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}
export {foods, stock};

/* „Dom” › 🏷️ Sprzedaż: tablica, karta ogłoszenia, ceny i obniżki, odpowiedzi dla kupujących, wysyłka, zysk, rozliczenie z rodziną,
   licznik podatkowy, zestawy, sesja zdjęć, „Czy to się opłaca?”.

   dom_sales/{id}: itemIds [id z dom_items] (1 rzecz albo zestaw), title, stage (STAGES), portal ('vinted'|'olx'|'allegro'), url (https),
     desc, keywords, price, minPrice (grosze), comps [grosze: ceny podobnych ofert], likes (liczba), listedAt, refreshedAt, priceChangedAt (RRRR-MM-DD),
     priceHistory [{d, price}], shots {przod: true, ...}, fragile (bool),
     soldAt, soldPrice, packCost, otherCost (grosze), seller ('a'|'b'), taxKind ('private'|'resale'|'print'),
     famShare (procent dla rodziny, gdy właściciel to 'fam:<imię>'), settled (bool), settledAt, setId (id zestawu, w którym jest ta rzecz),
     snoozeUntil (RRRR-MM-DD: „Przypomnij później”), source ('szafa'|'mail'|null), fromItem (id w items Szafy), giveAway (true: do oddania)
   dom_ideas/{id}: name, type ('usluga'|'produkt'|'plik'|'odsprzedaz'), price, cost, startCost, goal (grosze), hours (liczba),
     test {plan, success, until, result, resultAt, inquiries (liczba zapytań)}, note, fromPrint (dom_prints: test popytu wydruku)
   dom_settings/main: discDays (14), discPct (10), relistDays (30), startPct (110), minPct (80), famShare (50), myRate (grosze/h), eurRate (zł za 1 €) */
import {esc, live, one, on, add, patch, remove, toast, success, sheet, closeSheet, empty, me, pname, settings, setSetting, zl, parseZl, grosze,
  fmtD, today, addDays, daysBetween, safeUrl, plural, blob, uploadPhoto, pickFiles, decodeImg, toJpeg, use, matches, ask} from './wspolne.js';
import {items, kindIcon, kindName, ownerName, itemSheet, addItemSheet, boxOf, CONDS} from './dom-pudla.js';
import {PIT, DAC7, CARRIERS, CARRIER_LINKS, fitSize, pitFreeFrom, CHECKED} from './dom-zasady.js';
import './dom-szafa.js';
import * as znajdz from './dom-znajdz.js';

export const STAGES = [['pomysl', '💡', 'Pomysł'], ['zdjecia', '📷', 'Do zdjęć'], ['gotowe', '✅', 'Gotowe'], ['wystawione', '🛍️', 'Wystawione'],
  ['wyslac', '📦', 'Do wysłania'], ['sprzedane', '💰', 'Sprzedane'], ['oddane', '🎁', 'Oddane'], ['wyrzucone', '🗑️', 'Wyrzucone']];
const MAIN = STAGES.slice(0, 6).map(s => s[0]);
export const PORTALS = [['vinted', 'Vinted'], ['olx', 'OLX'], ['allegro', 'Allegro Lokalnie']];
const portalName = p => (PORTALS.find(x => x[0] === p) || [, ''])[1];
const TAXK = [['private', 'Prywatna rzecz'], ['resale', 'Kupione na odsprzedaż'], ['print', 'Wydruk 3D na sprzedaż']];
const COLS = ['dom_sales', 'dom_items', 'dom_ideas', 'dom_settings', 'items', 'worn'];

/* ---------- ustawienia sprzedaży ---------- */
export const SDEF = {discDays: 14, discPct: 10, relistDays: 30, startPct: 110, minPct: 80, famShare: 50, myRate: null, eurRate: null};
export const sset = () => { const s = settings(); const o = {}; for (const k of Object.keys(SDEF)) o[k] = s[k] ?? SDEF[k]; return o; };

/* ---------- obliczenia (czyste funkcje, sprawdzane w testach) ---------- */
export const median = a => { const s = a.filter(x => x > 0).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : grosze((s[m - 1] + s[m]) / 2); };
const roundZl = gr => Math.max(100, Math.round(gr / 100) * 100);
export function proposePrice(comps, st = sset()) { const m = median(comps); if (m == null) return null; return {median: m, start: roundZl(m * st.startPct / 100), min: roundZl(m * st.minPct / 100)}; }
/* obniżka: −discPct%, zaokrąglona do pełnych złotych, nigdy poniżej ceny minimalnej */
export function discounted(price, min, pct = sset().discPct) { if (!(price > 0)) return null; let n = Math.floor(price * (100 - pct) / 10000) * 100; if (n >= price) n = price - 100; if (min > 0 && n < min) n = min; return n < price ? n : null; }
export const profit = s => s.soldPrice != null ? s.soldPrice - (s.packCost || 0) - (s.otherCost || 0) : null;
/* część dla rodziny (właściciel 'fam:…'); reszta zostaje u nas */
export function famPart(s, owner) { if (!owner?.startsWith('fam:')) return 0; const p = profit(s); if (p == null) return 0; return grosze(p * (s.famShare ?? sset().famShare) / 100); }
/* „Czy to się opłaca?” */
export function ideaCalc(i, myRate) {
  const unit = (i.price ?? 0) - (i.cost ?? 0), hours = Number(i.hours) || 0;
  return {unit, perHour: hours > 0 ? grosze(unit / hours) : null, toGoal: unit > 0 && i.goal > 0 ? Math.ceil(i.goal / unit) : null,
    payback: unit > 0 && i.startCost > 0 ? Math.ceil(i.startCost / unit) : (i.startCost > 0 ? null : 0), vsRate: myRate > 0 && hours > 0 ? grosze(unit / hours) - myRate : null};
}

/* ---------- dane pomocnicze ---------- */
export const sales = () => live('dom_sales');
const visible = () => { const sets = new Set(sales().filter(s => s.itemIds?.length > 1).map(s => s.id)); return sales().filter(s => !(s.setId && sets.has(s.setId))); };
export const itemsOf = s => (s.itemIds || []).map(id => one('dom_items', id)).filter(Boolean);
export const firstItem = s => itemsOf(s)[0] || null;
export const saleOfItem = itemId => sales().find(s => (s.itemIds || []).includes(itemId) && s.itemIds.length === 1);
const titleOf = s => s.title || firstItem(s)?.name || 'Bez nazwy';
const photoOf = s => itemsOf(s).flatMap(i => i.photos || [])[0];
const ownerOf = s => firstItem(s)?.owner || null;
const stageName = st => (STAGES.find(x => x[0] === st) || [, , ''])[2];
const nextStage = st => MAIN[MAIN.indexOf(st) + 1] || null;
const thisMonth = () => today().slice(0, 7), thisYear = () => today().slice(0, 4);
const lastChange = s => [s.priceChangedAt, s.refreshedAt, s.listedAt].filter(Boolean).sort().pop();

/* podpowiedź: przecenić / wystawić od nowa */
export function advice(s, st = sset(), d = today()) {
  if (s.stage !== 'wystawione' || !s.listedAt) return null;
  const since = daysBetween(lastChange(s) || s.listedAt, d), age = daysBetween(s.refreshedAt || s.listedAt, d);
  if (!(s.likes > 0) && age >= st.relistDays) return {kind: 'relist', text: `${age} dni bez polubień: wystaw od nowa`};
  if (since >= st.discDays) { const n = discounted(s.price, s.minPrice, st.discPct); if (n != null) return {kind: 'disc', price: n, text: `${since} dni bez zmian: przeceń na ${zl(n, {short: true})}${s.likes > 0 ? ' (ma polubienia, więc tylko przecena)' : ''}`}; if (s.minPrice && s.price <= s.minPrice) return {kind: 'atmin', text: 'Już na cenie minimalnej'}; }
  return null;
}
/* sprawy na dziś */
export function tasks(d = today()) {
  const out = [];
  for (const s of visible()) {
    if (s.snoozeUntil && s.snoozeUntil > d) continue;
    if (s.stage === 'wyslac') out.push({id: 's:' + s.id, icon: '📦', text: `Wyślij: ${titleOf(s)}`, act: 'Otwórz', run: () => saleSheet(s.id), snooze: () => snooze(s)});
    const a = advice(s, sset(), d);
    if (a && a.kind !== 'atmin') out.push({id: 'a:' + s.id, icon: a.kind === 'disc' ? '🏷️' : '🔁', text: `${titleOf(s)}: ${a.text}`, act: a.kind === 'disc' ? 'Przeceń' : 'Odświeżone', run: () => applyAdvice(s, a), snooze: () => snooze(s)});
  }
  for (const s of sales()) if (s.stage === 'sprzedane' && !s.settled && ownerOf(s)?.startsWith('fam:') && famPart(s, ownerOf(s)) > 0 && !(s.snoozeUntil > d))
    out.push({id: 'f:' + s.id, icon: '🤝', text: `Oddaj ${zl(famPart(s, ownerOf(s)))} dla: ${ownerName(ownerOf(s))} (${titleOf(s)})`, act: 'Rozliczone', run: () => patch('dom_sales', s.id, {settled: true, settledAt: today()}).then(() => success('Rozliczone')), snooze: () => snooze(s)});
  return out;
}
const snooze = s => patch('dom_sales', s.id, {snoozeUntil: addDays(today(), 3)}).then(() => toast('Przypomnę za 3 dni.'));
async function applyAdvice(s, a) {
  if (a.kind === 'disc') await setPrice(s, a.price, 'Przecenione');
  else { await patch('dom_sales', s.id, {refreshedAt: today()}); toast('Zapisane: wystawione od nowa.'); }
}
async function setPrice(s, price, msg = 'Zapisano cenę') {
  const h = [...(s.priceHistory || [])]; if (s.price != null && s.price !== price) h.push({d: today(), price: s.price});
  await patch('dom_sales', s.id, {price, priceChangedAt: today(), priceHistory: h}); toast(`${msg}: ${zl(price, {short: true})}`);
}

/* ---------- tworzenie ---------- */
export async function sellItem(itemId, extra = {}) {
  const ex = saleOfItem(itemId); if (ex) return ex.id;
  const it = one('dom_items', itemId);
  return add('dom_sales', {itemIds: [itemId], stage: it?.photos?.length ? 'gotowe' : 'zdjecia', portal: suggestPortal([it]).portal, likes: 0, priceHistory: [], shots: {}, taxKind: 'private', ...extra});
}

/* ---------- podpowiedź portalu ---------- */
export function suggestPortal(list) {
  const its = list.filter(Boolean), k = its[0]?.kind, kg = its.reduce((a, i) => a + (i.weightG || 0), 0) / 1000;
  const big = its.some(i => Math.max(i.dims?.l || 0, i.dims?.w || 0, i.dims?.h || 0) > 64);
  if (big || kg > 20) return {portal: 'olx', why: 'Duże albo ciężkie: najprościej z odbiorem osobistym na OLX.'};
  if (['ubranie', 'buty', 'kosmetyki'].includes(k)) return {portal: 'vinted', why: 'Ubrania, buty i kosmetyki najczęściej kupuje się na Vinted.'};
  if (['elektronika', 'narzedzia', 'sport', 'dom', 'kable'].includes(k)) return {portal: 'olx', why: 'Takie rzeczy ludzie szukają lokalnie na OLX (można obejrzeć przy odbiorze).'};
  if (['ksiazka', 'gra', 'zabawka', 'dekoracja', 'kot', 'wydruk'].includes(k)) return {portal: 'vinted', why: 'Małe i lekkie: łatwo wysłać paczkomatem, dobrze schodzą na Vinted.'};
  return {portal: 'olx', why: 'Uniwersalnie: OLX, z wysyłką albo odbiorem.'};
}

/* ---------- lista ujęć ---------- */
export const SHOTS = {
  ubranie: [['przod', 'przód'], ['tyl', 'tył'], ['metka', 'metka'], ['sklad', 'skład'], ['detal', 'detal / materiał'], ['wada', 'wada (jeśli jest)']],
  buty: [['bok', 'z boku'], ['para', 'para z góry'], ['podeszwa', 'podeszwa'], ['wnetrze', 'wkładka / rozmiar'], ['wada', 'wada (jeśli jest)']],
  ksiazka: [['okladka', 'okładka'], ['tyl', 'tył'], ['grzbiet', 'grzbiet'], ['srodek', 'środek / stan kartek']],
  gra: [['przod', 'pudełko z przodu'], ['tyl', 'tył'], ['zawartosc', 'zawartość'], ['plyta', 'płyta / kartridż']],
  zabawka: [['calosc', 'całość'], ['elementy', 'wszystkie elementy'], ['pudelko', 'pudełko / instrukcja'], ['wada', 'braki (jeśli są)']],
  elektronika: [['przod', 'przód'], ['tyl', 'tył'], ['dziala', 'włączone / działa'], ['akcesoria', 'kable i akcesoria'], ['numer', 'tabliczka modelu (bez numeru seryjnego)'], ['wada', 'wada (jeśli jest)']],
  _: [['calosc', 'całość'], ['detal', 'z bliska'], ['skala', 'w porównaniu z czymś (skala)'], ['wada', 'wada (jeśli jest)']]
};
const shotsFor = k => SHOTS[k] || (k === 'kable' || k === 'narzedzia' ? SHOTS.elektronika : SHOTS._);

/* ---------- ogłoszenie z szablonu (gdy AI niedostępne) ---------- */
export function templateListing(list) {
  const its = list.filter(Boolean); if (!its.length) return {title: '', desc: '', keywords: ''};
  const one1 = its.length === 1, i = its[0], cond = c => (CONDS.find(x => x[0] === c) || [, ''])[1];
  const title = one1 ? [i.name, i.brand && !norm(i.name).includes(norm(i.brand)) ? i.brand : '', i.size ? 'rozm. ' + i.size : ''].filter(Boolean).join(' ') : `Zestaw: ${its.length} ${plural(its.length, 'rzecz', 'rzeczy', 'rzeczy')} (${its.map(x => x.name).filter(Boolean).slice(0, 3).join(', ')}${its.length > 3 ? '…' : ''})`;
  const line = x => [x.name, x.brand ? `marka: ${x.brand}` : '', x.size ? `rozmiar: ${x.size}` : '', x.condition ? `stan: ${cond(x.condition).toLowerCase()}` : '',
    x.dims && (x.dims.l || x.dims.w || x.dims.h) ? `wymiary: ${[x.dims.l, x.dims.w, x.dims.h].filter(Boolean).join(' × ')} cm` : '', x.flaws ? `wady: ${x.flaws}` : (['nowy', 'jaknowy', 'dobry'].includes(x.condition) ? 'bez wad' : '')].filter(Boolean).join(', ');
  const desc = one1 ? [i.name, i.brand && `Marka: ${i.brand}.`, i.size && `Rozmiar: ${i.size}.`, i.condition && `Stan: ${cond(i.condition).toLowerCase()}.`,
    i.dims && (i.dims.l || i.dims.w || i.dims.h) && `Wymiary: ${[i.dims.l, i.dims.w, i.dims.h].filter(Boolean).join(' × ')} cm.`, i.weightG && `Waga: ok. ${i.weightG >= 1000 ? (i.weightG / 1000).toLocaleString('pl-PL') + ' kg' : i.weightG + ' g'}.`,
    i.flaws ? `Wady: ${i.flaws}.` : (['nowy', 'jaknowy', 'dobry'].includes(i.condition) ? 'Bez widocznych wad.' : ''), 'Wysyłka w ciągu 1–2 dni.'].filter(Boolean).join('\n')
    : `W zestawie:\n${its.map(x => '• ' + line(x)).join('\n')}\nSprzedaję razem. Wysyłka w ciągu 1–2 dni.`;
  const kw = [...new Set(its.flatMap(x => [x.brand, kindName(x.kind), x.size && 'rozmiar ' + x.size, ...(x.name || '').split(/\s+/).filter(w => w.length > 3)]).filter(Boolean).map(w => w.toLowerCase()))].slice(0, 10).join(', ');
  return {title: title.slice(0, 80), desc, keywords: kw};
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* ---------- kontrola przed wystawieniem ---------- */
const lev = (a, b) => { const m = a.length, n = b.length, d = Array.from({length: m + 1}, (_, i) => [i, ...Array(n).fill(0)]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; };
const KIND_WORDS = {buty: ['buty', 'sneakers', 'kozaki', 'trampki', 'sandaly', 'klapki', 'botki'], ksiazka: ['ksiazka', 'powiesc', 'podrecznik', 'komiks'], gra: ['gra ', 'ps4', 'ps5', 'xbox', 'switch', 'planszowa'],
  elektronika: ['telefon', 'sluchawki', 'tablet', 'laptop', 'konsola', 'glosnik', 'aparat'], kable: ['kabel', 'ladowarka', 'przejsciowka', 'zasilacz'], ubranie: ['kurtka', 'sukienka', 'spodnie', 'bluza', 'koszula', 'sweter', 'plaszcz', 't-shirt', 'spodnica']};
export function checkListing(s) {
  const its = itemsOf(s), w = [];
  if (!its.some(i => i.photos?.length)) w.push('Brak zdjęć');
  for (const i of its) {
    const n = its.length > 1 ? ` (${i.name || 'rzecz'})` : '';
    if (['ubranie', 'buty'].includes(i.kind) && !i.size) w.push('Brak rozmiaru' + n);
    if (!(i.dims && (i.dims.l || i.dims.w || i.dims.h))) w.push('Brak wymiarów' + n);
    if (!i.brand && ['ubranie', 'buty', 'elektronika', 'kosmetyki'].includes(i.kind)) w.push('Brak marki' + n);
    if (!i.condition) w.push('Brak stanu' + n);
    if (['slady', 'naprawa', 'czesci'].includes(i.condition) && !i.flaws) w.push('Stan wskazuje wady, ale nie ma ich opisu' + n);
    if (!i.kind) w.push('Brak rodzaju (kategorii)' + n);
    else { const nm = ' ' + norm(i.name) + ' '; for (const [k, ws] of Object.entries(KIND_WORDS)) if (k !== i.kind && ws.some(x => nm.includes(x)) && !(KIND_WORDS[i.kind] || []).some(x => nm.includes(x))) { w.push(`Rodzaj „${kindName(i.kind)}”, a nazwa wskazuje na „${kindName(k)}”` + n); break; } }
    if (i.brand) { const b = i.brand.trim(), bl = b.toLowerCase(); const known = [...new Set([...live('items').map(x => x.label?.brand || x.brand), ...items().filter(x => x.id !== i.id).map(x => x.brand)].filter(Boolean).map(x => String(x).trim()))]; if (!known.some(k => k.toLowerCase() === bl)) { const near = known.find(k => lev(k.toLowerCase(), bl) <= (b.length > 6 ? 2 : 1)); if (near) w.push(`Marka „${b}”: czy chodziło o „${near}”?` + n); } }
  }
  if (!(s.price > 0)) w.push('Brak ceny');
  if (!s.desc) w.push('Brak opisu');
  return w;
}

/* ---------- wysyłka i opakowanie ---------- */
function shipAdvice(s) {
  const its = itemsOf(s); if (!its.length) return '';
  let dims = its[0].dims, g = its.reduce((a, i) => a + (i.weightG || 0), 0);
  if (its.length > 1) { const all = its.map(i => [i.dims?.l, i.dims?.w, i.dims?.h].map(Number)); if (all.some(d => d.some(x => !(x > 0)))) dims = null; else { const so = all.map(d => d.sort((a, b) => b - a)); dims = {l: Math.max(...so.map(d => d[0])), w: Math.max(...so.map(d => d[1])), h: so.reduce((a, d) => a + d[2], 0)}; } }
  const k = its[0].kind, fr = s.fragile || ['elektronika', 'dekoracja'].includes(k);
  const pack = fr ? 'Karton, rzecz owinięta folią bąbelkową, puste miejsca wypełnione (gazeta, wypełniacz). Napisz „Ostrożnie”.'
    : ['ubranie', 'kosmetyki'].includes(k) ? 'Foliopak albo szara koperta; ubranie złożone w woreczek, żeby nie zamokło.'
    : k === 'buty' ? 'Pudełko po butach w kartonie albo w grubym foliopaku.'
    : ['ksiazka', 'gra'].includes(k) ? 'Koperta bąbelkowa albo mały karton, rogi zabezpieczone.' : 'Karton dopasowany do rzeczy, bez luzów.';
  const rows = CARRIERS.map(c => { const f = fitSize(c, dims, g); return `<div class="dom-row"><span class="t"><b>${esc(c.name)}</b><span class="dom-mini">${f === null ? 'wpisz wymiary rzeczy, żeby dobrać gabaryt' : f === false ? 'nie mieści się w największym gabarycie' : `gabaryt ${esc(f.n)} (do ${f.d.join('×')} cm, ${f.kg} kg)`}</span></span><a class="dom-mini" href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener">źródło</a></div>`; }).join('');
  return `<div class="dom-card"><b>📦 Opakowanie i przewoźnik</b><span class="dom-mini">${esc(pack)}</span>
    <label class="dom-tglrow"><span>Kruche</span><button type="button" class="dom-tgl" role="switch" data-fr aria-checked="${!!s.fragile}" aria-label="Kruche"></button></label>
    ${rows}${CARRIER_LINKS.map(l => `<div class="dom-row"><span class="t"><span class="dom-mini">${esc(l.name)}</span></span><a class="dom-mini" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">strona</a></div>`).join('')}
    <span class="dom-mini">Wymiary z zapasem 2 cm na opakowanie. Gabaryty sprawdzone ${esc(fmtD(CHECKED))}. Wybór przewoźnika zależy też od tego, co oferuje portal.</span></div>`;
}

/* ---------- gotowe odpowiedzi dla kupujących ---------- */
function replies(s, offer) {
  const sel = s.seller || settings().sellers[s.portal] || me() || 'a', w = sel === 'b' ? 'wdzięczna' : 'wdzięczny', t = titleOf(s);
  const r = [['Dostępność', `Dzień dobry! Tak, ${t} jest dostępne. Wysyłam w ciągu 1–2 dni od zakupu.`],
    ['Rezerwacja', `Mogę zarezerwować do ${fmtD(addDays(today(), 2))}. Jeśli do tego dnia nie będzie zakupu, ogłoszenie wraca do sprzedaży.`],
    ['Prośba o opinię', `Dziękuję za zakup! Jeśli wszystko jest w porządku, będę ${w} za opinię 🙂`]];
  if (offer > 0 && s.price > 0) {
    const min = s.minPrice || 0;
    if (offer >= s.price) r.splice(1, 0, ['Negocjacja', `Dziękuję, ${zl(offer, {short: true})} jest w porządku. Zapraszam do zakupu.`]);
    else if (offer >= min) { const c = Math.max(min, Math.round((offer + s.price) / 200) * 100); r.splice(1, 0, ['Negocjacja', c > offer ? `Dziękuję za propozycję! Mogę zejść do ${zl(c, {short: true})}.` : `Dziękuję, zgoda na ${zl(offer, {short: true})}.`]); }
    else r.splice(1, 0, ['Negocjacja', `Dziękuję za propozycję, ale najniżej mogę zejść do ${zl(min, {short: true})}.`]);
  }
  return r;
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Skopiowane.'); } catch { toast('Nie udało się skopiować. Zaznacz tekst i skopiuj ręcznie.', {bad: true}); } }

/* ======================================================================== zakładka */
let host = null, view = 'board', stage = 'wystawione', offs = [];
export function render(el) { host = el; for (const f of offs) f(); offs = COLS.map(c => on(c, draw)); draw(); }
export function leave() { for (const f of offs) f(); offs = []; host = null; }
export function fab() { if (view === 'ideas') return ideaSheet(); newSaleSheet(); }
export function search(q) {
  return sales().filter(s => matches(q, titleOf(s), s.desc, s.keywords, portalName(s.portal), ...itemsOf(s).map(i => [i.name, i.brand]))).map(s => ({icon: '🏷️', title: titleOf(s), sub: `${stageName(s.stage)}${s.price ? ' · ' + zl(s.price, {short: true}) : ''}`, open: () => saleSheet(s.id)}));
}

function draw() {
  if (!host?.isConnected) return;
  const vis = visible(), cnt = st => vis.filter(s => s.stage === st).length;
  const sold = sales().filter(s => s.stage === 'sprzedane' && (s.soldAt || '').startsWith(thisMonth()));
  const mProfit = sold.reduce((a, s) => a + (profit(s) || 0) - famPart(s, ownerOf(s)), 0);
  const seg = `<div class="dom-seg" role="group" aria-label="Widok">${[['board', 'Tablica'], ['find', 'Znajdź'], ['money', 'Pieniądze'], ['ideas', 'Opłaca się?']].map(([v, l]) => `<button type="button" data-sv="${v}" aria-pressed="${view === v}">${l}</button>`).join('')}</div>`;
  const kpis = `<div class="dom-kpis"><div class="dom-kpi k-sk"><div class="l">Wystawione</div><div class="v">${cnt('wystawione')}</div></div><div class="dom-kpi k-am"><div class="l">Do wysłania</div><div class="v">${cnt('wyslac')}</div></div><div class="dom-kpi k-em"><div class="l">Zysk w ${MONTHS[new Date().getMonth()]}</div><div class="v" style="font-size:18px">${zl(mProfit, {short: true})}</div></div></div>`;
  if (view === 'money') { host.innerHTML = seg + money(); return; }
  if (view === 'ideas') { host.innerHTML = seg + ideas(); return; }
  if (view === 'find') { host.innerHTML = seg + znajdz.view(); znajdz.after(host); return; }
  const list = vis.filter(s => s.stage === stage).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const review = vis.filter(s => s.source === 'mail' && s.stage === 'pomysl').length;
  host.innerHTML = seg + kpis + `
    <div class="dom-chips" role="group" aria-label="Etap">${STAGES.map(([id, e, l]) => `<button type="button" class="dom-chip" data-st="${id}" aria-pressed="${stage === id}">${e} ${l} · ${cnt(id)}</button>`).join('')}</div>
    ${review ? `<button type="button" class="dom-card info" data-st="pomysl" style="text-align:left"><b>📧 Do przejrzenia: ${review}</b><span class="dom-mini">Pomysły dopisane przez Claude z maili o zakupach.</span></button>` : ''}
    ${stage === 'zdjecia' && list.length ? `<button type="button" class="dom-btn pri" data-sa="session">📷 Sesja zdjęć (${Math.min(20, list.length)})</button>` : ''}
    ${stage === 'gotowe' || stage === 'pomysl' ? `<button type="button" class="dom-btn" data-sa="sets">🧩 Kreator zestawów</button>` : ''}
    ${list.length ? `<div class="dom-card">${list.map(row).join('')}</div>` : `<div class="dom-card">${empty(stage === 'wystawione' ? 'Nic nie jest wystawione' : `Pusto w „${stageName(stage)}”`, stage === 'pomysl' || stage === 'wystawione' ? 'Dodaj rzecz przyciskiem ＋ albo w Pudłach wybierz „🏷️ Sprzedaj”.' : '', 'coin')}</div>`}`;
}
const MONTHS = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
function row(s) {
  const a = advice(s), nx = nextStage(s.stage), its = itemsOf(s), b = its[0] ? boxOf(its[0]) : null;
  const meta = [s.giveAway ? '🎁 do oddania' : '', s.price ? zl(s.price, {short: true}) : '', s.portal ? portalName(s.portal) : '', s.likes ? `♥ ${s.likes}` : '', b ? `pudło ${b.no}` : '', its.length > 1 ? `zestaw ${its.length}` : '', s.stage === 'sprzedane' && profit(s) != null ? `zysk ${zl(profit(s))}` : ''].filter(Boolean).join(' · ');
  const p = photoOf(s);
  return `<div class="dom-row"><button type="button" data-sale="${esc(s.id)}" style="display:flex;gap:10px;align-items:center;flex:1;min-width:0;text-align:left"><div class="dom-ph">${p ? `<img src="${blob(p.thumbId || p.assetId)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">` : kindIcon(its[0]?.kind)}</div><span class="t"><b>${esc(titleOf(s))}</b><span class="dom-mini">${esc(meta || 'uzupełnij kartę')}</span>${a ? `<span class="dom-badge" style="margin-top:3px">${a.kind === 'disc' ? '🏷️ przeceń na ' + zl(a.price, {short: true}) : a.kind === 'relist' ? '🔁 wystaw od nowa' : 'na cenie minimalnej'}</span>` : ''}</span></button>${nx ? `<button type="button" class="dom-btn sm" data-next="${esc(s.id)}" aria-label="Przenieś do: ${esc(stageName(nx))}">${esc(stageName(nx))} ›</button>` : ''}</div>`;
}

/* ---------- pieniądze: zysk, rodzina, licznik podatkowy ---------- */
function money() {
  const all = sales().filter(s => s.stage === 'sprzedane'), y = thisYear(), yr = all.filter(s => (s.soldAt || '').startsWith(y)), mo = yr.filter(s => s.soldAt.startsWith(thisMonth()));
  const our = l => l.reduce((a, s) => a + (profit(s) || 0) - famPart(s, ownerOf(s)), 0);
  const fam = all.filter(s => ownerOf(s)?.startsWith('fam:') && famPart(s, ownerOf(s)) > 0);
  const st = sset();
  const counter = ['a', 'b'].map(p => {
    const rows = PORTALS.map(([k, l]) => { const l2 = yr.filter(s => (s.seller || settings().sellers[s.portal]) === p && s.portal === k && (s.taxKind || 'private') === 'private'); const sum = l2.reduce((a, s) => a + (s.soldPrice || 0), 0); return {k, l, n: l2.length, sum}; }).filter(r => r.n);
    return `<div class="dom-card"><b>${esc(pname(p))} · ${y}</b>${rows.length ? rows.map(r => { const eur = st.eurRate > 0 ? r.sum / 100 / st.eurRate : null, near = r.n >= DAC7.tx * .8 || (eur != null && eur >= DAC7.eur * .8);
      return `<div class="dom-fld"><div class="dom-r1"><span>${esc(r.l)}: ${r.n} ${plural(r.n, 'sprzedaż', 'sprzedaże', 'sprzedaży')} · ${zl(r.sum)}${eur != null ? ` (ok. ${Math.round(eur)} €)` : ''}</span>${near ? '<span class="dom-badge">blisko progu</span>' : ''}</div><div class="dom-bar${r.n >= DAC7.tx ? ' low' : near ? ' near' : ''}"><i style="width:${Math.min(100, r.n / DAC7.tx * 100)}%"></i></div></div>`; }).join('') : '<span class="dom-mini">Brak sprzedaży w tym roku.</span>'}</div>`;
  }).join('');
  const other = TAXK.slice(1).map(([k, l]) => { const l2 = yr.filter(s => s.taxKind === k); return l2.length ? `<div class="dom-row"><span class="t"><b>${esc(l)}</b><span class="dom-mini">${l2.length} ${plural(l2.length, 'sprzedaż', 'sprzedaże', 'sprzedaży')} · przychód ${zl(l2.reduce((a, s) => a + (s.soldPrice || 0), 0))} · zysk ${zl(our(l2))}</span></span></div>` : ''; }).join('');
  return `
    <div class="dom-card ok"><div class="dom-r1"><span><span class="dom-mini">Zysk w tym miesiącu</span><br><b style="font-size:24px">${zl(our(mo))}</b></span><button type="button" class="dom-btn sm" data-copy="${our(mo)}">Kopiuj kwotę</button></div>
      <div class="dom-r1"><span><span class="dom-mini">Zysk w ${y}</span><br><b style="font-size:18px">${zl(our(yr))}</b></span><button type="button" class="dom-btn sm" data-copy="${our(yr)}">Kopiuj kwotę</button></div>
      <span class="dom-mini">Zysk = cena sprzedaży − opakowanie − inne koszty, bez części dla rodziny. Do Budżetu wpisujesz go sam.</span></div>
    <div class="dom-h2">Rzeczy rodziny</div>
    <div class="dom-card">${fam.length ? fam.map(s => `<div class="dom-row"><span class="t"><b>${esc(titleOf(s))}</b><span class="dom-mini">${esc(ownerName(ownerOf(s)))}: ${zl(famPart(s, ownerOf(s)))} z ${zl(profit(s))} (${s.famShare ?? st.famShare}%)</span></span>${s.settled ? '<span class="dom-badge">✓ rozliczone</span>' : `<button type="button" class="dom-btn sm" data-settle="${esc(s.id)}">Rozliczone</button>`}</div>`).join('') : '<span class="dom-mini">Brak sprzedanych rzeczy rodziny. Właściciela „ktoś z rodziny” ustawisz w karcie rzeczy (imiona dodasz w ⚙️).</span>'}</div>
    <div class="dom-h2">Licznik podatkowy</div>
    ${counter}
    ${other ? `<div class="dom-card"><b>Liczone osobno</b>${other}</div>` : ''}
    <div class="dom-card info"><b>Zasady (sprawdzone ${esc(fmtD(CHECKED))})</b>
      <span class="dom-mini">${esc(DAC7.text)} Próg: ${DAC7.tx} sprzedaży albo ${DAC7.eur} €.${st.eurRate > 0 ? ` Przeliczam po kursie ${String(st.eurRate).replace('.', ',')} zł, który wpisałeś w ⚙️.` : ' Kurs euro wpiszesz w ⚙️, wtedy pokażę kwotę w euro.'}</span>
      <a class="dom-mini" href="${esc(DAC7.url)}" target="_blank" rel="noopener">podatki.gov.pl: DPI (DAC7)</a>
      <span class="dom-mini">${esc(PIT.text)} Datę „wolne od PIT od” widzisz w karcie każdej rzeczy z datą zakupu.</span>
      <a class="dom-mini" href="${esc(PIT.url)}" target="_blank" rel="noopener">podatki.gov.pl: zbycie rzeczy ruchomej</a>
      <span class="dom-mini"><b>To informacja, nie porada podatkowa.</b></span></div>`;
}

/* ---------- kliknięcia ---------- */
export function click(e) {
  if (view === 'find' && host?.contains(e.target) && znajdz.click(e)) return true;
  const t = e.target.closest('[data-sv],[data-st],[data-sale],[data-next],[data-sa],[data-copy],[data-settle],[data-idea],[data-ia]'); if (!t || !host?.contains(t)) return false;
  const d = t.dataset;
  if (d.sv) { view = d.sv; draw(); }
  else if (d.st) { stage = d.st; draw(); }
  else if (d.sale) saleSheet(d.sale);
  else if (d.next) moveTo(one('dom_sales', d.next), nextStage(one('dom_sales', d.next)?.stage));
  else if (d.sa === 'session') photoSession();
  else if (d.sa === 'sets') setsSheet();
  else if (d.copy) copy((Number(d.copy) / 100).toFixed(2).replace('.', ','));
  else if (d.settle) patch('dom_sales', d.settle, {settled: true, settledAt: today()}).then(() => success('Rozliczone'));
  else if (d.idea) ideaSheet(one('dom_ideas', d.idea));
  else if (d.ia === 'new') ideaSheet();
  return true;
}

/* przejście do etapu, z polami, które wypełniają się same */
export async function moveTo(s, st) {
  if (!s || !st) return;
  const ch = {stage: st};
  if (st === 'wystawione') { if (!s.listedAt) ch.listedAt = today(); const w = checkListing(s); if (w.length && !(await ask('Wystawić mimo braków?', 'Brakuje: ' + w.join(', ') + '.', 'Wystaw', 'Uzupełnię'))) { saleSheet(s.id); return; } }
  if (st === 'sprzedane') { if (!s.soldAt) ch.soldAt = today(); if (s.soldPrice == null && s.price) ch.soldPrice = s.price; if (!s.seller && s.portal) ch.seller = settings().sellers[s.portal] || null; }
  const prev = s.stage;
  try { await patch('dom_sales', s.id, ch); toast(`${titleOf(s)} → ${stageName(st)}`, {undo: () => patch('dom_sales', s.id, {stage: prev})}); if (st === 'sprzedane') { success('Sprzedane!'); afterSold(s); } else if (st === 'oddane') window.domAfterSold?.({...s, stage: st}); }
  catch { toast('Nie udało się zapisać.', {bad: true}); }
}
/* po sprzedaży: zestaw → wszystkie rzeczy sprzedane; ubranie z Szafy → pytanie o ukrycie (etap 4) */
function afterSold(s) { for (const id of (s.itemIds || [])) { const x = sales().find(o => o.setId === s.id && (o.itemIds || []).includes(id)); if (x) patch('dom_sales', x.id, {stage: 'sprzedane', soldAt: today(), soldPrice: 0}).catch(() => {}); } window.domAfterSold?.({...s, stage: 'sprzedane'}); }

/* ---------- nowa rzecz do sprzedaży ---------- */
function newSaleSheet() {
  const free = items().filter(i => !saleOfItem(i.id));
  const el = sheet({title: 'Do sprzedaży', body: `
    <button type="button" class="dom-btn pri" data-ns="new">＋ Nowa rzecz (nazwa albo zdjęcie)</button>
    ${free.length ? `<label class="dom-fld"><span>albo wybierz z Pudeł i rzeczy</span><input type="search" data-nq placeholder="szukaj rzeczy" autocomplete="off"></label><div class="dom-card" data-nl></div>` : ''}`});
  const list = el.querySelector('[data-nl]'), q = el.querySelector('[data-nq]');
  const fill = () => { if (!list) return; const v = q.value.trim(); const l = (v ? free.filter(i => matches(v, i.name, i.brand, kindName(i.kind))) : free).slice(0, 40); list.innerHTML = l.map(i => `<button type="button" class="dom-row" data-ni="${esc(i.id)}" style="width:100%;text-align:left"><span style="font-size:22px">${kindIcon(i.kind)}</span><span class="t"><b>${esc(i.name || 'Bez nazwy')}</b><span class="dom-mini">${esc([kindName(i.kind), boxOf(i) ? 'pudło ' + boxOf(i).no : ''].filter(Boolean).join(' · '))}</span></span></button>`).join('') || '<span class="dom-mini">Nic nie znalazłem.</span>'; };
  q?.addEventListener('input', fill); fill();
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-ns]')) { closeSheet(); addItemSheet({onSaved: async id => { const sid = await sellItem(id, {stage: 'pomysl'}); stage = 'pomysl'; draw(); saleSheet(sid); }}); return; }
    const b = e.target.closest('[data-ni]'); if (b) { closeSheet(); const sid = await sellItem(b.dataset.ni); const s = one('dom_sales', sid); stage = s?.stage || stage; draw(); saleSheet(sid); }
  });
}

/* ======================================================================== karta sprzedaży */
const f$ = (el, f) => el.querySelector(`[data-f="${f}"]`);
const fld = (label, inner, extra = '') => `<label class="dom-fld"${extra}><span>${label}</span>${inner}</label>`;
const inZl = gr => gr != null ? (gr / 100).toFixed(2).replace('.', ',') : '';
const inp = (f, v, extra = '') => `<input data-f="${f}" value="${esc(v ?? '')}" ${extra}>`;
export function saleSheet(id, tries = 0) {
  const s = one('dom_sales', id); if (!s) { if (tries < 20) setTimeout(() => saleSheet(id, tries + 1), 100); return; }
  const its = itemsOf(s), it = its[0], own = ownerOf(s), sg = suggestPortal(its), st = sset();
  const pf = it?.boughtAt ? pitFreeFrom(it.boughtAt) : null;
  const shotList = shotsFor(it?.kind);
  let shots = {...(s.shots || {})}, fragile = !!s.fragile;
  const el = sheet({title: titleOf(s), body: `
    <div class="dom-card" style="flex-direction:row;align-items:center">
      <div class="dom-ph" style="width:64px;height:64px">${photoOf(s) ? `<img src="${blob(photoOf(s).thumbId || photoOf(s).assetId)}" alt="" style="width:100%;height:100%;object-fit:cover">` : kindIcon(it?.kind)}</div>
      <div class="t" style="flex:1;min-width:0"><b>${esc(its.map(i => i.name || 'Bez nazwy').join(', '))}</b><div class="dom-mini">${esc([its.length === 1 ? kindName(it?.kind) : `zestaw ${its.length}`, ownerName(own), it && boxOf(it) ? `pudło ${boxOf(it).no}` : ''].filter(Boolean).join(' · '))}</div></div>
      ${its.length === 1 ? '<button type="button" class="dom-btn sm" data-x="item">Rzecz ›</button>' : ''}</div>
    ${fld('Etap', `<select data-f="stage">${STAGES.map(([k, e, l]) => `<option value="${k}"${k === s.stage ? ' selected' : ''}>${e} ${l}</option>`).join('')}</select>`)}

    <div class="dom-h2">Ogłoszenie</div>
    <div class="dom-fld"><span>Portal</span><div class="dom-seg" role="group">${PORTALS.map(([k, l]) => `<button type="button" data-portal="${k}" aria-pressed="${(s.portal || sg.portal) === k}">${l}</button>`).join('')}</div><span class="dom-mini">💡 ${esc(portalName(sg.portal))}: ${esc(sg.why)}</span></div>
    <div class="dom-fld"><span>Zdjęcia do zrobienia (${esc(kindName(it?.kind) || 'ogólnie')})</span><div class="dom-chips" style="flex-wrap:wrap">${shotList.map(([k, l]) => `<button type="button" class="dom-chip" data-shot="${k}" aria-pressed="${!!shots[k]}">${shots[k] ? '✓ ' : ''}${esc(l)}</button>`).join('')}</div></div>
    ${its.length === 1 ? `<div class="dom-phs">${(it.photos || []).map((p, i) => `<button type="button" class="dom-phx" data-edph="${i}" aria-label="Popraw zdjęcie ${i + 1}" style="padding:0"><img src="${blob(p.thumbId || p.assetId)}" alt=""></button>`).join('')}<button type="button" class="dom-phadd" data-x="cam">📷<span>Aparat</span></button><button type="button" class="dom-phadd" data-x="gal">🖼️<span>Galeria</span></button></div><span class="dom-mini">Dotknij zdjęcia, żeby poprawić jasność, kontrast i kadr. Oryginał zostaje.</span>${(it.photos || []).length ? `<div class="dom-r1"><span class="dom-mini" data-bgst>${it.bgQueue ? '⏳ Tło: czeka na nocne usuwanie.' : it.bgFail ? 'Tła nie udało się usunąć. Spróbuj zdjęcia na prostszym tle.' : ''}</span><button type="button" class="dom-btn sm" data-x="bg">✂️ Usuń tło</button></div>` : ''}` : ''}
    ${fld('Tytuł', inp('title', s.title, 'autocomplete="off" maxlength="100"'))}
    ${fld('Opis (krótko, uczciwie z wadami)', `<textarea data-f="desc" rows="5">${esc(s.desc || '')}</textarea>`)}
    ${fld('Słowa kluczowe', inp('keywords', s.keywords, 'autocomplete="off"'))}
    <div class="dom-g2"><button type="button" class="dom-btn" data-x="tpl">📝 Szablon z danych</button><button type="button" class="dom-btn" data-x="ai" hidden>✨ Opisz ze zdjęcia</button></div>
    <div data-check></div>
    ${fld('Link do ogłoszenia', inp('url', s.url, 'type="url" inputmode="url" placeholder="https://…" autocomplete="off"'))}

    <div class="dom-h2">Cena</div>
    <div class="dom-g2">${fld('Cena (zł)', inp('price', inZl(s.price), 'inputmode="decimal" placeholder="0,00"'))}${fld('Cena minimalna (zł)', inp('minPrice', inZl(s.minPrice), 'inputmode="decimal" placeholder="0,00"'))}</div>
    <div class="dom-card"><b>🔎 Sprawdź ceny podobnych ofert</b>
      <div class="dom-g2"><a class="dom-btn sm" data-link="vinted" target="_blank" rel="noopener" href="#">Szukaj na Vinted</a><a class="dom-btn sm" data-link="olx" target="_blank" rel="noopener" href="#">Szukaj na OLX</a></div>
      ${fld('Wpisz 3–5 cen, które widzisz (zł), oddzielone przecinkiem lub spacją', `<input data-f="comps" value="${esc((s.comps || []).map(c => inZl(c).replace(',00', '')).join('; '))}" inputmode="decimal" placeholder="np. 45; 50; 39,99; 60" autocomplete="off">`)}
      <button type="button" class="dom-btn sm" data-x="aiprice" hidden>🔎 Poszukaj cen w sieci (AI)</button>
      <div data-prop class="dom-mini"></div></div>
    <div class="dom-g2">${fld('Wystawione', inp('listedAt', s.listedAt, 'type="date"'))}${fld('Odświeżone', inp('refreshedAt', s.refreshedAt, 'type="date"'))}</div>
    <div class="dom-r1"><span>Polubienia ♥</span><div style="display:flex;gap:6px;align-items:center"><button type="button" class="dom-btn sm" data-like="-1" aria-label="Mniej polubień">−</button><b data-likes style="min-width:28px;text-align:center">${s.likes || 0}</b><button type="button" class="dom-btn sm" data-like="1" aria-label="Więcej polubień">＋</button></div></div>
    <div data-adv></div>
    ${(s.priceHistory || []).length ? `<span class="dom-mini">Historia cen: ${s.priceHistory.map(h => `${fmtD(h.d)} ${zl(h.price, {short: true})}`).join(' → ')} → teraz ${zl(s.price, {short: true})}</span>` : ''}

    <div class="dom-h2">Kupujący</div>
    <div class="dom-card">${fld('Propozycja kupującego (zł), jeśli negocjuje', inp('offer', '', 'inputmode="decimal" placeholder="np. 35"'))}<div data-replies></div>
      <div data-aibox hidden style="display:flex;flex-direction:column;gap:8px">${fld('Wiadomość od kupującego (wklej)', '<textarea data-f="buyer" rows="2" placeholder="np. Czy jest jeszcze dostępne? Zejdzie Pan do 30?"></textarea>')}<button type="button" class="dom-btn sm" data-x="aireply">✨ Napisz odpowiedź (AI)</button>
      <div data-aiout hidden class="dom-fld"><span>Odpowiedź (popraw przed wysłaniem)</span><textarea rows="3"></textarea><button type="button" class="dom-btn sm" data-x="aicopy">Kopiuj</button></div></div></div>
    <div data-ship>${shipAdvice(s)}</div>

    <div class="dom-h2">Sprzedaż i zysk</div>
    <div class="dom-g2">${fld('Sprzedane za (zł)', inp('soldPrice', inZl(s.soldPrice), 'inputmode="decimal"'))}${fld('Data sprzedaży', inp('soldAt', s.soldAt, 'type="date"'))}</div>
    <div class="dom-g2">${fld('Opakowanie (zł)', inp('packCost', inZl(s.packCost), 'inputmode="decimal" placeholder="0,00"'))}${fld('Inne koszty (zł)', inp('otherCost', inZl(s.otherCost), 'inputmode="decimal" placeholder="0,00"'))}</div>
    <div class="dom-g2">${fld('Sprzedaje (konto)', `<select data-f="seller"><option value="">wg portalu</option>${['a', 'b'].map(p => `<option value="${p}"${s.seller === p ? ' selected' : ''}>${esc(pname(p))}</option>`).join('')}</select>`)}${fld('Rodzaj sprzedaży', `<select data-f="taxKind">${TAXK.map(([k, l]) => `<option value="${k}"${(s.taxKind || 'private') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}</div>
    ${own?.startsWith('fam:') ? fld(`Podział z: ${esc(ownerName(own))} (% zysku dla nich)`, inp('famShare', s.famShare ?? st.famShare, 'inputmode="numeric"')) : ''}
    <div class="dom-card ok" data-profit></div>
    <div class="dom-card info"><b>Podatek</b><span class="dom-mini">${pf ? `Kupione ${esc(fmtD(it.boughtAt))} → sprzedaż wolna od PIT od <b>${esc(fmtD(pf))}</b>${today() >= pf ? ' (już teraz).' : '.'}` : 'Wpisz datę zakupu w karcie rzeczy, a pokażę, od kiedy sprzedaż jest wolna od PIT.'} Liczę od końca miesiąca zakupu. To informacja, nie porada podatkowa.</span><a class="dom-mini" href="${esc(PIT.url)}" target="_blank" rel="noopener">źródło: podatki.gov.pl</a></div>
    <button type="button" class="dom-btn bad sm" data-x="del" style="align-self:center">Usuń z tablicy</button>`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-x="save">Zapisz</button>`});

  let likes = s.likes || 0, portal = s.portal || sg.portal;
  const v = f => f$(el, f)?.value.trim() ?? '';
  const money = f => { const t = v(f); return t === '' ? null : parseZl(t); };
  const comps = () => v('comps').split(/[;\s]+/).map(x => parseZl(x)).filter(x => x > 0);
  const cur = () => ({...s, title: v('title'), desc: v('desc'), price: money('price'), minPrice: money('minPrice'), likes, soldPrice: money('soldPrice'), packCost: money('packCost'), otherCost: money('otherCost'), famShare: v('famShare') === '' ? undefined : Number(v('famShare')), listedAt: v('listedAt') || null, refreshedAt: v('refreshedAt') || null, portal, fragile});
  const links = () => { const t = encodeURIComponent((v('title') || titleOf(s)).slice(0, 60)); el.querySelector('[data-link=vinted]').href = `https://www.vinted.pl/catalog?search_text=${t}`; el.querySelector('[data-link=olx]').href = `https://www.olx.pl/oferty/q-${t.replace(/%20/g, '-')}/`; };
  const live2 = () => {
    const c = cur(), p = proposePrice(comps(), st);
    el.querySelector('[data-prop]').innerHTML = p ? `Mediana ${zl(p.median)}. Proponuję start <b>${zl(p.start, {short: true})}</b> i minimum <b>${zl(p.min, {short: true})}</b> (${st.startPct}% i ${st.minPct}% mediany, zmienisz w ⚙️). <button type="button" class="dom-btn sm" data-x="useprop">Użyj</button>` : comps().length ? '' : 'Otwórz wyszukiwarkę, spójrz na podobne rzeczy w podobnym stanie i wpisz ich ceny.';
    const a = advice({...c, stage: v('stage'), priceChangedAt: s.priceChangedAt});
    el.querySelector('[data-adv]').innerHTML = a ? `<div class="dom-card warn"><b>${esc(a.text)}</b>${a.kind === 'disc' ? `<button type="button" class="dom-btn sm pri" data-x="disc" data-p="${a.price}">Przeceń na ${zl(a.price, {short: true})}</button>` : a.kind === 'relist' ? '<span class="dom-mini">Usuń ogłoszenie i dodaj je jeszcze raz (nowa data), potem stuknij:</span><button type="button" class="dom-btn sm pri" data-x="relist">Wystawione od nowa dziś</button>' : ''}</div>` : '';
    const off = money('offer');
    el.querySelector('[data-replies]').innerHTML = replies(c, off).map(([l, t], i) => `<div class="dom-row"><span class="t"><b>${esc(l)}</b><span class="dom-mini" style="white-space:normal">${esc(t)}</span></span><button type="button" class="dom-btn sm" data-rep="${i}">Kopiuj</button></div>`).join('');
    const pr = profit(c), fp = famPart(c, own);
    el.querySelector('[data-profit]').innerHTML = pr == null ? '<span class="dom-mini">Zysk policzę, gdy wpiszesz cenę sprzedaży.</span>' : `<div class="dom-r1"><span>Zysk</span><b style="font-size:20px">${zl(pr)}</b></div>${fp ? `<div class="dom-r1"><span>dla: ${esc(ownerName(own))}</span><b>${zl(fp)}</b></div><div class="dom-r1"><span>dla nas</span><b>${zl(pr - fp)}</b></div>` : ''}<span class="dom-mini">${zl(c.soldPrice)} − opakowanie ${zl(c.packCost || 0)} − inne ${zl(c.otherCost || 0)}</span>`;
    const w = checkListing(c);
    el.querySelector('[data-check]').innerHTML = w.length ? `<div class="dom-card warn"><b>Przed wystawieniem uzupełnij</b><span class="dom-mini">${w.map(esc).join(' · ')}</span></div>` : '<div class="dom-card ok"><b>✓ Gotowe do wystawienia</b></div>';
    links();
  };
  live2();
  el.addEventListener('input', e => { if (e.target.matches('[data-f]')) live2(); });
  el.addEventListener('change', e => { if (e.target.matches('[data-f=stage]')) live2(); });
  import('./dom-ai.js').then(async A => { if (!(await A.ai()) || !el.isConnected) return; el.querySelector('[data-x=ai]').hidden = false; el.querySelector('[data-aibox]').hidden = false; if ((await A.limits()).webSearch) el.querySelector('[data-x=aiprice]').hidden = false; }).catch(() => {});
  el.addEventListener('click', async e => {
    const t = e.target.closest('[data-x],[data-portal],[data-shot],[data-like],[data-rep],[data-edph],[data-fr]'); if (!t) return;
    const d = t.dataset;
    if (d.portal) { portal = d.portal; el.querySelectorAll('[data-portal]').forEach(b => b.setAttribute('aria-pressed', b === t)); live2(); return; }
    if (d.shot) { shots[d.shot] = !shots[d.shot]; t.setAttribute('aria-pressed', shots[d.shot]); t.textContent = (shots[d.shot] ? '✓ ' : '') + shotList.find(x => x[0] === d.shot)[1]; return; }
    if (d.like) { likes = Math.max(0, likes + Number(d.like)); el.querySelector('[data-likes]').textContent = likes; live2(); return; }
    if (d.rep) { copy(replies(cur(), money('offer'))[Number(d.rep)][1]); return; }
    if (d.fr != null && t.matches('[data-fr]')) { fragile = !fragile; t.setAttribute('aria-checked', fragile); el.querySelector('[data-ship]').innerHTML = shipAdvice({...s, fragile}); return; }
    if (d.edph != null) { photoEditor(it, Number(d.edph)); return; }
    const x = d.x;
    if (x === 'item') { closeSheet(); itemSheet(it); }
    else if (x === 'cam' || x === 'gal') { await addPhotosTo(it, x === 'cam'); closeSheet(); saleSheet(id); }
    else if (x === 'tpl') { const tp = templateListing(its); if (!v('title')) f$(el, 'title').value = tp.title; f$(el, 'desc').value = tp.desc; if (!v('keywords')) f$(el, 'keywords').value = tp.keywords; live2(); toast('Wstawiłem szablon. Popraw go, jeśli trzeba.'); }
    else if (x === 'ai') window.domAI?.describe?.({...s, portal}, el, live2, its);
    else if (x === 'aiprice') window.domAI?.prices?.(v('title') || titleOf(s), el, pick => { if (!pick.length) return; f$(el, 'comps').value = pick.map(c => inZl(c).replace(',00', '')).join('; '); live2(); toast('Wpisałem ceny. Sprawdź propozycję poniżej.'); });
    else if (x === 'aireply') window.domAI?.reply?.(cur(), v('title') || titleOf(s), el);
    else if (x === 'aicopy') copy(el.querySelector('[data-aiout] textarea').value);
    else if (x === 'bg') bgSheet(it);
    else if (x === 'useprop') { const p = proposePrice(comps(), st); if (p) { f$(el, 'price').value = inZl(p.start); f$(el, 'minPrice').value = inZl(p.min); live2(); } }
    else if (x === 'disc') { f$(el, 'price').value = inZl(Number(d.p)); await save(true); }
    else if (x === 'relist') { f$(el, 'refreshedAt').value = today(); await save(true); }
    else if (x === 'del') { closeSheet(); remove('dom_sales', s.id, `Usunięto z tablicy: ${titleOf(s)}`); }
    else if (x === 'save') await save();
  });
  async function save(stay) {
    const url = v('url'); if (url && !safeUrl(url)) { toast('Link musi zaczynać się od https://', {bad: true}); return; }
    for (const f of ['price', 'minPrice', 'soldPrice', 'packCost', 'otherCost']) if (v(f) && money(f) == null) { toast('Kwota: wpisz liczbę, np. 49,99.', {bad: true}); return; }
    const c = cur(); if (c.minPrice && c.price && c.minPrice > c.price) { toast('Cena minimalna jest wyższa niż cena.', {bad: true}); return; }
    const next = {title: c.title, desc: c.desc, keywords: v('keywords'), url: url || null, price: c.price, minPrice: c.minPrice, comps: comps(), likes, listedAt: c.listedAt, refreshedAt: c.refreshedAt,
      portal, shots, fragile, soldPrice: c.soldPrice, soldAt: v('soldAt') || null, packCost: c.packCost, otherCost: c.otherCost, seller: v('seller') || null, taxKind: v('taxKind') || 'private'};
    if (own?.startsWith('fam:')) next.famShare = Math.min(100, Math.max(0, Number(v('famShare')) || 0));
    const ch = {}; for (const [k, val] of Object.entries(next)) if (JSON.stringify(val ?? null) !== JSON.stringify(s[k] ?? null) && !(val === '' && s[k] == null)) ch[k] = val;
    if ('price' in ch && s.price != null) { ch.priceHistory = [...(s.priceHistory || []), {d: today(), price: s.price}]; ch.priceChangedAt = today(); }
    const newStage = v('stage');
    try {
      if (Object.keys(ch).length) await patch('dom_sales', s.id, ch);
      if (newStage !== s.stage) { closeSheet(); await moveTo({...s, ...ch}, newStage); return; }
      if (stay) { closeSheet(); saleSheet(s.id); toast('Zapisano.'); } else { closeSheet(); toast('Zapisano.'); }
    } catch { toast('Nie udało się zapisać.', {bad: true}); }
  }
}
/* usuwanie tła: zdjęcie trafia do nocnej kolejki (scripts/tlo.py); oryginał zostaje w origId; kolory i wady się nie zmieniają */
const BGS = [['white', 'Białe'], ['grey', 'Jasnoszare'], ['orig', 'Oryginalne']];
function bgSheet(it) {
  const ps = it.photos || []; let idx = 0, bg = it.bgColor || 'white';
  const el = sheet({title: '✂️ Usuń tło', body: `<p class="dom-mini" style="margin:0">Tło usuwa się w nocy, automatycznie. Oryginał zostaje i zawsze możesz do niego wrócić. Kolor rzeczy i wady zostają takie, jak na zdjęciu.</p>
    <div class="dom-fld"><span>Które zdjęcie</span><div class="dom-phs">${ps.map((p, i) => `<button type="button" class="dom-phx" data-i="${i}" aria-pressed="${i === 0}" style="padding:0;outline-offset:2px"><img src="${blob(p.thumbId || p.assetId)}" alt="Zdjęcie ${i + 1}"></button>`).join('')}</div></div>
    <div class="dom-fld"><span>Tło</span><div class="dom-seg" role="group">${BGS.map(([k, l]) => `<button type="button" data-bg="${k}" aria-pressed="${k === bg}">${l}</button>`).join('')}</div><span class="dom-mini" data-bgn></span></div>`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const note = () => { const p = ps[idx]; el.querySelector('[data-bgn]').textContent = bg === 'orig' ? (p?.origId ? 'Przywrócę oryginalne zdjęcie.' : 'To zdjęcie jest oryginałem.') : 'Białe tło lubi OLX i Allegro, jasnoszare dobrze wygląda na Vinted.'; };
  note();
  el.addEventListener('click', async e => {
    const i = e.target.closest('[data-i]'), b = e.target.closest('[data-bg]');
    if (i) { idx = Number(i.dataset.i); el.querySelectorAll('[data-i]').forEach(x => x.setAttribute('aria-pressed', x === i)); note(); return; }
    if (b) { bg = b.dataset.bg; el.querySelectorAll('[data-bg]').forEach(x => x.setAttribute('aria-pressed', x === b)); note(); return; }
    if (!e.target.closest('[data-ok]')) return;
    try {
      if (bg === 'orig') {
        const p = ps[idx];
        if (p?.origId) { const np = [...ps]; np[idx] = {assetId: p.origId, thumbId: p.origThumb || p.origId, sha: p.origSha || null}; await patch('dom_items', it.id, {photos: np, bgQueue: false}); toast('Przywrócone oryginalne zdjęcie.'); }
        else if (it.bgQueue) { await patch('dom_items', it.id, {bgQueue: false}); toast('Usunięte z kolejki.'); }
      } else { await patch('dom_items', it.id, {bgQueue: true, bgIdx: idx, bgColor: bg, bgFail: false}); toast('W kolejce: tło usunie się w nocy.'); }
      closeSheet(); const sl = saleOfItem(it.id); if (sl) saleSheet(sl.id);
    } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

async function addPhotosTo(it, camera) {
  const files = await pickFiles({camera, multiple: !camera}); if (!files.length || !it) return;
  const list = [...(it.photos || [])];
  for (const f of files) { try { toast('Wgrywam zdjęcie…'); const p = await uploadPhoto(f); if (!list.some(x => x.assetId === p.assetId)) list.push({assetId: p.assetId, thumbId: p.thumbId, sha: p.sha}); } catch { toast('Nie udało się wgrać zdjęcia.', {bad: true}); } }
  await patch('dom_items', it.id, {photos: list}); toast('Zdjęcia dodane.');
}

/* ---------- poprawa zdjęcia: jasność, kontrast, kadr; oryginał zostaje ---------- */
export async function photoEditor(it, idx) {
  const ph = it?.photos?.[idx]; if (!ph) return;
  const origId = ph.origId || ph.assetId;
  let img; try { const r = await fetch(blob(origId)); img = await decodeImg(await r.blob()); } catch { toast('Nie udało się otworzyć zdjęcia.', {bad: true}); return; }
  const ed = {b: 100, c: 100, ratio: 'orig', zoom: 100, x: 50, y: 50, ...(ph.edit || {})};
  const el = sheet({title: 'Popraw zdjęcie', body: `<canvas data-cv style="width:100%;border-radius:12px;background:#f1f5f9"></canvas>
    ${[['b', 'Jasność', 50, 160], ['c', 'Kontrast', 50, 160], ['zoom', 'Przybliżenie', 100, 300], ['x', 'Kadr: lewo–prawo', 0, 100], ['y', 'Kadr: góra–dół', 0, 100]].map(([k, l, a, b]) => `<label class="dom-fld"><span>${l}</span><input type="range" data-e="${k}" min="${a}" max="${b}" value="${ed[k]}" style="min-height:32px;padding:0;border:0"></label>`).join('')}
    <div class="dom-fld"><span>Proporcje</span><div class="dom-seg" role="group">${[['orig', 'Oryginał'], ['1', '1:1'], ['0.8', '4:5'], ['0.75', '3:4']].map(([k, l]) => `<button type="button" data-ratio="${k}" aria-pressed="${ed.ratio === k}">${l}</button>`).join('')}</div></div>
    <span class="dom-mini">Bez zmiany kolorów rzeczy i bez ukrywania wad. Oryginał zostaje w aplikacji.</span>
    ${ph.origId ? '<button type="button" class="dom-btn sm" data-reset>↩︎ Przywróć oryginał</button>' : ''}`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz zdjęcie</button>`});
  const cv = el.querySelector('[data-cv]');
  const renderTo = (canvas, max) => {
    const W = img.width, H = img.height, r = ed.ratio === 'orig' ? W / H : Number(ed.ratio);
    let cw = W, ch = cw / r; if (ch > H) { ch = H; cw = ch * r; }
    cw /= ed.zoom / 100; ch /= ed.zoom / 100;
    const sx = (W - cw) * ed.x / 100, sy = (H - ch) * ed.y / 100, k = Math.min(1, max / Math.max(cw, ch));
    canvas.width = Math.round(cw * k); canvas.height = Math.round(ch * k);
    const g = canvas.getContext('2d'); g.filter = `brightness(${ed.b}%) contrast(${ed.c}%)`; g.drawImage(img, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);
  };
  const redraw = () => renderTo(cv, 900); redraw();
  el.addEventListener('input', e => { const k = e.target.dataset.e; if (k) { ed[k] = Number(e.target.value); redraw(); } });
  el.addEventListener('click', async e => {
    const r = e.target.closest('[data-ratio]'); if (r) { ed.ratio = r.dataset.ratio; el.querySelectorAll('[data-ratio]').forEach(b => b.setAttribute('aria-pressed', b === r)); redraw(); return; }
    const list = [...it.photos];
    if (e.target.closest('[data-reset]')) { list[idx] = {assetId: ph.origId, thumbId: ph.origThumb || ph.origId, sha: ph.origSha || null}; await patch('dom_items', it.id, {photos: list}); closeSheet(); toast('Przywrócono oryginał.'); return; }
    if (!e.target.closest('[data-ok]')) return;
    const assets = await use('assets'); if (!assets) { toast('Zdjęcia nie działają w tym widoku.', {bad: true}); return; }
    try {
      const big = document.createElement('canvas'); renderTo(big, 1600);
      const a = await assets.upload(await new Promise(res => big.toBlob(res, 'image/jpeg', 0.88))), t = await assets.upload(await toJpeg(big, 360, 0.75));
      list[idx] = {assetId: a.id, thumbId: t.id, origId, origThumb: ph.origThumb || ph.thumbId, origSha: ph.origSha || ph.sha || null, edit: ed};
      await patch('dom_items', it.id, {photos: list}); closeSheet(); toast('Zapisano poprawione zdjęcie.');
    } catch { toast('Nie udało się zapisać zdjęcia.', {bad: true}); }
  });
}

/* ---------- sesja zdjęć: kolejka do 20 rzeczy, duży aparat, od razu następna ---------- */
function photoSession() {
  const queue = visible().filter(s => s.stage === 'zdjecia' && itemsOf(s).length === 1).slice(0, 20); let i = 0;
  if (!queue.length) { toast('Brak pojedynczych rzeczy w „Do zdjęć”.'); return; }
  const el = sheet({title: '📷 Sesja zdjęć', body: '<div data-ss style="display:flex;flex-direction:column;gap:12px"></div>', foot: `<button type="button" class="dom-btn" data-close>Koniec</button><button type="button" class="dom-btn pri" data-nx>Gotowe, następna ›</button>`});
  const box = el.querySelector('[data-ss]');
  const draw2 = () => {
    const s = one('dom_sales', queue[i].id), it = firstItem(s), sh = shotsFor(it?.kind);
    box.innerHTML = `<span class="dom-mini">Rzecz ${i + 1} z ${queue.length}</span><h3 style="font-size:20px">${esc(it?.name || 'Bez nazwy')}</h3>
      <div class="dom-chips" style="flex-wrap:wrap">${sh.map(([k, l]) => `<span class="dom-chip" aria-pressed="${!!s.shots?.[k]}">${esc(l)}</span>`).join('')}</div>
      <button type="button" class="dom-btn pri" data-cam style="min-height:120px;font-size:22px">📷 Zrób zdjęcie</button>
      <div class="dom-phs">${(it?.photos || []).map(p => `<div class="dom-phx"><img src="${blob(p.thumbId || p.assetId)}" alt=""></div>`).join('')}</div>`;
  };
  draw2();
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-cam]')) { const s = one('dom_sales', queue[i].id); await addPhotosTo(firstItem(s), true); setTimeout(draw2, 300); }
    if (e.target.closest('[data-nx]')) { const s = one('dom_sales', queue[i].id); if (firstItem(s)?.photos?.length) await patch('dom_sales', s.id, {stage: 'gotowe'}); i++; if (i >= queue.length) { closeSheet(); success('Sesja skończona'); } else draw2(); }
  });
}

/* ---------- kreator zestawów ---------- */
function setsSheet() {
  const pool = visible().filter(s => ['pomysl', 'zdjecia', 'gotowe'].includes(s.stage) && itemsOf(s).length === 1);
  const groups = {};
  for (const s of pool) { const i = firstItem(s); const keys = [i.kind && i.size ? `${kindName(i.kind)}, rozmiar ${i.size}` : null, i.brand ? `${i.brand}` : null, i.kind ? kindName(i.kind) : null].filter(Boolean); for (const k of keys) (groups[k] = groups[k] || []).push(s); }
  const list = Object.entries(groups).filter(([, l]) => l.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 12);
  const el = sheet({title: '🧩 Kreator zestawów', body: list.length ? `<p class="dom-mini" style="margin:0">Podobne rzeczy sprzedają się łatwiej razem (np. ubrania w jednym rozmiarze, książki jednego autora). Wybierz grupę, odznacz, czego nie chcesz, i ustal cenę zestawu.</p>
    ${list.map(([k, l], gi) => `<div class="dom-card"><b>${esc(k)} · ${l.length}</b>${l.map(s => `<label class="dom-row"><input type="checkbox" data-g="${gi}" value="${esc(s.id)}" checked style="width:22px;height:22px"><span class="t"><b>${esc(titleOf(s))}</b><span class="dom-mini">${s.price ? zl(s.price, {short: true}) : 'bez ceny'}</span></span></label>`).join('')}<button type="button" class="dom-btn sm pri" data-mk="${gi}">Zrób zestaw</button></div>`).join('')}`
    : empty('Brak podobnych rzeczy', 'Zestawy podpowiem, gdy będą co najmniej 2 rzeczy tego samego rodzaju, rozmiaru albo marki.', 'box')});
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-mk]'); if (!b) return;
    const ids = [...el.querySelectorAll(`[data-g="${b.dataset.mk}"]:checked`)].map(c => c.value); if (ids.length < 2) { toast('Zaznacz co najmniej 2 rzeczy.', {bad: true}); return; }
    const ss = ids.map(id => one('dom_sales', id)), sum = ss.reduce((a, s) => a + (s.price || 0), 0), itemIds = ss.flatMap(s => s.itemIds);
    const price = sum ? Math.round(sum * 0.85 / 100) * 100 : null, tp = templateListing(itemIds.map(id => one('dom_items', id)));
    const sid = await add('dom_sales', {itemIds, title: tp.title, desc: tp.desc, keywords: tp.keywords, stage: 'gotowe', portal: suggestPortal(itemIds.map(id => one('dom_items', id))).portal, price, minPrice: ss.every(s => s.minPrice) ? ss.reduce((a, s) => a + s.minPrice, 0) : null, likes: 0, priceHistory: [], shots: {}, taxKind: 'private'});
    for (const s of ss) await patch('dom_sales', s.id, {setId: sid});
    closeSheet(); success('Zestaw gotowy'); if (price) toast(`Cena zestawu: ${zl(price, {short: true})} (85% sumy cen, popraw w karcie).`); saleSheet(sid);
  });
}

/* ======================================================================== Czy to się opłaca? */
const TYPES = [['usluga', 'Usługa'], ['produkt', 'Produkt'], ['plik', 'Plik / cyfrowe'], ['odsprzedaz', 'Odsprzedaż']];
function ideas() {
  const l = live('dom_ideas'), rate = sset().myRate;
  const card = i => { const c = ideaCalc(i, rate); return `<button type="button" class="dom-card" data-idea="${esc(i.id)}" style="text-align:left"><div class="dom-r1"><b>${esc(i.name || 'Pomysł')}</b><span class="dom-badge">${esc((TYPES.find(t => t[0] === i.type) || [, ''])[1])}</span></div>
    <div class="dom-kpis"><div class="dom-kpi k-em"><div class="l">Zysk / szt.</div><div class="v" style="font-size:16px">${zl(c.unit)}</div></div><div class="dom-kpi k-sk"><div class="l">Za godzinę</div><div class="v" style="font-size:16px">${c.perHour != null ? zl(c.perHour, {short: true}) : '–'}</div></div><div class="dom-kpi k-am"><div class="l">Do celu</div><div class="v" style="font-size:16px">${c.toGoal != null ? c.toGoal + ' szt.' : '–'}</div></div></div>
    ${c.vsRate != null ? `<span class="dom-mini">${c.vsRate >= 0 ? `✓ o ${zl(c.vsRate)} na godzinę więcej niż Twoja stawka` : `✗ o ${zl(-c.vsRate)} na godzinę mniej niż Twoja stawka`}</span>` : ''}
    ${i.test?.plan && i.test?.until && !i.test?.result ? `<span class="dom-mini">🧪 Test do ${esc(fmtD(i.test.until))}${i.test.until <= today() ? ': czas wpisać wynik' : ''}</span>` : i.test?.result ? `<span class="dom-mini">🧪 Wynik testu: ${esc(i.test.result)}</span>` : ''}</button>`; };
  return `<p class="dom-mini" style="margin:0 4px">Policz pomysł na zarobek, zanim w niego wejdziesz. ${rate ? `Twoja stawka: ${zl(rate, {short: true})}/h.` : 'Swoją stawkę za godzinę wpiszesz w ⚙️.'}</p>
    ${l.length ? l.map(card).join('') : `<div class="dom-card">${empty('Brak pomysłów', 'Dodaj pierwszy przyciskiem ＋: cena, koszt, czas pracy.', 'calc')}</div>`}
    ${l.length >= 2 ? `<div class="dom-h2">Porównanie</div><div class="dom-card" style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="text-align:left">Pomysł</th><th>Zysk</th><th>zł/h</th><th>Do celu</th><th>Zwrot startu</th></tr></thead><tbody>${l.map(i => { const c = ideaCalc(i, rate); return `<tr style="border-top:1px solid var(--ln)"><td style="padding:6px 4px">${esc(i.name)}</td><td style="text-align:center">${zl(c.unit, {short: true})}</td><td style="text-align:center">${c.perHour != null ? zl(c.perHour, {short: true}) : '–'}</td><td style="text-align:center">${c.toGoal ?? '–'}</td><td style="text-align:center">${c.payback ? c.payback + ' szt.' : '–'}</td></tr>`; }).join('')}</tbody></table></div>` : ''}`;
}
export function ideaSheet(i, onSaved) {
  const t = i?.test || {};
  const el = sheet({title: i?.id ? i.name || 'Pomysł' : i?.name ? 'Test popytu: ' + i.name : 'Nowy pomysł', body: `
    ${fld('Pomysł', inp('name', i?.name, 'placeholder="np. kocie miski z drukarki" autocomplete="off"'))}
    ${fld('Rodzaj', `<select data-f="type">${TYPES.map(([k, l]) => `<option value="${k}"${(i?.type || 'produkt') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}
    <div class="dom-g2">${fld('Cena sprzedaży (zł)', inp('price', inZl(i?.price), 'inputmode="decimal"'))}${fld('Koszt na sztukę (zł)', inp('cost', inZl(i?.cost), 'inputmode="decimal"'))}</div>
    <div class="dom-g2">${fld('Czas pracy na sztukę (h)', inp('hours', i?.hours ?? '', 'inputmode="decimal" placeholder="np. 1,5"'))}${fld('Wydatki na start (zł)', inp('startCost', inZl(i?.startCost), 'inputmode="decimal"'))}</div>
    ${fld('Cel miesięczny (zł zysku)', inp('goal', inZl(i?.goal), 'inputmode="decimal"'))}
    <div class="dom-card ok" data-calc></div>
    <div class="dom-h2">Tani test (2 tygodnie)</div>
    ${fld('Co sprawdzę', `<textarea data-f="plan" rows="2" placeholder="np. 3 ogłoszenia na OLX, zdjęcia z prototypu">${esc(t.plan || '')}</textarea>`)}
    ${fld('Sukces to', inp('success', t.success, 'placeholder="np. 5 zapytań albo 2 sprzedaże"'))}
    ${fld('Zapytań w teście', inp('inquiries', t.inquiries ?? '', 'inputmode="numeric" placeholder="ile osób zapytało"'))}
    ${fld('Odpuszczam, jeśli do', inp('until', t.until || addDays(today(), 14), 'type="date"'))}
    ${fld('Wynik testu', `<textarea data-f="result" rows="2">${esc(t.result || '')}</textarea>`)}
    ${t.plan && t.until && t.until <= today() ? `<div class="dom-card warn"><b>Przypomnienie założeń</b><span class="dom-mini">Plan: ${esc(t.plan)}. Sukces: ${esc(t.success || '—')}.</span></div>` : ''}
    <button type="button" class="dom-btn" data-weak hidden>✨ Słabe punkty pomysłu</button>
    ${i?.id ? '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń pomysł</button>' : ''}`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-save>Zapisz</button>`});
  const v = f => f$(el, f).value.trim(), m = f => v(f) === '' ? null : parseZl(v(f));
  const cur = () => ({name: v('name'), type: v('type'), price: m('price'), cost: m('cost'), startCost: m('startCost'), goal: m('goal'), hours: v('hours') === '' ? null : Number(v('hours').replace(',', '.'))});
  const calc = () => { const c = ideaCalc(cur(), sset().myRate); el.querySelector('[data-calc]').innerHTML = `<div class="dom-r1"><span>Zysk na sztuce</span><b>${zl(c.unit)}</b></div><div class="dom-r1"><span>Stawka za godzinę</span><b>${c.perHour != null ? zl(c.perHour) : '–'}</b></div><div class="dom-r1"><span>Sprzedaży do celu</span><b>${c.toGoal ?? '–'}</b></div><div class="dom-r1"><span>Start zwraca się po</span><b>${c.payback === 0 ? 'bez wydatków na start' : c.payback != null ? c.payback + ' ' + plural(c.payback, 'sztuce', 'sztukach', 'sztukach') : '–'}</b></div>${c.vsRate != null ? `<span class="dom-mini">${c.vsRate >= 0 ? 'Więcej' : 'Mniej'} niż Twoja stawka o ${zl(Math.abs(c.vsRate))}/h.</span>` : ''}`; };
  calc(); el.addEventListener('input', calc);
  import('./dom-ai.js').then(async A => { if (await A.ai() && el.isConnected) el.querySelector('[data-weak]').hidden = false; }).catch(() => {});
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-weak]')) return window.domAI?.weak?.(cur(), el);
    if (e.target.closest('[data-del]')) { closeSheet(); remove('dom_ideas', i.id, 'Usunięto pomysł'); return; }
    if (!e.target.closest('[data-save]')) return;
    const c = cur(); if (!c.name) { toast('Wpisz nazwę pomysłu.', {bad: true}); return; }
    if (v('hours') && !(c.hours >= 0)) { toast('Czas: wpisz liczbę godzin, np. 1,5.', {bad: true}); return; }
    const inq = v('inquiries') === '' ? null : Number(v('inquiries')); if (inq != null && !(Number.isInteger(inq) && inq >= 0)) { toast('Zapytania: wpisz liczbę, np. 5.', {bad: true}); return; }
    const test = {plan: v('plan'), success: v('success'), until: v('until') || null, result: v('result'), resultAt: v('result') && v('result') !== (t.result || '') ? today() : (t.resultAt || null), inquiries: inq};
    try { let id = i?.id; if (id) await patch('dom_ideas', id, {...c, test}); else id = await add('dom_ideas', {...c, test, ...(i?.fromPrint ? {fromPrint: i.fromPrint} : {})}); closeSheet(); toast('Zapisano.'); if (onSaved) onSaved(id); else { view = 'ideas'; draw(); } } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

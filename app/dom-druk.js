/* „Dom” › 🖨️ Druk 3D (Creality K1 Max): przełącznik Wydruki · Projekty · Filamenty · Modele.

   dom_prints/{id}: title, kind ('zwykly'|'kot'|'czesc'|'sprzedaz'), status ('plan' pomysł | 'queue' kolejka | 'printing' w trakcie | 'done' gotowe | 'failed' nieudane),
     file (nazwa pliku), link (tylko https), filamentId (dom_filaments), grams, minutes (czas druku), qty (sztuk), note,
     photo {assetId, thumbId, sha}, startedAt (ISO), doneAt (RRRR-MM-DD), failReason, usedG (zużyte przy nieudanym),
     deducted (true: gramy już odjęte ze szpuli, żeby nie odjąć dwa razy)
     kocie gadżety: safe {small, edges, strings, stable, nochew: true|false} (lista CAT_SAFE w dom-zasady.js)
     części zamienne: device (sprzęt), dims (wymiary, tekst), broken {zdjęcie zepsutej części}, source ('gotowy' model z sieci | 'projekt' do zrobienia)
     na sprzedaż: price (grosze), license, ideaId (dom_ideas: test popytu w „Czy to się opłaca?”), saleId (dom_sales, taxKind 'print'), itemId (dom_items)
   dom_filaments/{id}: type ('PLA'|'PETG'|'ASA'|'TPU'|'ABS'|'inne'), brand, colorName, color (#rrggbb), totalG (1000), leftG (maleje po wydruku),
     price (grosze za szpulę), openedAt, empty (true: zużyta)
   dom_models/{id}: moje modele 3D (pliki): name, status ('idea'|'design'|'tested'|'listed'), photos [], version, filament (tekst), settings (zalecane ustawienia),
     portal (id z PORTALS3D), link (https), price (grosze), fee (% prowizji, wpisany po sprawdzeniu u źródła), license, downloads, sales, revenue (grosze),
     checks {test, photos, desc, license, noip: true|false}: kontrola przed publikacją
   Ustawienia (dom_settings/main): kwhPrice (grosze za 1 kWh, do dwóch miejsc po przecinku, np. 112.34), printerW (średnia moc drukarki w W), failPct (% zapasu na nieudane, domyślnie 10). */
import {esc, live, one, on, add, patch, remove, toast, success, sheet, closeSheet, empty, settings, zl, parseZl, fmtD, today, plural, blob,
  uploadPhoto, pickFiles, matches, safeUrl, me, nowIso} from './wspolne.js';
import {K1MAX, FIL, FIL_SRC, USES, ENCLOSURE, CAT_SAFE, PORTALS3D, NIEREJ, LICENSE_NOTE, LICENSES, CHECKED} from './dom-zasady.js';

export const COLS = ['dom_prints', 'dom_filaments', 'dom_models', 'dom_settings', 'dom_ideas', 'dom_sales'];
export const KINDS = [['zwykly', '🖨️', 'Zwykły wydruk'], ['kot', '🐱', 'Kocie gadżety'], ['czesc', '🔩', 'Część zamienna'], ['sprzedaz', '🏷️', 'Na sprzedaż']];
export const STATUS = [['plan', '💡', 'Pomysł'], ['queue', '⏳', 'Kolejka'], ['printing', '🖨️', 'W trakcie'], ['done', '✅', 'Gotowe'], ['failed', '❌', 'Nieudane']];
export const TYPES = ['PLA', 'PETG', 'ASA', 'TPU', 'ABS', 'inne'];
export const MSTAT = [['idea', '💡', 'Pomysł'], ['design', '✏️', 'W projekcie'], ['tested', '🧪', 'Przetestowany wydruk'], ['listed', '🌐', 'Wystawiony']];
export const CHECKS = [['test', 'Wydruk próbny zrobiony i sprawdzony'], ['photos', 'Zdjęcia prawdziwego wydruku'], ['desc', 'Opis z ustawieniami i filamentem'],
  ['license', 'Wybrana licencja'], ['noip', 'Bez cudzych znaków, logo i postaci']];
export const FAILS = ['Odkleiło się od stołu', 'Spaghetti / przesunięte warstwy', 'Zatkana dysza', 'Skończył się filament', 'Złe wymiary', 'Inne'];
export const PDEF = {kwhPrice: null, printerW: null, failPct: 10};
export const pset = () => { const s = settings(); return {kwhPrice: s.kwhPrice ?? PDEF.kwhPrice, printerW: s.printerW ?? PDEF.printerW, failPct: s.failPct ?? PDEF.failPct}; };

/* ---------- obliczenia (czyste funkcje, testowane) ---------- */
/* koszt wydruku w groszach: filament + prąd + zapas na nieudane; null, gdy nie ma żadnych danych */
export function printCost(p, fil, s = pset()) {
  const g = (Number(p.grams) || 0) * (Number(p.qty) || 1), h = (Number(p.minutes) || 0) * (Number(p.qty) || 1) / 60;
  const filC = fil?.price > 0 && fil.totalG > 0 && g > 0 ? g * fil.price / fil.totalG : null;
  const elC = s.kwhPrice > 0 && s.printerW > 0 && h > 0 ? s.printerW / 1000 * h * s.kwhPrice : null;
  if (filC == null && elC == null) return null;
  const base = (filC || 0) + (elC || 0), margin = base * (Number(s.failPct) || 0) / 100;
  return {fil: filC, el: elC, margin, total: Math.round(base + margin),
    missing: [g > 0 && filC == null ? 'cena szpuli' : '', h > 0 && elC == null ? 'prąd i moc w ⚙️' : ''].filter(Boolean)};
}
/* ile gramów czeka w kolejce na daną szpulę (wydruki nieodjęte jeszcze ze szpuli) */
export const pending = (prints, filId, skip) => prints.filter(p => p.filamentId === filId && p.id !== skip && ['queue', 'printing'].includes(p.status) && !p.deducted)
  .reduce((a, p) => a + (Number(p.grams) || 0) * (Number(p.qty) || 1), 0);
/* czy starczy filamentu na wydruk p (razem z tym, co już czeka w kolejce przed nim) */
export function enough(p, fil, prints) {
  if (!fil || !(p.grams > 0) || fil.leftG == null) return null;
  const need = (Number(p.grams) || 0) * (Number(p.qty) || 1), before = pending(prints, fil.id, p.id);
  return {need, left: fil.leftG, free: fil.leftG - before, ok: fil.leftG - before >= need};
}
/* kiedy wydruk powinien się skończyć (ISO) */
export const eta = p => p.status === 'printing' && p.startedAt && p.minutes > 0 ? new Date(new Date(p.startedAt).getTime() + p.minutes * (Number(p.qty) || 1) * 60000).toISOString() : null;
export const safeCount = p => CAT_SAFE.filter(([k]) => p.safe?.[k]).length;
export const checksDone = m => CHECKS.filter(([k]) => m.checks?.[k]).length;
/* szacunkowy przychód z modelu: sprzedaże × cena × (1 − prowizja) */
export const estRevenue = m => m.sales > 0 && m.price > 0 && m.fee != null ? Math.round(m.sales * m.price * (100 - m.fee) / 100) : null;
const hm = min => { min = Math.round(min || 0); const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h${m ? ' ' + m + ' min' : ''}` : `${m} min`; };

/* ---------- dane ---------- */
const prints = () => live('dom_prints');
const fils = () => live('dom_filaments').sort((a, b) => (!!a.empty - !!b.empty) || (a.type || '').localeCompare(b.type || '') || (a.colorName || '').localeCompare(b.colorName || '', 'pl'));
const models = () => live('dom_models').sort((a, b) => MSTAT.findIndex(s => s[0] === a.status) - MSTAT.findIndex(s => s[0] === b.status) || (a.name || '').localeCompare(b.name || '', 'pl'));
const filOf = p => p?.filamentId ? one('dom_filaments', p.filamentId) : null;
const filName = f => f ? [f.type, f.colorName, f.brand].filter(Boolean).join(' · ') : 'bez szpuli';
const kindOf = k => KINDS.find(x => x[0] === k) || KINDS[0], statOf = s => STATUS.find(x => x[0] === s) || STATUS[1];
const dot = f => `<span class="dom-sw" style="background:${/^#[0-9a-f]{6}$/i.test(f?.color || '') ? f.color : '#ddd'}"></span>`;

/* odejmij gramy ze szpuli raz; „Cofnij” przywraca gramy i poprzedni stan wydruku (back) */
async function deduct(p, g, msg, back) {
  const f = filOf(p), ch = {deducted: true}, undoP = {deducted: false, ...(back || {})};
  if (!f || !(g > 0)) { await patch('dom_prints', p.id, ch); toast(msg, {undo: () => patch('dom_prints', p.id, undoP)}); return; }
  const was = f.leftG ?? f.totalG ?? 0, left = Math.max(0, Math.round(was - g));
  await patch('dom_filaments', f.id, {leftG: left}); await patch('dom_prints', p.id, ch);
  toast(`${msg} Ze szpuli ${filName(f)} odjąłem ${Math.round(g)} g, zostało ${left} g.`, {undo: async () => { await patch('dom_filaments', f.id, {leftG: was}); await patch('dom_prints', p.id, undoP); }});
}
export async function markDone(p) {
  const back = {status: p.status, doneAt: p.doneAt ?? null};
  await patch('dom_prints', p.id, {status: 'done', doneAt: today()});
  if (!p.deducted) await deduct({...p}, (Number(p.grams) || 0) * (Number(p.qty) || 1), 'Gotowe.', back); else success('Gotowe.');
}

/* ---------- Na dziś i szukanie ---------- */
export function tasks(d = today()) {
  const out = [], now = new Date().toISOString(), all = prints(), sn = x => x.snoozeUntil && x.snoozeUntil > d;
  const snooze = x => () => patch('dom_prints', x.id, {snoozeUntil: addDay(d)}).then(() => toast('Przypomnę jutro.'));
  for (const p of all) {
    if (sn(p)) continue;
    const e = eta(p);
    if (e && e <= now) out.push({id: 'pr-' + p.id, icon: '🖨️', text: `Wydruk „${p.title || 'bez nazwy'}” powinien być gotowy.`, act: 'Gotowe', run: () => markDone(p), snooze: snooze(p)});
    if (p.status === 'queue') { const en = enough(p, filOf(p), all); if (en && !en.ok) out.push({id: 'fil-' + p.id, icon: '🧵', text: `Na „${p.title || 'wydruk'}” nie starczy filamentu ${filName(filOf(p))}: potrzeba ${en.need} g, wolne ${Math.max(0, Math.round(en.free))} g.`, act: 'Otwórz', run: () => printSheet(p), snooze: snooze(p)}); }
  }
  return out;
}
const addDay = d => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + 1); return x.toISOString().slice(0, 10); };
export function search(q) {
  return [
    ...prints().filter(p => matches(q, p.title, p.file, p.device, p.note, kindOf(p.kind)[2])).map(p => ({icon: kindOf(p.kind)[1], title: p.title || 'Wydruk', sub: `Druk 3D · ${statOf(p.status)[2].toLowerCase()}`, open: () => printSheet(p)})),
    ...fils().filter(f => matches(q, f.type, f.colorName, f.brand, 'filament szpula')).map(f => ({icon: '🧵', title: filName(f), sub: `filament: zostało ${f.leftG ?? '?'} g`, open: () => filSheet(f)})),
    ...models().filter(m => matches(q, m.name, m.portal, 'model')).map(m => ({icon: '🧊', title: m.name || 'Model', sub: `mój model 3D · ${(MSTAT.find(s => s[0] === m.status) || MSTAT[0])[2].toLowerCase()}`, open: () => modelSheet(m)}))
  ];
}

/* ---------- widok ---------- */
let host = null, offs = [], view = 'wydruki', use = 'kot';
export function render(el) { host = el; for (const f of offs) f(); offs = COLS.map(c => on(c, draw)); draw(); }
export function leave() { for (const f of offs) f(); offs = []; host = null; }
export function fab() { if (view === 'filamenty') return filSheet(); if (view === 'modele') return modelSheet(); return printSheet(view === 'projekty' ? {kind: 'kot', status: 'plan'} : null); }
export function click(e) {
  const t = e.target.closest('[data-dv],[data-pr],[data-fl],[data-md],[data-use],[data-np]'); if (!t || !host?.contains(t)) return false;
  const d = t.dataset;
  if (d.dv) { view = d.dv; draw(); }
  else if (d.pr) printSheet(one('dom_prints', d.pr));
  else if (d.fl) filSheet(one('dom_filaments', d.fl));
  else if (d.md) modelSheet(one('dom_models', d.md));
  else if (d.use) { use = d.use; draw(); }
  else if (d.np) printSheet({kind: d.np, status: 'plan'});
  return true;
}
function draw() {
  if (!host?.isConnected) return;
  const seg = `<div class="dom-seg" role="group" aria-label="Widok">${[['wydruki', 'Wydruki'], ['projekty', 'Projekty'], ['filamenty', 'Filamenty'], ['modele', 'Modele']].map(([v, l]) => `<button type="button" data-dv="${v}" aria-pressed="${view === v}">${l}</button>`).join('')}</div>`;
  host.innerHTML = seg + (view === 'wydruki' ? vPrints() : view === 'projekty' ? vProjects() : view === 'filamenty' ? vFils() : vModels());
}
/* koszt: przy nieudanym tylko zużyte gramy i czas */
const costOf = p => printCost(p.status === 'failed' ? {...p, grams: p.usedG || 0, qty: 1} : p, filOf(p));
function row(p) {
  const f = filOf(p), c = costOf(p), st = statOf(p.status), e = eta(p), en = p.status === 'queue' ? enough(p, f, prints()) : null;
  const sub = [f ? '' : 'bez szpuli', p.grams ? `${p.grams * (p.qty || 1)} g` : '', p.minutes ? hm(p.minutes * (p.qty || 1)) : '', c ? zl(c.total) : '',
    e ? `gotowe ok. ${new Date(e).toLocaleTimeString('pl-PL', {hour: '2-digit', minute: '2-digit'})}` : '', p.status === 'failed' && p.failReason ? p.failReason : '', p.status === 'done' && p.doneAt ? fmtD(p.doneAt) : ''].filter(Boolean);
  return `<button type="button" class="dom-row" data-pr="${esc(p.id)}" style="width:100%;text-align:left"><div class="dom-ph">${p.photo ? `<img src="${blob(p.photo.thumbId)}" alt="" style="width:100%;height:100%;object-fit:cover">` : kindOf(p.kind)[1]}</div>
    <span class="t" style="flex:1;min-width:0"><b>${f ? dot(f) : ''}${esc(p.title || 'Bez nazwy')}${p.qty > 1 ? ' ×' + p.qty : ''}</b><span class="dom-mini">${esc(sub.join(' · '))}</span>${en && !en.ok ? `<span class="dom-mini" style="color:#b45309">⚠️ Nie starczy filamentu: wolne ${Math.max(0, Math.round(en.free))} g z potrzebnych ${en.need} g</span>` : ''}</span>
    <span class="dom-badge">${st[1]} ${esc(st[2])}</span></button>`;
}
function vPrints() {
  const all = prints().filter(p => p.status !== 'plan'), by = s => all.filter(p => p.status === s);
  const month = today().slice(0, 7), done = all.filter(p => (p.status === 'done' || p.status === 'failed') && (p.doneAt || '').startsWith(month));
  const g = done.reduce((a, p) => a + (p.status === 'failed' ? (p.usedG || 0) : (p.grams || 0) * (p.qty || 1)), 0), cost = done.reduce((a, p) => a + (costOf(p)?.total || 0), 0);
  const s = pset(), miss = !(s.kwhPrice > 0 && s.printerW > 0);
  const grp = (st, lim) => { const l = by(st).sort((a, b) => (b.doneAt || b.updatedAt || '').localeCompare(a.doneAt || a.updatedAt || '')); return l.length ? `<div class="dom-card"><b>${statOf(st)[1]} ${statOf(st)[2]} (${l.length})</b>${l.slice(0, lim).map(row).join('')}${l.length > lim ? `<span class="dom-mini">i ${l.length - lim} wcześniejszych (znajdziesz je w 🔍)</span>` : ''}</div>` : ''; };
  return `<div class="dom-kpis"><div class="dom-kpi"><div class="l">W kolejce</div><div class="v">${by('queue').length}</div></div><div class="dom-kpi"><div class="l">Ten miesiąc</div><div class="v">${Math.round(g)} g</div></div><div class="dom-kpi"><div class="l">Koszt</div><div class="v">${zl(cost, {short: true})}</div></div></div>
    ${miss ? `<div class="dom-card info"><b>Koszt prądu</b><span class="dom-mini">Wpisz w ⚙️ cenę prądu za kWh i średnią moc drukarki, wtedy policzę koszt każdego wydruku. ${esc(K1MAX.text)}</span></div>` : ''}
    ${all.length ? grp('printing', 10) + grp('queue', 30) + grp('done', 10) + grp('failed', 10) : `<div class="dom-card">${empty('Brak wydruków', 'Dodaj przyciskiem ＋ pierwszy wydruk do kolejki: plik, filament, gramy i czas ze slicera.', 'calc')}</div>`}`;
}
function vProjects() {
  const all = prints(), sec = (k, intro) => { const l = all.filter(p => p.kind === k); const [, ic, nm] = kindOf(k);
    return `<div class="dom-h2">${ic} ${nm}</div>${intro}<div class="dom-card">${l.length ? l.map(row).join('') : `<span class="dom-mini">Na razie pusto.</span>`}<button type="button" class="dom-btn sm" data-np="${k}">＋ ${k === 'kot' ? 'Kocie gadżety' : k === 'czesc' ? 'Część zamienna' : 'Wydruk na sprzedaż'}</button></div>`; };
  return sec('kot', `<p class="dom-mini" style="margin:0">Przy każdym projekcie odhacz bezpieczeństwo: bez drobnych odpadających elementów, ostrych krawędzi i sznurków.</p>`)
    + sec('czesc', `<p class="dom-mini" style="margin:0">Sprzęt, zdjęcie zepsutej części, wymiary i gotowy model z sieci albo projekt do zrobienia.</p>`)
    + sec('sprzedaz', `<p class="dom-mini" style="margin:0">Przed serią zrób tani test popytu w „Czy to się opłaca?”. Dobry pomysł przenosisz jednym stuknięciem do Sprzedaży.</p>`);
}
function vFils() {
  const l = fils(), all = prints(), u = USES.find(x => x[0] === use) || USES[0];
  const card = f => { const left = f.leftG ?? 0, tot = f.totalG || 1000, pend = pending(all, f.id), pct = Math.max(0, Math.min(100, left / tot * 100));
    return `<button type="button" class="dom-row" data-fl="${esc(f.id)}" style="width:100%;text-align:left;flex-wrap:wrap"><span class="t" style="flex:1;min-width:0"><b>${dot(f)}${esc(filName(f))}</b><span class="dom-mini">${f.empty ? 'zużyta' : `zostało ${Math.round(left)} g z ${tot} g${pend ? ` · w kolejce ${pend} g` : ''}${f.price ? ' · ' + zl(f.price) + ' za szpulę' : ''}`}</span>
      <div class="dom-bar${pend > left ? ' low' : left < 150 ? ' near' : ''}"><i style="width:${pct}%"></i></div>${pend > left ? `<span class="dom-mini" style="color:#b45309">⚠️ Na wydruki w kolejce nie starczy: brakuje ${Math.round(pend - left)} g.</span>` : ''}</span></button>`; };
  const match = l.filter(f => !f.empty && u[3].includes(f.type));
  return `<div class="dom-card"><b>🧵 Szpule</b>${l.length ? l.map(card).join('') : '<span class="dom-mini">Dodaj szpule przyciskiem ＋: typ, kolor, waga i cena. Po każdym wydruku ilość zmniejsza się sama.</span>'}</div>
    <div class="dom-h2">Jaki filament do czego</div>
    <div class="dom-chips" style="flex-wrap:wrap">${USES.map(([k, ic, n]) => `<button type="button" class="dom-chip" data-use="${k}" aria-pressed="${use === k}">${ic} ${esc(n)}</button>`).join('')}</div>
    <div class="dom-card ok"><b>${u[1]} ${esc(u[2])}: ${esc(u[3].join(' albo '))}</b><span class="dom-mini">${esc(u[4])}</span>
      <span class="dom-mini">${match.length ? 'Masz: ' + esc(match.map(filName).join(', ')) : `Nie masz teraz szpuli ${esc(u[3].join(' ani '))}.`}</span></div>
    <div class="dom-card">${Object.entries(FIL).map(([k, v]) => `<div class="dom-r1" style="align-items:flex-start"><b style="min-width:52px">${k}</b><span class="dom-mini" style="flex:1">${esc(v.text)}${v.hdt ? ` <a href="${esc(v.url)}" target="_blank" rel="noopener">karta producenta</a>` : ''}</span></div>`).join('')}
      <span class="dom-mini">⚠️ ${esc(ENCLOSURE.text)}</span>
      <span class="dom-mini">Temperatury z kart Prusament (ugięcie pod obciążeniem, ISO 75), sprawdzone ${esc(fmtD(CHECKED))}. Inne marki mogą się różnić: sprawdź kartę swojej szpuli. Źródła: ${FIL_SRC.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(', ')}.</span></div>`;
}
function vModels() {
  const l = models(), rev = l.reduce((a, m) => a + (m.revenue ?? estRevenue(m) ?? 0), 0), dl = l.reduce((a, m) => a + (Number(m.downloads) || 0), 0), sold = l.reduce((a, m) => a + (Number(m.sales) || 0), 0);
  return `<div class="dom-kpis"><div class="dom-kpi"><div class="l">Pobrania</div><div class="v">${dl}</div></div><div class="dom-kpi"><div class="l">Sprzedaże</div><div class="v">${sold}</div></div><div class="dom-kpi"><div class="l">Przychód</div><div class="v">${zl(rev, {short: true})}</div></div></div>
    ${l.length ? MSTAT.map(([k, ic, n]) => { const g = l.filter(m => (m.status || 'idea') === k); return g.length ? `<div class="dom-card"><b>${ic} ${esc(n)} (${g.length})</b>${g.map(m => `<button type="button" class="dom-row" data-md="${esc(m.id)}" style="width:100%;text-align:left"><div class="dom-ph">${m.photos?.[0] ? `<img src="${blob(m.photos[0].thumbId)}" alt="" style="width:100%;height:100%;object-fit:cover">` : '🧊'}</div><span class="t" style="flex:1;min-width:0"><b>${esc(m.name || 'Bez nazwy')}${m.version ? ' · v' + esc(m.version) : ''}</b><span class="dom-mini">${esc([portalName(m.portal), m.price ? zl(m.price) : '', `kontrola ${checksDone(m)}/${CHECKS.length}`, m.sales ? `${m.sales} ${plural(m.sales, 'sprzedaż', 'sprzedaże', 'sprzedaży')}` : ''].filter(Boolean).join(' · '))}</span></span></button>`).join('')}</div>` : ''; }).join('')
      : `<div class="dom-card">${empty('Brak modeli', 'Dodaj przyciskiem ＋ własny projekt: od pomysłu, przez wydruk próbny, do wystawienia na portalu.', 'calc')}</div>`}
    <div class="dom-card info"><b>Licencja i podatki</b><span class="dom-mini">${esc(LICENSE_NOTE)}</span><span class="dom-mini">${esc(NIEREJ.text)} <a href="${esc(NIEREJ.url)}" target="_blank" rel="noopener">Źródło</a>, sprawdzone ${esc(fmtD(NIEREJ.checked))}. To informacja, nie porada podatkowa.</span></div>`;
}
const portalName = id => (PORTALS3D.find(p => p.id === id) || {name: ''}).name;

/* ---------- arkusze ---------- */
const fld = (label, inner) => `<label class="dom-fld"><span>${label}</span>${inner}</label>`;
const inp = (f, v, extra = '') => `<input data-f="${f}" value="${esc(v ?? '')}" ${extra}>`;
const inZl = gr => gr != null ? (gr / 100).toFixed(2).replace('.', ',') : '';
const val = (el, f) => el.querySelector(`[data-f="${f}"]`)?.value.trim() ?? '';
const num = (el, f) => { const t = val(el, f).replace(',', '.'); return t === '' ? null : Number.isFinite(Number(t)) && Number(t) >= 0 ? Number(t) : NaN; };
const tgl = (k, on, label) => `<label class="dom-tglrow"><span>${esc(label)}</span><button type="button" class="dom-tgl" role="switch" data-tk="${k}" aria-checked="${!!on}" aria-label="${esc(label)}"></button></label>`;
const ph = (p, k, label) => `<div class="dom-fld"><span>${label}</span><div class="dom-phs">${p ? `<div class="dom-phx"><img src="${blob(p.thumbId)}" alt=""><button type="button" data-rmph="${k}" aria-label="Usuń zdjęcie">×</button></div>` : `<button type="button" class="dom-phadd" data-addph="${k}" aria-label="Dodaj zdjęcie">＋📷</button>`}</div></div>`;
const diff = (a, b) => Object.fromEntries(Object.entries(a).filter(([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify(b?.[k] ?? null)));

export function printSheet(p0) {
  const isNew = !p0?.id, p = {kind: 'zwykly', status: 'queue', qty: 1, ...(p0 || {})};
  if (isNew && !p.filamentId) { const f = fils().find(x => !x.empty); if (f) p.filamentId = f.id; }
  const d = {photo: p.photo || null, broken: p.broken || null, safe: {...(p.safe || {})}, kind: p.kind, status: p.status};
  const el = sheet({title: isNew ? 'Nowy wydruk' : (p.title || 'Wydruk'), body: '<div data-pb style="display:flex;flex-direction:column;gap:12px"></div>',
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const body = el.querySelector('[data-pb]');
  const keep = () => { for (const i of body.querySelectorAll('[data-f]')) p[i.dataset.f] = i.value; };
  const cur = () => ({title: val(el, 'title'), grams: num(el, 'grams'), minutes: (num(el, 'h') || 0) * 60 + (num(el, 'm') || 0), qty: num(el, 'qty') || 1, filamentId: val(el, 'filamentId') || null});
  const calc = () => {
    const c = cur(), f = c.filamentId ? one('dom_filaments', c.filamentId) : null, cost = printCost(c, f), en = enough({...c, id: p.id}, f, prints());
    el.querySelector('[data-calc]').innerHTML = cost ? `<div class="dom-r1"><span>Filament</span><b>${cost.fil != null ? zl(cost.fil) : '–'}</b></div><div class="dom-r1"><span>Prąd</span><b>${cost.el != null ? zl(cost.el) : '–'}</b></div><div class="dom-r1"><span>Zapas na nieudane (${pset().failPct}%)</span><b>${zl(cost.margin)}</b></div><div class="dom-r1"><span>Razem</span><b>${zl(cost.total)}</b></div>${cost.missing.length ? `<span class="dom-mini">Brakuje: ${esc(cost.missing.join(', '))}.</span>` : ''}`
      : '<span class="dom-mini">Wpisz gramy i czas ze slicera. Cenę szpuli dodasz w Filamentach, a prąd w ⚙️.</span>';
    el.querySelector('[data-en]').innerHTML = en && !en.ok ? `<div class="dom-card warn"><b>Nie starczy filamentu</b><span class="dom-mini">Na szpuli ${Math.round(en.left)} g, ${en.left - en.free > 0 ? `${Math.round(en.left - en.free)} g czeka już w kolejce, ` : ''}a ten wydruk potrzebuje ${en.need} g.</span></div>` : '';
  };
  const draw = () => {
    const k = d.kind, sale = p.saleId ? one('dom_sales', p.saleId) : null, idea = p.ideaId ? one('dom_ideas', p.ideaId) : null, st = d.status;
    const mins = p.h != null || p.m != null ? (Number(String(p.h).replace(',', '.')) || 0) * 60 + (Number(String(p.m).replace(',', '.')) || 0) : Math.round(Number(p.minutes) || 0);
    body.innerHTML = `
      ${fld('Co drukuję', inp('title', p.title, 'autocomplete="off" placeholder="np. podstawka pod miskę"'))}
      <div class="dom-seg" role="group" aria-label="Rodzaj">${KINDS.map(([v, ic]) => `<button type="button" data-kind="${v}" aria-pressed="${k === v}">${ic} ${{zwykly: 'Zwykły', kot: 'Kot', czesc: 'Część', sprzedaz: 'Sprzedaż'}[v]}</button>`).join('')}</div>
      <div class="dom-fld"><span>Stan</span><div class="dom-chips" style="flex-wrap:wrap">${STATUS.map(([v, ic, l]) => `<button type="button" class="dom-chip" data-st="${v}" aria-pressed="${st === v}">${ic} ${l}</button>`).join('')}</div></div>
      ${st === 'failed' ? `<div class="dom-card warn"><b>Co poszło nie tak</b><div class="dom-chips" style="flex-wrap:wrap">${FAILS.map(r => `<button type="button" class="dom-chip" data-fr="${esc(r)}" aria-pressed="${p.failReason === r}">${esc(r)}</button>`).join('')}</div>${fld('Przyczyna (własnymi słowami)', inp('failReason', p.failReason))}${fld('Zużyte gramy (do odjęcia ze szpuli)', inp('usedG', p.usedG, 'inputmode="numeric" placeholder="np. 20"'))}</div>` : ''}
      ${fld('Filament', `<select data-f="filamentId"><option value="">bez szpuli</option>${fils().filter(f => !f.empty || f.id === p.filamentId).map(f => `<option value="${esc(f.id)}"${p.filamentId === f.id ? ' selected' : ''}>${esc(filName(f))} (${Math.round(f.leftG ?? 0)} g)</option>`).join('')}</select>`)}
      <div class="dom-g2">${fld('Gramy (1 szt.)', inp('grams', p.grams, 'inputmode="numeric" placeholder="ze slicera"'))}${fld('Sztuk', inp('qty', p.qty || 1, 'inputmode="numeric"'))}</div>
      <div class="dom-g2">${fld('Czas: godziny', inp('h', mins ? Math.floor(mins / 60) : '', 'inputmode="numeric" placeholder="0"'))}${fld('minuty', inp('m', mins ? mins % 60 : '', 'inputmode="numeric" placeholder="0"'))}</div>
      <div data-en></div><div class="dom-card ok" data-calc></div>
      <div class="dom-g2">${fld('Plik', inp('file', p.file, 'autocomplete="off" placeholder="np. miska_v2.3mf"'))}${fld('Link (https)', inp('link', p.link, 'inputmode="url" autocomplete="off" placeholder="https://"'))}</div>
      ${safeUrl(p.link) ? `<a class="dom-mini" href="${esc(safeUrl(p.link))}" target="_blank" rel="noopener">Otwórz link ›</a>` : ''}
      ${ph(d.photo, 'photo', 'Zdjęcie wydruku')}
      ${k === 'kot' ? `<div class="dom-card warn"><b>🐱 Bezpieczeństwo (${safeCount({safe: d.safe})}/${CAT_SAFE.length})</b>${CAT_SAFE.map(([sk, l]) => tgl('safe:' + sk, d.safe[sk], l)).join('')}<span class="dom-mini">Zanim dasz gadżet kotom, sprawdź każdy punkt. Pierwsze zabawy pod okiem.</span></div>` : ''}
      ${k === 'czesc' ? `<div class="dom-card"><b>🔩 Część zamienna</b>${fld('Do jakiego sprzętu', inp('device', p.device, 'placeholder="np. odkurzacz, uchwyt półki"'))}${fld('Wymiary (mm)', inp('dims', p.dims, 'placeholder="np. 42 × 18 × 6, otwór 5"'))}
        <div class="dom-seg" role="group" aria-label="Model">${[['gotowy', 'Gotowy model z sieci'], ['projekt', 'Projekt do zrobienia']].map(([v, l]) => `<button type="button" data-src="${v}" aria-pressed="${(p.source || 'gotowy') === v}">${l}</button>`).join('')}</div>
        ${ph(d.broken, 'broken', 'Zdjęcie zepsutej części')}<span class="dom-mini">Mierz suwmiarką i dodaj 0,2–0,3 mm luzu do otworów i wcisków.</span></div>` : ''}
      ${k === 'sprzedaz' ? `<div class="dom-card"><b>🏷️ Na sprzedaż</b>${fld('Cena za sztukę (zł)', inp('price', typeof p.price === 'string' ? p.price : inZl(p.price), 'inputmode="decimal"'))}${fld('Licencja modelu', `<select data-f="license"><option value="">nie sprawdzona</option>${LICENSES.map(l => `<option${p.license === l ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`)}
        ${/NC/.test(p.license || '') ? '<div class="dom-card warn"><span class="dom-mini">⚠️ Licencja NC (niekomercyjna) zabrania sprzedaży wydruków tego modelu.</span></div>' : ''}
        <div class="dom-card info"><b>Test popytu</b>${idea ? `<span class="dom-mini">${esc([idea.price ? 'cena ' + zl(idea.price) : '', idea.cost ? 'koszt ' + zl(idea.cost) : '', idea.test?.inquiries != null ? `zapytań: ${idea.test.inquiries}` : '', idea.test?.result ? 'wynik: ' + idea.test.result : ''].filter(Boolean).join(' · ') || 'Zapisany w „Czy to się opłaca?”.')}</span>` : '<span class="dom-mini">Policz zysk na sztuce i stawkę za godzinę, zanim zrobisz serię.</span>'}
          <button type="button" class="dom-btn sm" data-idea>${idea ? 'Otwórz test popytu' : '💡 Test popytu (Czy to się opłaca?)'}</button></div>
        ${sale ? `<span class="dom-mini">✅ W Sprzedaży jako „Wydruk 3D na sprzedaż”.</span>` : isNew ? '' : '<button type="button" class="dom-btn pri sm" data-tosale>➡️ Do Sprzedaży</button>'}
        <span class="dom-mini">${esc(LICENSE_NOTE)}</span><span class="dom-mini">${esc(NIEREJ.text)} <a href="${esc(NIEREJ.url)}" target="_blank" rel="noopener">Źródło</a></span></div>` : ''}
      ${fld('Notatka', `<textarea data-f="note" rows="2" placeholder="ustawienia, co poprawić następnym razem">${esc(p.note || '')}</textarea>`)}
      ${!isNew ? '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń wydruk</button>' : ''}`;
    calc();
  };
  draw();
  el.addEventListener('input', e => { if (['grams', 'qty', 'h', 'm'].includes(e.target.dataset.f)) calc(); });
  el.addEventListener('change', e => { if (e.target.dataset.f === 'filamentId') calc(); if (e.target.dataset.f === 'license') { keep(); draw(); } });
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
    const s = b.dataset;
    if (s.kind) { keep(); d.kind = s.kind; draw(); return; }
    if (s.st) { keep(); d.status = s.st; draw(); return; }
    if (s.fr) { keep(); p.failReason = s.fr; draw(); return; }
    if (s.src) { keep(); p.source = s.src; draw(); return; }
    if (s.tk) { const [, sk] = s.tk.split(':'); d.safe[sk] = !d.safe[sk]; keep(); draw(); return; }
    if (s.rmph) { keep(); d[s.rmph] = null; draw(); return; }
    if (s.addph) { keep(); const [f] = await pickFiles({camera: true}); if (!f) return; try { d[s.addph] = await uploadPhoto(f); } catch { toast('Nie udało się wgrać zdjęcia.', {bad: true}); } draw(); return; }
    if (s.del !== undefined) { closeSheet(); remove('dom_prints', p.id, 'Usunięto wydruk'); return; }
    if (s.idea !== undefined) { const id = await save(true); if (!id) return; return openIdea(one('dom_prints', id) || {...p, id}); }
    if (s.tosale !== undefined) { const id = await save(true); if (id) toSale(one('dom_prints', id)); return; }
    if (s.ok !== undefined) save();
  });
  async function save(stay) {
    keep();
    const c = cur(), price = val(el, 'price');
    if ([c.grams, num(el, 'h'), num(el, 'm'), num(el, 'qty'), num(el, 'usedG')].some(Number.isNaN)) { toast('Wpisz liczby, np. 35 albo 2.', {bad: true}); return null; }
    if (val(el, 'link') && !safeUrl(val(el, 'link'))) { toast('Link musi zaczynać się od https://', {bad: true}); return null; }
    if (price && parseZl(price) == null) { toast('Cena: wpisz kwotę, np. 25 albo 19,99.', {bad: true}); return null; }
    const ch = {title: c.title || 'Wydruk', kind: d.kind, status: d.status, filamentId: c.filamentId, grams: c.grams, minutes: c.minutes || null, qty: Math.max(1, Math.round(c.qty)),
      file: val(el, 'file'), link: safeUrl(val(el, 'link')) || '', note: val(el, 'note'), photo: d.photo, broken: d.broken};
    if (d.kind === 'kot') ch.safe = d.safe;
    if (d.kind === 'czesc') Object.assign(ch, {device: val(el, 'device'), dims: val(el, 'dims'), source: p.source || 'gotowy'});
    if (d.kind === 'sprzedaz') Object.assign(ch, {price: parseZl(price), license: val(el, 'license')});
    if (d.status === 'failed') Object.assign(ch, {failReason: val(el, 'failReason') || p.failReason || '', usedG: num(el, 'usedG')});
    const was = p0?.status;
    if (d.status === 'printing' && was !== 'printing') ch.startedAt = nowIso();
    if ((d.status === 'done' || d.status === 'failed') && was !== d.status) ch.doneAt = today();
    try {
      let id = p.id;
      if (isNew && !id) { id = await add('dom_prints', ch); p.id = id; }
      else { const df = diff(ch, p0); if (Object.keys(df).length) await patch('dom_prints', id, df); }
      const fresh = {...p, ...ch, id};
      if (!stay) closeSheet();
      if (!p.deducted && (d.status === 'done' || (d.status === 'failed' && ch.usedG > 0)) && was !== d.status) { p.deducted = true; await deduct(fresh, d.status === 'done' ? (ch.grams || 0) * ch.qty : ch.usedG, d.status === 'done' ? 'Gotowe.' : 'Zapisano nieudany wydruk.', {status: was || 'queue', doneAt: p0?.doneAt ?? null}); }
      else if (!stay) success(isNew ? 'Dodano wydruk' : 'Zapisano');
      p0 = {...fresh}; return id;
    } catch { toast('Nie udało się zapisać.', {bad: true}); return null; }
  }
}

/* test popytu w „Czy to się opłaca?” (dom_ideas) i przejście do Sprzedaży */
async function openIdea(p) {
  const S = await import('./dom-sprzedaz.js');
  const idea = p.ideaId ? one('dom_ideas', p.ideaId) : null, c = printCost(p, filOf(p));
  S.ideaSheet(idea || {name: p.title, type: 'produkt', price: p.price ?? null, cost: c ? Math.round(c.total / (p.qty || 1)) : null, fromPrint: p.id}, id => { if (id && id !== p.ideaId) patch('dom_prints', p.id, {ideaId: id}); });
}
export async function toSale(p) {
  if (!p || p.saleId) return;
  const S = await import('./dom-sprzedaz.js');
  try {
    const itemId = await add('dom_items', {name: p.title, kind: 'wydruk', owner: me(), photos: p.photo ? [p.photo] : [], cond: 'nowy', fromPrint: p.id, qty: p.qty || 1});
    const saleId = await S.sellItem(itemId, {taxKind: 'print', price: p.price ?? null, fromPrint: p.id});
    await patch('dom_prints', p.id, {saleId, itemId});
    closeSheet();
    toast('Dodano do Sprzedaży jako „Wydruk 3D na sprzedaż”.', {undo: async () => { await patch('dom_sales', saleId, {deleted: true, deletedAt: nowIso()}); await patch('dom_items', itemId, {deleted: true, deletedAt: nowIso()}); await patch('dom_prints', p.id, {saleId: null, itemId: null}); }});
  } catch { toast('Nie udało się dodać do Sprzedaży.', {bad: true}); }
}

export function filSheet(f) {
  const isNew = !f; f = f || {type: 'PLA', totalG: 1000, color: '#9ca3af'};
  const el = sheet({title: isNew ? 'Nowa szpula' : filName(f), body: `
    <div class="dom-seg" role="group" aria-label="Typ">${TYPES.map(t => `<button type="button" data-ty="${t}" aria-pressed="${f.type === t}">${t}</button>`).join('')}</div>
    <div class="dom-g2">${fld('Kolor', inp('colorName', f.colorName, 'autocomplete="off" placeholder="np. biały"'))}${fld('Odcień', inp('color', f.color || '#9ca3af', 'type="color"'))}</div>
    ${fld('Marka', inp('brand', f.brand, 'autocomplete="off" placeholder="np. Creality Hyper"'))}
    <div class="dom-g2">${fld('Waga szpuli (g)', inp('totalG', f.totalG ?? 1000, 'inputmode="numeric"'))}${fld('Zostało (g)', inp('leftG', f.leftG ?? f.totalG ?? 1000, 'inputmode="numeric"'))}</div>
    ${fld('Cena szpuli (zł)', inp('price', inZl(f.price), 'inputmode="decimal" placeholder="z paragonu"'))}
    <span class="dom-mini">Po każdym gotowym wydruku odejmuję gramy sam. Gdy zważysz szpulę, wpisz „Zostało” (bez pustej szpuli, która waży zwykle ok. 150–250 g).</span>
    ${FIL[f.type] ? `<div class="dom-card info"><span class="dom-mini">${esc(FIL[f.type].text)}</span></div>` : ''}
    ${!isNew ? `${tgl('empty', f.empty, 'Szpula zużyta')}<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń szpulę</button>` : ''}`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  let type = f.type, emptyS = !!f.empty;
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ty) { type = b.dataset.ty; for (const x of el.querySelectorAll('[data-ty]')) x.setAttribute('aria-pressed', x === b); return; }
    if (b.dataset.tk === 'empty') { emptyS = !emptyS; b.setAttribute('aria-checked', emptyS); return; }
    if (b.dataset.del !== undefined) { closeSheet(); remove('dom_filaments', f.id, 'Usunięto szpulę'); return; }
    if (b.dataset.ok === undefined) return;
    const tot = num(el, 'totalG'), left = num(el, 'leftG'), pr = val(el, 'price');
    if ([tot, left].some(Number.isNaN) || (pr && parseZl(pr) == null)) { toast('Wpisz liczby, np. 1000 albo 79,99.', {bad: true}); return; }
    const ch = {type, colorName: val(el, 'colorName'), color: val(el, 'color'), brand: val(el, 'brand'), totalG: tot ?? 1000, leftG: left ?? tot ?? 1000, price: parseZl(pr), empty: emptyS};
    try { if (isNew) await add('dom_filaments', {...ch, openedAt: today()}); else { const df = diff(ch, f); if (Object.keys(df).length) await patch('dom_filaments', f.id, df); } closeSheet(); success(isNew ? 'Dodano szpulę' : 'Zapisano'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

export function modelSheet(m) {
  const isNew = !m; m = m || {status: 'idea', checks: {}};
  const d = {photos: [...(m.photos || [])], checks: {...(m.checks || {})}, status: m.status || 'idea', portal: m.portal || ''};
  const el = sheet({title: isNew ? 'Nowy model 3D' : (m.name || 'Model'), body: '<div data-mb style="display:flex;flex-direction:column;gap:12px"></div>',
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const body = el.querySelector('[data-mb]'), keep = () => { for (const i of body.querySelectorAll('[data-f]')) m[i.dataset.f] = i.value; };
  const draw = () => {
    const po = PORTALS3D.find(p => p.id === d.portal), feeV = m.fee ?? po?.fee ?? '';
    const est = estRevenue({sales: Number(String(m.sales ?? '').replace(',', '.')) || 0, price: typeof m.price === 'string' ? parseZl(m.price) : m.price, fee: feeV === '' ? null : Number(feeV)});
    body.innerHTML = `
      ${fld('Nazwa', inp('name', m.name, 'autocomplete="off" placeholder="np. organizer na filament"'))}
      <div class="dom-chips" style="flex-wrap:wrap">${MSTAT.map(([v, ic, l]) => `<button type="button" class="dom-chip" data-ms="${v}" aria-pressed="${d.status === v}">${ic} ${l}</button>`).join('')}</div>
      ${d.status === 'listed' && checksDone(d) < CHECKS.length ? '<div class="dom-card warn"><span class="dom-mini">⚠️ Kontrola przed publikacją nie jest skończona. Odhacz wszystko, zanim wystawisz model.</span></div>' : ''}
      <div class="dom-fld"><span>Zdjęcia</span><div class="dom-phs">${d.photos.map((p, i) => `<div class="dom-phx"><img src="${blob(p.thumbId)}" alt=""><button type="button" data-rmm="${i}" aria-label="Usuń zdjęcie">×</button></div>`).join('')}<button type="button" class="dom-phadd" data-addm aria-label="Dodaj zdjęcia">＋📷</button></div></div>
      <div class="dom-g2">${fld('Wersja', inp('version', m.version, 'placeholder="np. 1.2"'))}${fld('Filament', inp('filament', m.filament, 'placeholder="np. PETG, 0,2 mm"'))}</div>
      ${fld('Zalecane ustawienia', `<textarea data-f="settings" rows="2" placeholder="warstwa, wypełnienie, podpory">${esc(m.settings || '')}</textarea>`)}
      <div class="dom-card"><b>Portal</b><select data-f="portalSel"><option value="">wybierz</option>${PORTALS3D.map(p => `<option value="${p.id}"${d.portal === p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
        ${po?.text ? `<span class="dom-mini">${esc(po.text)} ${po.url ? `<a href="${esc(po.url)}" target="_blank" rel="noopener">Sprawdź u źródła</a>` : ''} (sprawdzone ${esc(fmtD(po.checked))})</span>` : ''}
        ${fld('Link do modelu (https)', inp('link', m.link, 'inputmode="url" autocomplete="off" placeholder="https://"'))}
        <div class="dom-g2">${fld('Cena (zł)', inp('price', typeof m.price === 'string' ? m.price : inZl(m.price), 'inputmode="decimal"'))}${fld('Prowizja portalu (%)', inp('fee', feeV, 'inputmode="decimal" placeholder="z regulaminu"'))}</div>
        ${fld('Licencja', `<select data-f="license"><option value="">wybierz</option>${LICENSES.map(l => `<option${m.license === l ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`)}
        <div class="dom-g2">${fld('Pobrania', inp('downloads', m.downloads, 'inputmode="numeric"'))}${fld('Sprzedaże', inp('sales', m.sales, 'inputmode="numeric"'))}</div>
        ${fld('Przychód (zł)', inp('revenue', typeof m.revenue === 'string' ? m.revenue : inZl(m.revenue), `inputmode="decimal" placeholder="${est != null ? 'ok. ' + (est / 100).toFixed(2).replace('.', ',') : 'z wypłat portalu'}"`))}
        ${est != null ? `<span class="dom-mini">Szacunek z ceny, sprzedaży i prowizji: ${zl(est)}. Wpisz prawdziwą kwotę z wypłat, gdy ją znasz.</span>` : ''}</div>
      <div class="dom-card ${checksDone(d) === CHECKS.length ? 'ok' : ''}"><b>Kontrola przed publikacją (${checksDone(d)}/${CHECKS.length})</b>${CHECKS.map(([k, l]) => tgl('chk:' + k, d.checks[k], l)).join('')}</div>
      <div class="dom-card info"><span class="dom-mini">${esc(LICENSE_NOTE)}</span><span class="dom-mini">${esc(NIEREJ.text)}</span></div>
      ${!isNew ? '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń model</button>' : ''}`;
  };
  draw();
  el.addEventListener('change', e => { if (e.target.dataset.f === 'portalSel') { keep(); d.portal = e.target.value; m.fee = PORTALS3D.find(p => p.id === d.portal)?.fee ?? m.fee; draw(); } });
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const s = b.dataset;
    if (s.ms) { keep(); d.status = s.ms; draw(); return; }
    if (s.tk) { keep(); const k = s.tk.split(':')[1]; d.checks[k] = !d.checks[k]; draw(); return; }
    if (s.rmm) { keep(); d.photos.splice(Number(s.rmm), 1); draw(); return; }
    if (s.addm !== undefined) { keep(); for (const f of await pickFiles({camera: true, multiple: true})) { try { const up = await uploadPhoto(f); if (!d.photos.some(p => p.assetId === up.assetId)) d.photos.push(up); } catch { toast('Nie udało się wgrać zdjęcia.', {bad: true}); } } draw(); return; }
    if (s.del !== undefined) { closeSheet(); remove('dom_models', m.id, 'Usunięto model'); return; }
    if (s.ok === undefined) return;
    keep();
    const ints = ['downloads', 'sales'].map(k => num(el, k)), fee = num(el, 'fee');
    if ([...ints, fee].some(Number.isNaN) || (val(el, 'price') && parseZl(val(el, 'price')) == null) || (val(el, 'revenue') && parseZl(val(el, 'revenue')) == null)) { toast('Wpisz liczby, np. 12 albo 19,99.', {bad: true}); return; }
    if (val(el, 'link') && !safeUrl(val(el, 'link'))) { toast('Link musi zaczynać się od https://', {bad: true}); return; }
    const ch = {name: val(el, 'name') || 'Model', status: d.status, photos: d.photos, version: val(el, 'version'), filament: val(el, 'filament'), settings: val(el, 'settings'), portal: d.portal,
      link: safeUrl(val(el, 'link')) || '', price: parseZl(val(el, 'price')), fee, license: val(el, 'license'), downloads: ints[0], sales: ints[1], revenue: parseZl(val(el, 'revenue')), checks: d.checks};
    try { if (isNew) await add('dom_models', ch); else { const df = diff(ch, m); /* tylko to, co zmieniono w tej karcie (drugi telefon mógł w tym czasie zmienić inne pola) */ if (Object.keys(df).length) await patch('dom_models', m.id, df); } closeSheet(); success(isNew ? 'Dodano model' : 'Zapisano'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

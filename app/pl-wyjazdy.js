/* „Plany” › ✈️ Wyjazdy: porównanie auto · pociąg · samolot od drzwi do drzwi i karta wyjazdu.

   pl_trips/{id}: name, from (skąd), to (dokąd), start, end (RRRR-MM-DD), who {a: true, b: true}, others (ile innych osób),
     transport ('car'|'train'|'plane'), round (true: tam i z powrotem),
     cmp {car {km, l100 (domyślnie 8,5), fuelPrice (grosze za litr), tolls (grosze, w jedną stronę), parking (grosze, cały pobyt), overnight (grosze, nocleg po drodze), hours},
          train {ticket (grosze za osobę w jedną stronę), toStation (grosze, dojazd na dworzec w jedną stronę, razem), toStationH, hours, transfers},
          plane {ticket (grosze za osobę), baggage (grosze w jedną stronę, razem), toAirport (grosze w jedną stronę), parking (grosze: parking albo transfer, razem), toAirportH, beforeH (czas przed odlotem), hours, transfers}},
     src [{title, url}], srcAt (RRRR-MM-DD: kiedy AI szukało cen), stays [{id, name, from, to, price (grosze), link}], todo [{id, text, due, done}], note
   Pakowanie zostaje w Szafie (przycisk otwiera jej tryb „Wyjazd”), instrukcja dla opiekuna kotów w Domu › Zapasy › Poradnik. */
import {esc, live, one, on, add, patch, remove, toast, success, sheet, closeSheet, empty, pname, zl, parseZl, fmtD, today, addDays, daysBetween, plural, safeUrl, uid, norm} from './wspolne.js';

export const COLS = ['pl_trips', 'dom_docs', 'dom_settings'];
export const MODES = [['car', '🚗', 'Auto'], ['train', '🚆', 'Pociąg'], ['plane', '✈️', 'Samolot']];
export const L100 = 8.5;   // startowe spalanie z założeń (do zmiany w karcie)
export const TYPICAL = ['Instrukcja dla opiekuna kotów', 'Karma dla Bailey i Ivo na czas wyjazdu', 'Sprawdzić ważność dokumentów', 'Ubezpieczenie podróżne', 'Ładowarki i powerbank', 'Wynieść śmieci, wyłączyć sprzęty', 'Podlać kwiaty'];
const NAME = {car: 'Auto', train: 'Pociąg', plane: 'Samolot'};

/* ---------- obliczenia (czyste funkcje, testowane) ---------- */
export const persons = t => (t.who?.a ? 1 : 0) + (t.who?.b ? 1 : 0) + (Number(t.others) || 0) || 1;
const n = v => Number(v) || 0;
/* pełny koszt (grosze) i czas od drzwi do drzwi w jedną stronę (h); null, gdy brakuje podstawowych danych */
export function compare(c = {}, P = 2, round = true) {
  const k = round ? 2 : 1, out = {};
  const a = c.car || {};
  if (n(a.km) > 0 && n(a.fuelPrice) > 0) {
    const fuel = n(a.km) * k * (n(a.l100) || L100) / 100 * n(a.fuelPrice), total = Math.round(fuel + n(a.tolls) * k + n(a.parking) + n(a.overnight));
    out.car = {total, per: Math.round(total / P), hours: n(a.hours) || null, transfers: 0, fuel: Math.round(fuel)};
  }
  const t = c.train || {};
  if (n(t.ticket) > 0) { const total = Math.round(n(t.ticket) * P * k + n(t.toStation) * k); out.train = {total, per: Math.round(total / P), hours: n(t.hours) ? n(t.hours) + n(t.toStationH) : null, transfers: n(t.transfers)}; }
  const p = c.plane || {};
  if (n(p.ticket) > 0) { const total = Math.round(n(p.ticket) * P * k + n(p.baggage) * k + n(p.toAirport) * k + n(p.parking)); out.plane = {total, per: Math.round(total / P), hours: n(p.hours) ? n(p.hours) + n(p.toAirportH) + n(p.beforeH) : null, transfers: n(p.transfers)}; }
  return out;
}
const hTxt = h => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}`; };
/* krótka podpowiedź, co wybrać i dlaczego */
export function advise(r) {
  const ks = Object.keys(r); if (!ks.length) return null;
  const cheap = ks.reduce((a, b) => r[b].total < r[a].total ? b : a), timed = ks.filter(k => r[k].hours), fast = timed.length ? timed.reduce((a, b) => r[b].hours < r[a].hours ? b : a) : null;
  if (ks.length === 1) return `${NAME[cheap]}: ${zl(r[cheap].per, {short: true})} na osobę. Dodaj inne środki transportu, żeby porównać.`;
  if (!fast || fast === cheap) return `${NAME[cheap]} wychodzi najtaniej (${zl(r[cheap].per, {short: true})} na osobę)${fast ? ' i najszybciej' : ''}${r[cheap].transfers > 1 ? `, choć z ${r[cheap].transfers} przesiadkami` : ''}. To dobry wybór.`;
  const dh = r[cheap].hours ? r[cheap].hours - r[fast].hours : null, dz = r[fast].per - r[cheap].per;
  return `${NAME[cheap]} wychodzi najtaniej (${zl(r[cheap].per, {short: true})} na osobę), ${NAME[fast].toLowerCase()} najszybciej (${hTxt(r[fast].hours)} od drzwi do drzwi).` + (dh ? ` Szybciej o ${hTxt(dh)} za ${zl(dz, {short: true})} więcej na osobę.` : '') + (r[fast].transfers > 1 ? ` ${NAME[fast]} ma ${r[fast].transfers} przesiadki.` : '') + ' Wybierz tańsze, jeśli czas nie gra roli.';
}
/* dokumenty, które tracą ważność przed końcem wyjazdu (z Domu › Zapasy › Terminy) */
export const docsBefore = (t, docs) => !t.end ? [] : docs.filter(d => d.until && d.until <= addDays(t.end, 0) && ['dowod', 'paszport', 'prawojazdy'].includes(d.type));

/* ---------- dane, Na dziś ---------- */
const trips = () => live('pl_trips').sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
export function tasks(d = today()) {
  const out = [];
  for (const t of trips()) {
    if (!t.start || t.end < d || t.snoozeUntil > d) continue;
    const left = daysBetween(d, t.start);
    for (const x of (t.todo || []).filter(x => !x.done)) if ((x.due && x.due <= addDays(d, 2)) || (!x.due && left <= 7 && left >= 0)) out.push({id: 'tr-' + t.id + x.id, icon: '✈️', text: `${t.name || 'Wyjazd'}${left >= 0 ? ` (${left === 0 ? 'dziś' : 'za ' + left + ' ' + plural(left, 'dzień', 'dni', 'dni')})` : ''}: ${x.text}`, act: 'Zrobione', run: () => setTodo(t, x.id, true), snooze: () => patch('pl_trips', t.id, {snoozeUntil: addDays(d, 1)}).then(() => toast('Przypomnę jutro.'))});
    for (const doc of docsBefore(t, live('dom_docs'))) if (left >= 0 && left <= 60) out.push({id: 'trd-' + t.id + doc.id, icon: '🪪', text: `${t.name || 'Wyjazd'}: dokument ważny tylko do ${fmtD(doc.until)}.`, act: 'Otwórz', run: () => tripSheet(t), snooze: () => patch('pl_trips', t.id, {snoozeUntil: addDays(d, 7)})});
  }
  return out;
}
export function search(q) {
  const k = norm(q); if (!k) return [];
  return trips().filter(t => norm([t.name, t.from, t.to, t.note, ...(t.stays || []).map(s => s.name), ...(t.todo || []).map(x => x.text)].join(' ')).includes(k))
    .map(t => ({icon: '✈️', title: t.name || t.to || 'Wyjazd', sub: ['Wyjazd', t.start ? fmtD(t.start) : '', t.to].filter(Boolean).join(' · '), open: () => tripSheet(t)}));
}
async function setTodo(t, id, done) { const cur = one('pl_trips', t.id) || t; await patch('pl_trips', t.id, {todo: (cur.todo || []).map(x => x.id === id ? {...x, done} : x)}); }

/* ---------- widok ---------- */
let host = null, offs = [];
export function render(el) { host = el; for (const f of offs) f(); offs = COLS.map(c => on(c, draw)); draw(); }
export function leave() { for (const f of offs) f(); offs = []; host = null; }
export function fab() { tripSheet(); }
export function click(e) { const t = e.target.closest('[data-trip]'); if (!t || !host?.contains(t)) return false; tripSheet(one('pl_trips', t.dataset.trip)); return true; }
function draw() {
  if (!host?.isConnected) return;
  const d = today(), all = trips(), next = all.filter(t => !t.end || t.end >= d), past = all.filter(t => t.end && t.end < d).reverse();
  const card = t => { const r = compare(t.cmp, persons(t), t.round !== false), m = MODES.find(x => x[0] === t.transport), open = (t.todo || []).filter(x => !x.done).length, left = t.start ? daysBetween(d, t.start) : null;
    return `<button type="button" class="dom-card" data-trip="${esc(t.id)}" style="text-align:left"><div class="dom-r1"><b>${m ? m[1] : '🧳'} ${esc(t.name || t.to || 'Wyjazd')}</b><span class="dom-badge">${left == null ? 'bez daty' : left > 0 ? 'za ' + left + ' ' + plural(left, 'dzień', 'dni', 'dni') : t.end >= d ? 'trwa' : fmtD(t.start)}</span></div>
      <span class="dom-mini">${esc([t.start ? fmtD(t.start) + (t.end && t.end !== t.start ? ' – ' + fmtD(t.end) : '') : '', `${persons(t)} ${plural(persons(t), 'osoba', 'osoby', 'osób')}`, m && r[m[0]] ? `${m[2]}: ${zl(r[m[0]].total, {short: true})}` : '', open ? `${open} ${plural(open, 'sprawa', 'sprawy', 'spraw')} do załatwienia` : ''].filter(Boolean).join(' · '))}</span></button>`; };
  host.innerHTML = next.length || past.length ? `${next.map(card).join('')}${past.length ? `<div class="dom-h2">Minione</div>${past.slice(0, 10).map(card).join('')}` : ''}`
    : `<div class="dom-card">${empty('Brak wyjazdów', 'Dodaj przyciskiem ＋ wyjazd: porównam auto, pociąg i samolot od drzwi do drzwi, a sprawy przed wyjazdem trafią do „Na dziś” w Domu.', 'envelope')}</div>`;
}

/* ---------- karta wyjazdu ---------- */
const fld = (label, inner) => `<label class="dom-fld"><span>${label}</span>${inner}</label>`;
const zIn = gr => gr != null && gr !== '' ? (gr / 100).toFixed(2).replace('.', ',') : '';
const dIn = v => v != null && v !== '' ? String(v).replace('.', ',') : '';
/* pole porównania: m = tryb, k = klucz, typ 'zl' (grosze) albo 'n' (liczba) */
const cf = (t, m, k, label, typ = 'zl', ph = '') => fld(label, `<input data-c="${m}.${k}" data-t="${typ}" inputmode="decimal" value="${esc(typ === 'zl' ? zIn(t.cmp?.[m]?.[k]) : dIn(t.cmp?.[m]?.[k] ?? (m === 'car' && k === 'l100' ? L100 : '')))}" placeholder="${esc(ph)}">`);
export function tripSheet(t0) {
  const isNew = !t0?.id; let t = JSON.parse(JSON.stringify(t0 || {who: {a: true, b: true}, others: 0, round: true, cmp: {car: {l100: L100}}, todo: [], stays: []}));
  const el = sheet({title: isNew ? 'Nowy wyjazd' : (t.name || 'Wyjazd'), body: '<div data-tb style="display:flex;flex-direction:column;gap:12px"></div>',
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const body = el.querySelector('[data-tb]');
  const read = () => {
    for (const i of body.querySelectorAll('[data-f]')) t[i.dataset.f] = i.value.trim();
    for (const i of body.querySelectorAll('[data-c]')) { const [m, k] = i.dataset.c.split('.'), raw = i.value.trim(); t.cmp = t.cmp || {}; t.cmp[m] = t.cmp[m] || {};
      t.cmp[m][k] = raw === '' ? null : i.dataset.t === 'zl' ? (k === 'fuelPrice' ? Math.round(Number(raw.replace(',', '.')) * 100) || null : parseZl(raw)) : Number(raw.replace(',', '.')); }
    for (const i of body.querySelectorAll('[data-st]')) { const [sid, k] = i.dataset.st.split('.'), s = t.stays.find(x => x.id === sid); if (s) s[k] = k === 'price' ? parseZl(i.value) : i.value.trim(); }
    t.others = Math.max(0, Math.round(Number(t.others) || 0));
  };
  const result = () => {
    const r = compare(t.cmp, persons(t), t.round !== false), a = advise(r);
    return `<div class="dom-card ok" data-res>${Object.keys(r).length ? MODES.filter(([k]) => r[k]).map(([k, ic, nm]) => `<div class="dom-r1"><span>${ic} ${nm}${r[k].hours ? ' · ' + hTxt(r[k].hours) : ''}${r[k].transfers ? ` · ${r[k].transfers} ${plural(r[k].transfers, 'przesiadka', 'przesiadki', 'przesiadek')}` : ''}</span><b>${zl(r[k].total, {short: true})} <span class="dom-mini">(${zl(r[k].per, {short: true})}/os.)</span></b></div>`).join('') + `<span class="dom-mini">${esc(a)}</span>`
      : '<span class="dom-mini">Wpisz dane dla auta (km i cena paliwa), pociągu albo samolotu (cena biletu), a porównam pełny koszt i czas.</span>'}
      <span class="dom-mini">Razem ${t.round !== false ? 'tam i z powrotem' : 'w jedną stronę'}, dla ${persons(t)} ${plural(persons(t), 'osoby', 'osób', 'osób')}. Czas w jedną stronę, od drzwi do drzwi.</span>
      ${t.src?.length ? `<span class="dom-mini">Ceny z AI (${esc(fmtD(t.srcAt))}), sprawdź: ${t.src.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || 'źródło')}</a>`).join(', ')}</span>` : ''}</div>`;
  };
  const draw = () => {
    const docs = docsBefore(t, live('dom_docs')), ppl = persons(t);
    body.innerHTML = `
      ${fld('Nazwa', `<input data-f="name" value="${esc(t.name || '')}" autocomplete="off" placeholder="np. Narty w Czechach">`)}
      <div class="dom-g2">${fld('Skąd', `<input data-f="from" value="${esc(t.from || '')}" placeholder="np. Szczecin">`)}${fld('Dokąd', `<input data-f="to" value="${esc(t.to || '')}" placeholder="miasto">`)}</div>
      <div class="dom-g2">${fld('Od', `<input type="date" data-f="start" value="${esc(t.start || '')}">`)}${fld('Do', `<input type="date" data-f="end" value="${esc(t.end || '')}">`)}</div>
      <div class="dom-fld"><span>Kto jedzie (${ppl} ${plural(ppl, 'osoba', 'osoby', 'osób')})</span><div class="dom-r1" style="flex-wrap:wrap;gap:8px">${['a', 'b'].map(p => `<button type="button" class="dom-chip" data-who="${p}" aria-pressed="${!!t.who?.[p]}">${esc(pname(p))}</button>`).join('')}<label class="dom-fld" style="flex:1;min-width:120px"><span>Inne osoby</span><input data-f="others" inputmode="numeric" value="${esc(t.others || 0)}"></label></div></div>
      ${docs.length ? `<div class="dom-card warn"><b>🪪 Sprawdź dokumenty</b>${docs.map(x => `<span class="dom-mini">${esc(x.name || {dowod: 'Dowód osobisty', paszport: 'Paszport', prawojazdy: 'Prawo jazdy'}[x.type])}${x.who ? ' (' + esc(pname(x.who)) + ')' : ''}: ważny do ${esc(fmtD(x.until))}, przed końcem wyjazdu.</span>`).join('')}</div>` : ''}
      <div class="dom-h2">Auto, pociąg czy samolot</div>
      <label class="dom-tglrow"><span>Tam i z powrotem</span><button type="button" class="dom-tgl" role="switch" data-round aria-checked="${t.round !== false}" aria-label="Tam i z powrotem"></button></label>
      <button type="button" class="dom-btn sm" data-ai hidden>🔎 Poszukaj cen w sieci (AI)</button>
      <details class="dom-card" ${t.transport === 'car' || isNew ? 'open' : ''}><summary><b>🚗 Auto</b></summary><div class="dom-g2">${cf(t, 'car', 'km', 'Odległość (km, w jedną stronę)', 'n')}${cf(t, 'car', 'hours', 'Czas jazdy (h)', 'n', 'np. 6,5')}</div><div class="dom-g2">${cf(t, 'car', 'l100', 'Spalanie (l/100 km)', 'n')}${cf(t, 'car', 'fuelPrice', 'Paliwo (zł za litr)', 'zl', 'np. 6,20')}</div><div class="dom-g2">${cf(t, 'car', 'tolls', 'Autostrady i winiety (w jedną stronę)')}${cf(t, 'car', 'parking', 'Parking (cały pobyt)')}</div>${cf(t, 'car', 'overnight', 'Nocleg po drodze (razem)')}</details>
      <details class="dom-card" ${t.transport === 'train' ? 'open' : ''}><summary><b>🚆 Pociąg</b></summary><div class="dom-g2">${cf(t, 'train', 'ticket', 'Bilet za osobę (w jedną stronę)')}${cf(t, 'train', 'hours', 'Czas jazdy (h)', 'n')}</div><div class="dom-g2">${cf(t, 'train', 'toStation', 'Dojazd na dworzec (razem)')}${cf(t, 'train', 'toStationH', 'Dojazd na dworzec (h)', 'n', 'np. 0,5')}</div>${cf(t, 'train', 'transfers', 'Przesiadki', 'n', '0')}</details>
      <details class="dom-card" ${t.transport === 'plane' ? 'open' : ''}><summary><b>✈️ Samolot</b></summary><div class="dom-g2">${cf(t, 'plane', 'ticket', 'Bilet za osobę (w jedną stronę)')}${cf(t, 'plane', 'baggage', 'Bagaż (razem, w jedną stronę)')}</div><div class="dom-g2">${cf(t, 'plane', 'toAirport', 'Dojazd na lotnisko (w jedną stronę)')}${cf(t, 'plane', 'parking', 'Parking lub transfer (razem)')}</div><div class="dom-g2">${cf(t, 'plane', 'hours', 'Czas lotu (h)', 'n')}${cf(t, 'plane', 'toAirportH', 'Dojazd na lotnisko (h)', 'n')}</div><div class="dom-g2">${cf(t, 'plane', 'beforeH', 'Na lotnisku przed odlotem (h)', 'n', 'np. 2')}${cf(t, 'plane', 'transfers', 'Przesiadki', 'n', '0')}</div></details>
      ${result()}
      <div class="dom-fld"><span>Wybrany transport</span><div class="dom-seg" role="group">${MODES.map(([k, ic, nm]) => `<button type="button" data-tr="${k}" aria-pressed="${t.transport === k}">${ic} ${nm}</button>`).join('')}</div></div>
      <div class="dom-h2">Noclegi</div>
      ${(t.stays || []).map(s => `<div class="dom-card"><div class="dom-g2">${fld('Gdzie', `<input data-st="${s.id}.name" value="${esc(s.name || '')}">`)}${fld('Cena (razem)', `<input data-st="${s.id}.price" inputmode="decimal" value="${esc(zIn(s.price))}">`)}</div><div class="dom-g2">${fld('Od', `<input type="date" data-st="${s.id}.from" value="${esc(s.from || t.start || '')}">`)}${fld('Do', `<input type="date" data-st="${s.id}.to" value="${esc(s.to || t.end || '')}">`)}</div>${fld('Link (https)', `<input data-st="${s.id}.link" inputmode="url" value="${esc(s.link || '')}" placeholder="https://">`)}${safeUrl(s.link) ? `<a class="dom-mini" href="${esc(safeUrl(s.link))}" target="_blank" rel="noopener">Otwórz rezerwację ›</a>` : ''}<button type="button" class="dom-btn sm bad" data-rmst="${s.id}">Usuń nocleg</button></div>`).join('')}
      <button type="button" class="dom-btn sm" data-addst>＋ Nocleg</button>
      <div class="dom-h2">Sprawy przed wyjazdem</div>
      <div class="dom-card">${(t.todo || []).map(x => `<div class="dom-tglrow"><span style="flex:1;${x.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(x.text)}${x.due ? ` <span class="dom-mini">do ${esc(fmtD(x.due))}</span>` : ''}</span><button type="button" class="dom-tgl" role="switch" data-td="${x.id}" aria-checked="${!!x.done}" aria-label="Zrobione: ${esc(x.text)}"></button><button type="button" class="dom-btn sm" data-rmtd="${x.id}" aria-label="Usuń">×</button></div>`).join('') || '<span class="dom-mini">Brak spraw. Niezałatwione trafiają do „Na dziś” w Domu na tydzień przed wyjazdem.</span>'}
        <div class="dom-g2"><input data-newtd placeholder="np. zamówić karmę" autocomplete="off"><input type="date" data-newdue></div><div class="dom-g2"><button type="button" class="dom-btn sm" data-addtd>＋ Dodaj</button><button type="button" class="dom-btn sm" data-typ>Typowe sprawy</button></div></div>
      <div class="dom-g2"><button type="button" class="dom-btn" data-pack>🧳 Pakowanie w Szafie</button><button type="button" class="dom-btn" data-sit>🐾 Opiekun kotów</button></div>
      ${fld('Notatka', `<textarea data-f="note" rows="2">${esc(t.note || '')}</textarea>`)}
      ${!isNew ? '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń wyjazd</button>' : ''}`;
    import('./dom-ai.js').then(async A => { if ((await A.limits()).webSearch && el.isConnected) { const b = body.querySelector('[data-ai]'); if (b) b.hidden = false; } }).catch(() => {});
  };
  draw();
  body.addEventListener('input', e => { if (e.target.dataset.c || e.target.dataset.f === 'others') { read(); body.querySelector('[data-res]').outerHTML = result(); } });
  const redraw = () => { read(); const y = el.scrollTop; draw(); el.scrollTop = y; };
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.who) { t.who = {...(t.who || {}), [d.who]: !t.who?.[d.who]}; return redraw(); }
    if (d.round !== undefined) { t.round = t.round === false; return redraw(); }
    if (d.tr) { t.transport = t.transport === d.tr ? null : d.tr; return redraw(); }
    if (d.addst !== undefined) { read(); t.stays = [...(t.stays || []), {id: uid(), name: '', from: t.start || '', to: t.end || ''}]; return redraw(); }
    if (d.rmst) { read(); t.stays = t.stays.filter(s => s.id !== d.rmst); return redraw(); }
    if (d.td) { t.todo = t.todo.map(x => x.id === d.td ? {...x, done: !x.done} : x); return redraw(); }
    if (d.rmtd) { t.todo = t.todo.filter(x => x.id !== d.rmtd); return redraw(); }
    if (d.addtd !== undefined) { const v = body.querySelector('[data-newtd]').value.trim(); if (!v) return; t.todo = [...(t.todo || []), {id: uid(), text: v.slice(0, 120), due: body.querySelector('[data-newdue]').value || null, done: false}]; return redraw(); }
    if (d.typ !== undefined) { const have = new Set((t.todo || []).map(x => x.text)); t.todo = [...(t.todo || []), ...TYPICAL.filter(x => !have.has(x)).map(x => ({id: uid(), text: x, due: null, done: false}))]; return redraw(); }
    if (d.ai !== undefined) { read(); if (!t.to) { toast('Wpisz, dokąd jedziecie.', {bad: true}); return; }
      const A = await import('./dom-ai.js'); return A.travel({from: t.from || 'Szczecin', to: t.to, date: t.start, persons: persons(t)}, b, (pick, src) => {
        read(); for (const x of pick) { t.cmp[x.m] = t.cmp[x.m] || {}; t.cmp[x.m][x.k] = ['km', 'hours', 'transfers'].includes(x.k) ? x.v : Math.round(x.v * 100); }
        if (pick.length) { t.src = src; t.srcAt = today(); } draw(); toast('Wpisane. Sprawdź liczby w źródłach.'); }); }
    if (d.pack !== undefined) { read(); const days = t.start && t.end ? daysBetween(t.start, t.end) + 1 : null; closeSheet(); window.domGo?.('szafa'); setTimeout(() => window.domOpenPacking?.({days}), 350); return; }
    if (d.sit !== undefined) { read(); closeSheet(); return openSitter(t); }
    if (d.del !== undefined) { closeSheet(); remove('pl_trips', t.id, 'Usunięto wyjazd'); return; }
    if (d.ok !== undefined) {
      read();
      const bad = [...body.querySelectorAll('[data-c],[data-st$=".price"]')].find(i => { const v = i.value.trim(); if (!v) return false; return !Number.isFinite(Number(v.replace(',', '.').replace(/\s/g, ''))) || Number(v.replace(',', '.')) < 0; });
      if (bad) { toast('Wpisz liczby, np. 450 albo 6,5.', {bad: true}); bad.focus(); return; }
      if (t.start && t.end && t.end < t.start) { toast('Koniec wyjazdu jest przed początkiem.', {bad: true}); return; }
      t.stays = (t.stays || []).map(s => ({...s, link: safeUrl(s.link) || ''}));
      const data = {name: t.name || t.to || 'Wyjazd', from: t.from || '', to: t.to || '', start: t.start || null, end: t.end || t.start || null, who: t.who || {}, others: t.others || 0, transport: t.transport || null,
        round: t.round !== false, cmp: t.cmp || {}, src: t.src || [], srcAt: t.srcAt || null, stays: t.stays, todo: t.todo || [], note: t.note || ''};
      try { if (isNew) await add('pl_trips', data); else { const cur = one('pl_trips', t.id) || {}; const df = Object.fromEntries(Object.entries(data).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(cur[k] ?? (Array.isArray(v) ? [] : null)))); if (Object.keys(df).length) await patch('pl_trips', t.id, df); }
        closeSheet(); success(isNew ? 'Dodano wyjazd' : 'Zapisano'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
    }
  });
}
/* instrukcja dla opiekuna kotów (Dom › Zapasy › Poradnik) z datami wyjazdu */
function openSitter(t) {
  window.domGo?.('dom');
  let n = 0; const go = async () => { if (!window.domOpen) { if (n++ < 40) return setTimeout(go, 100); return; } window.domOpen('zapasy'); (await import('./dom-zapasy.js')).showView('poradnik'); (await import('./dom-poradnik.js')).sitterSheet({from: t.start, to: t.end}); };
  setTimeout(go, 150);
}

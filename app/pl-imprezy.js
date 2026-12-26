/* „Plany” › 🎉 Imprezy: goście, menu i zakupy na liczbę osób, zadania i plan godzinowy, koszty z rozliczeniem, szablony, notatka po imprezie.

   pl_parties/{id}: name, kind (TEMPLATES), date (RRRR-MM-DD), time ('19:00'), place, hosts (ile nas, domyślnie 2), budget (grosze), maybe (true: liczę „może”),
     guests [{id, name, rsvp ('invited'|'yes'|'maybe'|'no'), diet, allergy}],
     menu [{id, name, kind ('jedzenie'|'napoje'), perPerson (ilość na osobę), unit ('kg'|'g'|'l'|'szt.'|'opak.'), who ('a'|'b'|id gościa: kto kupuje lub przynosi), done (kupione)}],
     tasks [{id, text, due, who, done}], timeline [{id, time, text}],
     costs [{id, text, amount (grosze), paidBy ('a'|'b'|id gościa)}], split (true: składamy się), splitWho [kto się składa: 'a','b', id gości],
     after {good, tooMuch} (notatka po imprezie), invite (dopisek do zaproszenia)
   Imiona gości nie trafiają do AI: pomysły na menu dostają tylko liczbę osób, okazję, diety i alergie. */
import {esc, live, one, on, add, patch, remove, toast, success, sheet, closeSheet, empty, pname, zl, parseZl, fmtD, fmtLong, parseYmd, today, addDays, daysBetween, plural, uid, norm} from './wspolne.js';

export const COLS = ['pl_parties', 'dom_settings'];
/* szablony: propozycje do zmiany (ilości na osobę to punkt wyjścia, nie przepis) */
export const TEMPLATES = {
  domowka: {icon: '🏠', name: 'Domówka', menu: [['Przekąski (chipsy, paluszki)', 'jedzenie', 0.1, 'kg'], ['Pizza', 'jedzenie', 0.4, 'szt.'], ['Napoje gazowane i soki', 'napoje', 0.75, 'l'], ['Woda', 'napoje', 0.5, 'l']], tasks: ['Zaprosić gości', 'Zakupy', 'Posprzątać i zrobić miejsce'], timeline: [['18:30', 'Przekąski na stół'], ['19:00', 'Goście przychodzą'], ['20:30', 'Pizza']]},
  urodziny: {icon: '🎂', name: 'Urodziny', menu: [['Tort', 'jedzenie', 1, 'szt. (kawałek)'], ['Przekąski', 'jedzenie', 0.1, 'kg'], ['Danie główne', 'jedzenie', 0.3, 'kg'], ['Napoje', 'napoje', 0.75, 'l']], tasks: ['Zaprosić gości', 'Zamówić tort', 'Prezent', 'Świeczki i dekoracje'], timeline: [['17:00', 'Goście przychodzą'], ['18:00', 'Obiad'], ['19:00', 'Tort i sto lat']]},
  sylwester: {icon: '🎆', name: 'Sylwester', menu: [['Przekąski i koreczki', 'jedzenie', 0.15, 'kg'], ['Ciepłe danie', 'jedzenie', 0.3, 'kg'], ['Napoje', 'napoje', 1, 'l'], ['Coś do toastu o północy', 'napoje', 0.2, 'l']], tasks: ['Zaprosić gości', 'Zakupy', 'Muzyka', 'Kieliszki i talerze'], timeline: [['20:00', 'Goście przychodzą'], ['22:00', 'Ciepłe danie'], ['23:55', 'Toast'], ['00:00', 'Północ']]},
  grill: {icon: '🔥', name: 'Grill', menu: [['Kiełbaski', 'jedzenie', 2, 'szt.'], ['Karkówka lub skrzydełka', 'jedzenie', 0.15, 'kg'], ['Warzywa i halloumi (wege)', 'jedzenie', 0.1, 'kg'], ['Pieczywo', 'jedzenie', 0.1, 'kg'], ['Sałatka', 'jedzenie', 0.15, 'kg'], ['Napoje', 'napoje', 1, 'l']], tasks: ['Zaprosić gości', 'Węgiel i rozpałka', 'Zakupy', 'Zamarynować mięso dzień wcześniej'], timeline: [['15:00', 'Rozpalić grill'], ['16:00', 'Goście przychodzą'], ['16:30', 'Pierwsza tura z grilla']]},
  kolacja: {icon: '🍝', name: 'Kolacja', menu: [['Przystawka', 'jedzenie', 0.1, 'kg'], ['Danie główne', 'jedzenie', 0.35, 'kg'], ['Deser', 'jedzenie', 1, 'szt.'], ['Napoje', 'napoje', 0.5, 'l']], tasks: ['Zaprosić gości', 'Zakupy', 'Nakryć do stołu'], timeline: [['18:30', 'Przystawka gotowa'], ['19:00', 'Goście przychodzą'], ['19:30', 'Danie główne'], ['20:30', 'Deser']]}
};
export const RSVP = [['invited', '✉️', 'Zaproszony'], ['yes', '✅', 'Będzie'], ['maybe', '🤔', 'Może'], ['no', '❌', 'Nie będzie']];

/* ---------- obliczenia (czyste funkcje, testowane) ---------- */
export const headcount = p => (Number(p.hosts ?? 2) || 0) + (p.guests || []).filter(g => g.rsvp === 'yes' || (p.maybe && g.rsvp === 'maybe')).length;
/* ilość do kupienia: na osobę × liczba osób; sztuki w górę do pełnych, kg i l do 0,1 */
export function qty(m, count) { const v = (Number(m.perPerson) || 0) * count; if (!v) return null; return /szt|opak/.test(m.unit || '') ? Math.ceil(v - 1e-9) : Math.ceil(v * 10 - 1e-9) / 10; }
export const spent = p => (p.costs || []).reduce((a, c) => a + (Number(c.amount) || 0), 0);
/* rozliczenie: kto komu ile oddaje, żeby wszyscy składający się zapłacili po równo (grosze) */
export function settle(p) {
  const who = (p.splitWho?.length ? p.splitWho : ['a', 'b']), total = spent(p); if (!who.length || !total) return {share: 0, moves: []};
  const share = total / who.length, bal = who.map(w => ({w, v: (p.costs || []).filter(c => c.paidBy === w).reduce((a, c) => a + (Number(c.amount) || 0), 0) - share}));
  for (const c of p.costs || []) if (c.paidBy && !who.includes(c.paidBy)) bal.push({w: c.paidBy, v: Number(c.amount) || 0});   // zapłacił ktoś spoza składki: oddajemy mu całość
  const moves = [], deb = bal.filter(b => b.v < -0.5).sort((a, b) => a.v - b.v), cre = bal.filter(b => b.v > 0.5).sort((a, b) => b.v - a.v);
  let i = 0, j = 0; while (i < deb.length && j < cre.length) { const x = Math.min(-deb[i].v, cre[j].v); moves.push({from: deb[i].w, to: cre[j].w, amount: Math.round(x)}); deb[i].v += x; cre[j].v -= x; if (deb[i].v > -0.5) i++; if (cre[j].v < 0.5) j++; }
  return {share: Math.round(share), moves};
}
const who2 = (p, w) => !w ? '' : w === 'a' || w === 'b' ? pname(w) : (p.guests || []).find(g => g.id === w)?.name || '?';
/* teksty do udostępnienia: zaproszenie i lista „kto co przynosi” */
export function inviteText(p) {
  const d = p.date ? fmtLong(parseYmd(p.date)) : '';
  return [`Zapraszamy: ${p.name || 'impreza'}!`, d ? `Kiedy: ${d}${p.time ? ', ' + p.time : ''}` : '', p.place ? `Gdzie: ${p.place}` : '', p.invite || '', 'Daj znać, czy będziesz i czy masz dietę albo alergię.'].filter(Boolean).join('\n');
}
export function bringText(p) {
  const n = headcount(p), by = {};
  for (const m of p.menu || []) { const k = m.who || '—'; (by[k] = by[k] || []).push(`${m.name}${qty(m, n) ? ` (${String(qty(m, n)).replace('.', ',')} ${m.unit})` : ''}`); }
  return [`${p.name || 'Impreza'}: kto co przynosi (${n} ${plural(n, 'osoba', 'osoby', 'osób')})`, ...Object.entries(by).map(([k, l]) => `${k === '—' ? 'Jeszcze nikt' : who2(p, k)}: ${l.join(', ')}`)].join('\n');
}

/* ---------- Na dziś ---------- */
const parties = () => live('pl_parties').sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
export function tasks(d = today()) {
  const out = [];
  for (const p of parties()) {
    if (!p.date || p.snoozeUntil > d) continue;
    const left = daysBetween(d, p.date), nm = p.name || 'Impreza';
    if (left >= 0) {
      for (const x of (p.tasks || []).filter(x => !x.done && x.due && x.due <= addDays(d, 2))) out.push({id: 'pt-' + p.id + x.id, icon: '🎉', text: `${nm}: ${x.text}${x.who ? ' (' + who2(p, x.who) + ')' : ''}, do ${fmtD(x.due)}.`, act: 'Zrobione', run: () => setIn(p, 'tasks', x.id, {done: true}), snooze: () => patch('pl_parties', p.id, {snoozeUntil: addDays(d, 1)}).then(() => toast('Przypomnę jutro.'))});
      const wait = (p.guests || []).filter(g => g.rsvp === 'invited' || g.rsvp === 'maybe').length;
      if (left <= 3 && wait) out.push({id: 'pg-' + p.id, icon: '✉️', text: `${nm} ${left === 0 ? 'dziś' : 'za ' + left + ' ' + plural(left, 'dzień', 'dni', 'dni')}: ${wait} ${plural(wait, 'osoba nie potwierdziła', 'osoby nie potwierdziły', 'osób nie potwierdziło')}.`, act: 'Otwórz', run: () => partySheet(p), snooze: () => patch('pl_parties', p.id, {snoozeUntil: addDays(d, 1)})});
      const todo = (p.menu || []).filter(m => !m.done).length;
      if (left <= 1 && todo) out.push({id: 'pm-' + p.id, icon: '🛒', text: `${nm}: ${todo} ${plural(todo, 'rzecz', 'rzeczy', 'rzeczy')} z listy zakupów do kupienia.`, act: 'Otwórz', run: () => partySheet(p), snooze: () => patch('pl_parties', p.id, {snoozeUntil: addDays(d, 1)})});
    } else if (left >= -7 && !p.after?.good && !p.after?.tooMuch) out.push({id: 'pa-' + p.id, icon: '📝', text: `${nm}: krótka notatka po imprezie (co się udało, czego było za dużo).`, act: 'Napisz', run: () => partySheet(p), snooze: () => patch('pl_parties', p.id, {after: {good: '', tooMuch: '', skipped: true}})});
  }
  return out;
}
export function search(q) {
  const k = norm(q); if (!k) return [];
  return parties().filter(p => norm([p.name, p.place, TEMPLATES[p.kind]?.name, ...(p.guests || []).map(g => g.name), ...(p.menu || []).map(m => m.name), ...(p.tasks || []).map(x => x.text)].join(' ')).includes(k))
    .map(p => ({icon: TEMPLATES[p.kind]?.icon || '🎉', title: p.name || 'Impreza', sub: ['Impreza', p.date ? fmtD(p.date) : '', p.place].filter(Boolean).join(' · '), open: () => partySheet(p)}));
}
async function setIn(p, key, id, ch) { const cur = one('pl_parties', p.id) || p; await patch('pl_parties', p.id, {[key]: (cur[key] || []).map(x => x.id === id ? {...x, ...ch} : x)}); }

/* ---------- widok ---------- */
let host = null, offs = [];
export function render(el) { host = el; for (const f of offs) f(); offs = COLS.map(c => on(c, draw)); draw(); }
export function leave() { for (const f of offs) f(); offs = []; host = null; }
export function fab() { templatePick(); }
export function click(e) { const t = e.target.closest('[data-party],[data-tpl]'); if (!t || !host?.contains(t)) return false; if (t.dataset.tpl) newFromTemplate(t.dataset.tpl); else partySheet(one('pl_parties', t.dataset.party)); return true; }
function draw() {
  if (!host?.isConnected) return;
  const d = today(), all = parties(), next = all.filter(p => !p.date || p.date >= d), past = all.filter(p => p.date && p.date < d).reverse();
  const card = p => { const n = headcount(p), s = spent(p), left = p.date ? daysBetween(d, p.date) : null, t = TEMPLATES[p.kind];
    return `<button type="button" class="dom-card" data-party="${esc(p.id)}" style="text-align:left"><div class="dom-r1"><b>${t ? t.icon : '🎉'} ${esc(p.name || 'Impreza')}</b><span class="dom-badge">${left == null ? 'bez daty' : left > 0 ? 'za ' + left + ' ' + plural(left, 'dzień', 'dni', 'dni') : left === 0 ? 'dziś' : fmtD(p.date)}</span></div>
      <span class="dom-mini">${esc([p.date ? fmtD(p.date) + (p.time ? ', ' + p.time : '') : '', `${n} ${plural(n, 'osoba', 'osoby', 'osób')}`, p.budget ? `budżet ${zl(p.budget, {short: true})}` : '', s ? `wydane ${zl(s, {short: true})}` : ''].filter(Boolean).join(' · '))}</span>${p.after?.good || p.after?.tooMuch ? `<span class="dom-mini">📝 ${esc([p.after.good, p.after.tooMuch && 'za dużo: ' + p.after.tooMuch].filter(Boolean).join(' · '))}</span>` : ''}</button>`; };
  host.innerHTML = `${next.map(card).join('')}${!all.length ? `<div class="dom-card">${empty('Brak imprez', 'Wybierz szablon albo dodaj przyciskiem ＋. Menu i zakupy przeliczę na liczbę gości.', 'celebrate')}</div>` : ''}
    <div class="dom-h2">Szablony</div><div class="dom-chips" style="flex-wrap:wrap">${Object.entries(TEMPLATES).map(([k, t]) => `<button type="button" class="dom-chip" data-tpl="${k}">${t.icon} ${t.name}</button>`).join('')}</div>
    ${past.length ? `<div class="dom-h2">Minione</div>${past.slice(0, 10).map(card).join('')}` : ''}`;
}
function templatePick() {
  const el = sheet({title: '🎉 Nowa impreza', body: `<p class="dom-mini">Wybierz szablon: dostaniesz propozycję menu, zadań i planu godzinowego do zmiany.</p><div style="display:flex;flex-direction:column;gap:8px">${Object.entries(TEMPLATES).map(([k, t]) => `<button type="button" class="dom-btn" data-t="${k}">${t.icon} ${t.name}</button>`).join('')}<button type="button" class="dom-btn" data-t="">Pusta</button></div>`});
  el.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) newFromTemplate(b.dataset.t); });
}
export function newFromTemplate(k) {
  const t = TEMPLATES[k];
  partySheet({kind: k || null, name: t ? t.name : '', hosts: 2, guests: [], costs: [], split: false,
    menu: (t?.menu || []).map(([name, kind, perPerson, unit]) => ({id: uid(), name, kind, perPerson, unit, who: '', done: false})),
    tasks: (t?.tasks || []).map(text => ({id: uid(), text, due: null, who: '', done: false})),
    timeline: (t?.timeline || []).map(([time, text]) => ({id: uid(), time, text}))});
}

/* ---------- karta imprezy ---------- */
const fld = (label, inner) => `<label class="dom-fld"><span>${label}</span>${inner}</label>`;
const zIn = gr => gr != null && gr !== '' ? (gr / 100).toFixed(2).replace('.', ',') : '';
export function partySheet(p0) {
  const isNew = !p0?.id; const p = JSON.parse(JSON.stringify(p0 || {hosts: 2, guests: [], menu: [], tasks: [], timeline: [], costs: []}));
  for (const k of ['guests', 'menu', 'tasks', 'timeline', 'costs']) p[k] = p[k] || [];
  let tab = 'goscie';
  const el = sheet({title: isNew ? 'Nowa impreza' : (p.name || 'Impreza'), body: '<div data-pb style="display:flex;flex-direction:column;gap:12px"></div>',
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const body = el.querySelector('[data-pb]');
  const read = () => {
    for (const i of body.querySelectorAll('[data-f]')) p[i.dataset.f] = i.dataset.t === 'zl' ? parseZl(i.value) : i.value.trim();
    for (const i of body.querySelectorAll('[data-l]')) { const [list, id, k] = i.dataset.l.split('.'), x = p[list].find(y => y.id === id); if (!x) continue; x[k] = k === 'amount' ? parseZl(i.value) : k === 'perPerson' ? (i.value.trim() === '' ? null : Number(i.value.replace(',', '.'))) : i.value.trim(); }
    p.hosts = Math.max(0, Math.round(Number(p.hosts) || 0));
  };
  const whoOpts = (sel, withNone = true) => `${withNone ? '<option value="">—</option>' : ''}${['a', 'b'].map(w => `<option value="${w}"${sel === w ? ' selected' : ''}>${esc(pname(w))}</option>`).join('')}${p.guests.map(g => `<option value="${g.id}"${sel === g.id ? ' selected' : ''}>${esc(g.name || 'gość')}</option>`).join('')}`;
  const vGuests = () => { const n = headcount(p), diets = p.guests.filter(g => g.rsvp !== 'no' && (g.diet || g.allergy));
    return `<div class="dom-kpis" data-calc><div class="dom-kpi"><div class="l">Będzie</div><div class="v">${n}</div><div class="s">z nami</div></div><div class="dom-kpi"><div class="l">Czekam</div><div class="v">${p.guests.filter(g => g.rsvp === 'invited').length}</div></div><div class="dom-kpi"><div class="l">Może</div><div class="v">${p.guests.filter(g => g.rsvp === 'maybe').length}</div></div></div>
      <div class="dom-g2">${fld('Gospodarze (ile nas)', `<input data-f="hosts" inputmode="numeric" value="${esc(p.hosts ?? 2)}">`)}<label class="dom-tglrow"><span>Licz też „może”</span><button type="button" class="dom-tgl" role="switch" data-maybe aria-checked="${!!p.maybe}" aria-label="Licz też może"></button></label></div>
      ${p.guests.map(g => `<div class="dom-card"><div class="dom-r1">${fld('Gość', `<input data-l="guests.${g.id}.name" value="${esc(g.name || '')}" autocomplete="off">`)}<button type="button" class="dom-btn sm" data-rm="guests.${g.id}" aria-label="Usuń gościa">×</button></div>
        <div class="dom-chips" style="flex-wrap:wrap">${RSVP.map(([k, ic, l]) => `<button type="button" class="dom-chip" data-rsvp="${g.id}.${k}" aria-pressed="${g.rsvp === k}">${ic} ${l}</button>`).join('')}</div>
        <div class="dom-g2">${fld('Dieta', `<input data-l="guests.${g.id}.diet" value="${esc(g.diet || '')}" placeholder="np. wege">`)}${fld('Alergia', `<input data-l="guests.${g.id}.allergy" value="${esc(g.allergy || '')}" placeholder="np. orzechy">`)}</div></div>`).join('')}
      <button type="button" class="dom-btn sm" data-addg>＋ Gość</button>
      ${diets.length ? `<div class="dom-card warn"><b>Diety i alergie</b>${diets.map(g => `<span class="dom-mini">${esc(g.name || 'gość')}: ${esc([g.diet, g.allergy && 'alergia: ' + g.allergy].filter(Boolean).join(', '))}</span>`).join('')}</div>` : ''}`; };
  const vMenu = () => { const n = headcount(p), byWho = {};
    for (const m of p.menu) (byWho[m.who || ''] = byWho[m.who || ''] || []).push(m);
    return `<span class="dom-mini" data-calc>Ilości na osobę. Liczę dla ${n} ${plural(n, 'osoby', 'osób', 'osób')}.</span>
      ${p.menu.map(m => `<div class="dom-card"><div class="dom-r1">${fld(m.kind === 'napoje' ? '🥤 Napój' : '🍽️ Jedzenie', `<input data-l="menu.${m.id}.name" value="${esc(m.name || '')}">`)}<button type="button" class="dom-btn sm" data-rm="menu.${m.id}" aria-label="Usuń">×</button></div>
        <div class="dom-g2">${fld('Na osobę', `<input data-l="menu.${m.id}.perPerson" inputmode="decimal" value="${esc(m.perPerson != null ? String(m.perPerson).replace('.', ',') : '')}">`)}${fld('Jednostka', `<input data-l="menu.${m.id}.unit" value="${esc(m.unit || '')}">`)}</div>
        <div class="dom-r1"><b data-calc>Kupić: ${qty(m, n) != null ? esc(String(qty(m, n)).replace('.', ',')) + ' ' + esc(m.unit || '') : '—'}</b>${fld('Kto kupuje / przynosi', `<select data-l="menu.${m.id}.who">${whoOpts(m.who)}</select>`)}</div>
        <label class="dom-tglrow"><span>Kupione</span><button type="button" class="dom-tgl" role="switch" data-mdone="${m.id}" aria-checked="${!!m.done}" aria-label="Kupione"></button></label></div>`).join('')}
      <div class="dom-g2"><button type="button" class="dom-btn sm" data-addm="jedzenie">＋ Jedzenie</button><button type="button" class="dom-btn sm" data-addm="napoje">＋ Napój</button></div>
      <button type="button" class="dom-btn sm" data-aimenu hidden>✨ Pomysły na menu (AI)</button>
      <div class="dom-card" data-calc><b>🛒 Lista zakupów</b>${Object.entries(byWho).map(([w, l]) => `<span class="dom-mini"><b>${esc(w ? who2(p, w) : 'Jeszcze nikt')}:</b> ${esc(l.map(m => `${m.done ? '✓ ' : ''}${m.name}${qty(m, n) != null ? ' ' + String(qty(m, n)).replace('.', ',') + ' ' + (m.unit || '') : ''}`).join(', '))}</span>`).join('') || '<span class="dom-mini">Dodaj coś do menu.</span>'}</div>`; };
  const vPlan = () => `<div class="dom-card"><b>Zadania</b>${p.tasks.map(x => `<div class="dom-card" style="padding:8px"><div class="dom-r1"><input data-l="tasks.${x.id}.text" value="${esc(x.text || '')}" style="flex:1"><button type="button" class="dom-tgl" role="switch" data-tdone="${x.id}" aria-checked="${!!x.done}" aria-label="Zrobione"></button><button type="button" class="dom-btn sm" data-rm="tasks.${x.id}" aria-label="Usuń">×</button></div>
      <div class="dom-g2">${fld('Do kiedy', `<input type="date" data-l="tasks.${x.id}.due" value="${esc(x.due || '')}">`)}${fld('Kto', `<select data-l="tasks.${x.id}.who">${whoOpts(x.who)}</select>`)}</div></div>`).join('')}<button type="button" class="dom-btn sm" data-addt>＋ Zadanie</button></div>
    <div class="dom-card"><b>Plan godzinowy</b>${[...p.timeline].sort((a, b) => (a.time || '').localeCompare(b.time || '')).map(x => `<div class="dom-r1"><input type="time" data-l="timeline.${x.id}.time" value="${esc(x.time || '')}" style="width:110px"><input data-l="timeline.${x.id}.text" value="${esc(x.text || '')}" style="flex:1"><button type="button" class="dom-btn sm" data-rm="timeline.${x.id}" aria-label="Usuń">×</button></div>`).join('')}<button type="button" class="dom-btn sm" data-addh>＋ Godzina</button></div>`;
  const vMoney = () => { const s = spent(p), n = headcount(p), st = settle(p), sw = p.splitWho?.length ? p.splitWho : ['a', 'b'];
    return `<div class="dom-kpis" data-calc><div class="dom-kpi"><div class="l">Plan</div><div class="v">${p.budget ? zl(p.budget, {short: true}) : '–'}</div></div><div class="dom-kpi"><div class="l">Wydane</div><div class="v">${zl(s, {short: true})}</div></div><div class="dom-kpi"><div class="l">Na osobę</div><div class="v">${n ? zl(Math.round(s / n), {short: true}) : '–'}</div></div></div>
      <div data-calc>${p.budget && s > p.budget ? `<div class="dom-card warn"><span class="dom-mini">Wydane ${zl(s - p.budget)} ponad plan.</span></div>` : ''}</div>
      ${fld('Budżet (zł)', `<input data-f="budget" data-t="zl" inputmode="decimal" value="${esc(zIn(p.budget))}">`)}
      ${p.costs.map(c => `<div class="dom-card" style="padding:8px"><div class="dom-r1"><input data-l="costs.${c.id}.text" value="${esc(c.text || '')}" placeholder="za co" style="flex:1"><input data-l="costs.${c.id}.amount" inputmode="decimal" value="${esc(zIn(c.amount))}" placeholder="zł" style="width:90px"><button type="button" class="dom-btn sm" data-rm="costs.${c.id}" aria-label="Usuń">×</button></div>${fld('Zapłacił(a)', `<select data-l="costs.${c.id}.paidBy">${whoOpts(c.paidBy)}</select>`)}</div>`).join('')}
      <button type="button" class="dom-btn sm" data-addc>＋ Wydatek</button>
      <label class="dom-tglrow"><span>Składamy się</span><button type="button" class="dom-tgl" role="switch" data-split aria-checked="${!!p.split}" aria-label="Składamy się"></button></label>
      ${p.split ? `<div class="dom-card ok"><b>Rozliczenie</b><div class="dom-chips" style="flex-wrap:wrap">${[['a', pname('a')], ['b', pname('b')], ...p.guests.filter(g => g.rsvp !== 'no').map(g => [g.id, g.name || 'gość'])].map(([w, l]) => `<button type="button" class="dom-chip" data-sw="${w}" aria-pressed="${sw.includes(w)}">${esc(l)}</button>`).join('')}</div>
        <div data-calc><span class="dom-mini">Po ${zl(st.share)} na osobę (${sw.length} ${plural(sw.length, 'osoba', 'osoby', 'osób')}).</span>${st.moves.length ? st.moves.map(m => `<div class="dom-r1"><span>${esc(who2(p, m.from))} → ${esc(who2(p, m.to))}</span><b>${zl(m.amount)}</b></div>`).join('') : '<span class="dom-mini">Wszyscy są rozliczeni.</span>'}</div></div>` : ''}`; };
  const vAfter = () => `<div class="dom-card info"><b>📤 Udostępnij</b><span class="dom-mini">Zaproszenie i lista „kto co przynosi” jako tekst do wklejenia w wiadomość.</span>${fld('Dopisek do zaproszenia', `<textarea data-f="invite" rows="2" placeholder="np. przynieście kapcie">${esc(p.invite || '')}</textarea>`)}<div class="dom-g2"><button type="button" class="dom-btn" data-share="inv">✉️ Zaproszenie</button><button type="button" class="dom-btn" data-share="bring">🧺 Kto co przynosi</button></div></div>
    <div class="dom-card"><b>📝 Po imprezie</b>${fld('Co się udało', `<textarea data-l2="good" rows="2">${esc(p.after?.good || '')}</textarea>`)}${fld('Czego było za dużo (albo za mało)', `<textarea data-l2="tooMuch" rows="2">${esc(p.after?.tooMuch || '')}</textarea>`)}<span class="dom-mini">Przy następnej takiej imprezie zobaczysz tę notatkę na liście.</span></div>`;
  const html = () => `${fld('Nazwa', `<input data-f="name" value="${esc(p.name || '')}" autocomplete="off" placeholder="np. Urodziny Werci">`)}
      <div class="dom-g2">${fld('Data', `<input type="date" data-f="date" value="${esc(p.date || '')}">`)}${fld('Godzina', `<input type="time" data-f="time" value="${esc(p.time || '')}">`)}</div>
      ${fld('Gdzie', `<input data-f="place" value="${esc(p.place || '')}" placeholder="np. u nas">`)}
      ${(() => { const prev = parties().filter(x => x.kind && x.kind === p.kind && x.id !== p.id && (x.after?.good || x.after?.tooMuch)).pop(); return prev ? `<div class="dom-card info"><b>📝 Ostatnio (${esc(prev.name || '')}, ${esc(fmtD(prev.date))})</b><span class="dom-mini">${esc([prev.after.good && 'udało się: ' + prev.after.good, prev.after.tooMuch && 'za dużo: ' + prev.after.tooMuch].filter(Boolean).join(' · '))}</span></div>` : ''; })()}
      <div class="dom-chips" role="group" aria-label="Część">${[['goscie', '👥 Goście'], ['menu', '🍽️ Menu i zakupy'], ['plan', '⏰ Zadania i plan'], ['koszty', '💰 Koszty'], ['po', '📤 Udostępnij i po']].map(([k, l]) => `<button type="button" class="dom-chip" data-ptab="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
      ${tab === 'goscie' ? vGuests() : tab === 'menu' ? vMenu() : tab === 'plan' ? vPlan() : tab === 'koszty' ? vMoney() : vAfter()}
      ${!isNew ? '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń imprezę</button>' : ''}`;
  const draw = () => {
    body.innerHTML = html();
    if (tab === 'menu') import('./dom-ai.js').then(async A => { if (await A.ai() && el.isConnected) { const b = body.querySelector('[data-aimenu]'); if (b) b.hidden = false; } }).catch(() => {});
  };
  draw();
  const redraw = () => { read(); readAfter(); const y = el.scrollTop; draw(); el.scrollTop = y; };
  const readAfter = () => { for (const i of body.querySelectorAll('[data-l2]')) p.after = {...(p.after || {}), [i.dataset.l2]: i.value.trim()}; };
  /* przy wpisywaniu odświeżam tylko wyliczane fragmenty (data-calc); przerysowanie całości zabrałoby fokus z kolejnego pola */
  const refreshCalc = () => { read(); readAfter(); const tmp = document.createElement('div'); tmp.innerHTML = html(); const nw = tmp.querySelectorAll('[data-calc]'), old = body.querySelectorAll('[data-calc]'); if (nw.length !== old.length) return; old.forEach((o, i) => { o.innerHTML = nw[i].innerHTML; }); };
  body.addEventListener('input', e => { if (e.target.matches('[data-l$=".perPerson"],[data-f=hosts],[data-l$=".amount"],[data-f=budget]')) refreshCalc(); });
  body.addEventListener('change', e => { if (e.target.matches('select')) refreshCalc(); });
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.ptab) { read(); readAfter(); tab = d.ptab; return redraw(); }
    if (d.addg !== undefined) { read(); p.guests.push({id: uid(), name: '', rsvp: 'invited', diet: '', allergy: ''}); return redraw(); }
    if (d.rsvp) { const [id, k] = d.rsvp.split('.'); read(); p.guests.find(g => g.id === id).rsvp = k; return redraw(); }
    if (d.maybe !== undefined) { read(); p.maybe = !p.maybe; return redraw(); }
    if (d.rm) { const [list, id] = d.rm.split('.'); read(); p[list] = p[list].filter(x => x.id !== id); if (list === 'guests') { p.splitWho = (p.splitWho || []).filter(w => w !== id); } return redraw(); }
    if (d.addm) { read(); p.menu.push({id: uid(), name: '', kind: d.addm, perPerson: null, unit: d.addm === 'napoje' ? 'l' : 'szt.', who: '', done: false}); return redraw(); }
    if (d.mdone) { read(); const m = p.menu.find(x => x.id === d.mdone); m.done = !m.done; return redraw(); }
    if (d.tdone) { read(); const x = p.tasks.find(y => y.id === d.tdone); x.done = !x.done; return redraw(); }
    if (d.addt !== undefined) { read(); p.tasks.push({id: uid(), text: '', due: null, who: '', done: false}); return redraw(); }
    if (d.addh !== undefined) { read(); p.timeline.push({id: uid(), time: p.time || '', text: ''}); return redraw(); }
    if (d.addc !== undefined) { read(); p.costs.push({id: uid(), text: '', amount: null, paidBy: ''}); return redraw(); }
    if (d.split !== undefined) { read(); p.split = !p.split; return redraw(); }
    if (d.sw) { read(); const cur = p.splitWho?.length ? p.splitWho : ['a', 'b']; p.splitWho = cur.includes(d.sw) ? cur.filter(w => w !== d.sw) : [...cur, d.sw]; return redraw(); }
    if (d.aimenu !== undefined) { read(); const live2 = p.guests.filter(g => g.rsvp !== 'no'); const A = await import('./dom-ai.js');
      return A.menu({kind: TEMPLATES[p.kind]?.name || 'spotkanie', count: headcount(p), diets: [...new Set(live2.map(g => g.diet).filter(Boolean))].join(', '), allergies: [...new Set(live2.map(g => g.allergy).filter(Boolean))].join(', ')}, b,
        pick => { read(); for (const x of pick) p.menu.push({id: uid(), name: x.name + (x.note ? ` (${x.note})` : ''), kind: x.kind, perPerson: x.perPerson, unit: x.unit, who: '', done: false}); draw(); toast('Dodano do menu. Popraw ilości, jeśli trzeba.'); }); }
    if (d.share) { read(); readAfter(); const txt = d.share === 'inv' ? inviteText(p) : bringText(p); try { await navigator.clipboard.writeText(txt); toast('Skopiowane. Wklej w wiadomość.'); } catch { toast('Nie udało się skopiować.', {bad: true}); } return; }
    if (d.del !== undefined) { closeSheet(); remove('pl_parties', p.id, 'Usunięto imprezę'); return; }
    if (d.ok !== undefined) {
      read(); readAfter();
      const bad = [...body.querySelectorAll('[data-l$=".amount"],[data-t=zl]')].find(i => i.value.trim() && parseZl(i.value) == null) || [...body.querySelectorAll('[data-l$=".perPerson"]')].find(i => i.value.trim() && !(Number(i.value.replace(',', '.')) >= 0));
      if (bad) { toast('Wpisz liczbę, np. 45 albo 0,5.', {bad: true}); bad.focus(); return; }
      const data = {name: p.name || TEMPLATES[p.kind]?.name || 'Impreza', kind: p.kind || null, date: p.date || null, time: p.time || '', place: p.place || '', hosts: p.hosts ?? 2, budget: p.budget ?? null, maybe: !!p.maybe,
        guests: p.guests, menu: p.menu.filter(m => m.name), tasks: p.tasks.filter(x => x.text), timeline: p.timeline.filter(x => x.text || x.time), costs: p.costs.filter(c => c.text || c.amount), split: !!p.split, splitWho: p.splitWho || [], after: p.after || {}, invite: p.invite || ''};
      try { if (isNew) await add('pl_parties', data); else { const cur = one('pl_parties', p.id) || {}; const df = Object.fromEntries(Object.entries(data).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(cur[k] ?? null))); if (Object.keys(df).length) await patch('pl_parties', p.id, df); }
        closeSheet(); success(isNew ? 'Dodano imprezę' : 'Zapisano'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
    }
  });
}

/* „Dom” › 📱 Porządki w telefonie, osobno dla Matiego i Werci: Zdjęcia · Rok w 100 · Pliki · Kontakty · Uprawnienia.
   Strona nie ma dostępu do galerii, kontaktów ani ustawień iPhone'a: prowadzi krok po kroku i pracuje tylko na plikach, które wskażesz.

   dom_phone/{who}-sesje: kind 'sessions', who ('a'|'b'), sessions [{date, type (PH_SESSIONS), freedMB, min}], backupAt (RRRR-MM-DD: kopia sprawdzona), snoozeUntil
   dom_phone/{who}-uprawnienia: kind 'perm', who, lastReview (RRRR-MM-DD), done {klucz: true} (w trakcie przeglądu), snoozeUntil
   dom_phone/{id}: kind 'year' (Rok w 100 zdjęciach), who, year, month (1–12), assetId, thumbId, sha (zmniejszona kopia w assets), caption, order
   Nazwy plików i kontakty NIE trafiają do bazy. Kontakty (.vcf) są czytane i zmieniane tylko w pamięci tej strony,
   nigdy nie są zapisywane w bazie ani wysyłane do AI; po wyjściu z zakładki znikają. */
import {esc, live, one, on, add, patch, remove, toast, success, sheet, closeSheet, empty, pname, fmtD, today, addDays, daysBetween, plural, blob,
  uploadPhoto, pickFiles, matches, me, use, getDb, nowIso, norm, watch} from './wspolne.js';
import {IOS, BACKUP_NOTE, PH_SESSIONS, PH_PERMS, SHORTCUT_STEPS} from './dom-zasady.js';

export const COLS = ['dom_phone', 'dom_settings'];
const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
export const FTYPES = ['faktura', 'paragon', 'umowa', 'rachunek', 'skan', 'zdjecie', 'dokument', 'inne'];
export const PER_MONTH = 8, GOAL = 100, PERM_DAYS = 91, SESSION_MIN = 10;

/* ---------- obliczenia (czyste funkcje, testowane) ---------- */
/* kolejna sesja: rodzaj najdawniej robiony (albo jeszcze nigdy); „Ostatnio usunięte” na końcu */
export function nextSession(sessions = []) {
  const last = k => sessions.filter(s => s.type === k).map(s => s.date).sort().pop() || '';
  return [...PH_SESSIONS].sort((a, b) => (a[0] === 'usuniete') - (b[0] === 'usuniete') || last(a[0]).localeCompare(last(b[0])))[0];
}
export const freedTotal = (sessions = []) => sessions.reduce((a, s) => a + (Number(s.freedMB) || 0), 0);
export const fmtMB = mb => mb >= 1024 ? `${(mb / 1024).toLocaleString('pl-PL', {maximumFractionDigits: 1})} GB` : `${Math.round(mb)} MB`;
/* nazwa pliku: RRRR-MM-DD_typ_opis.rozszerzenie */
export const slug = s => norm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
export function newName({date, type, desc, name}) {
  const ext = (/\.([a-z0-9]{1,6})$/i.exec(name || '') || [, ''])[1].toLowerCase();
  return [date, slug(type || 'inne') || 'inne', slug(desc)].filter(Boolean).join('_') + (ext ? '.' + ext : '');
}
/* unikalne nazwy w jednej paczce: drugi taki sam plik dostaje _2 */
export function uniqueNames(names) { const seen = {}; return names.map(n => { const k = n.toLowerCase(); if (!seen[k]) { seen[k] = 1; return n; } seen[k]++; return n.replace(/(\.[^.]+)?$/, m => `_${seen[k]}${m}`); }); }

/* --- vCard: czytanie, sprawdzanie, zapis (tylko w pamięci) --- */
export function parseVcf(text) {
  const raw = String(text).replace(/\r\n?/g, '\n').split('\n'), lines = [];
  for (const l of raw) { if (/^[ \t]/.test(l) && lines.length) lines[lines.length - 1] += l.slice(1); else lines.push(l); }
  const cards = []; let cur = null;
  for (const l of lines) {
    if (/^BEGIN:VCARD$/i.test(l.trim())) { cur = []; continue; }
    if (/^END:VCARD$/i.test(l.trim())) { if (cur) cards.push({lines: cur}); cur = null; continue; }
    if (cur && l.trim()) cur.push(l);
  }
  return cards;
}
const prop = l => { const i = l.indexOf(':'); const head = i < 0 ? l : l.slice(0, i); return head.split(';')[0].replace(/^item\d+\./i, '').toUpperCase(); };
const value = l => { const i = l.indexOf(':'); return i < 0 ? '' : l.slice(i + 1); };
const unesc = v => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1');
export function cardName(c) {
  const fn = c.lines.find(l => prop(l) === 'FN'); if (fn && unesc(value(fn)).trim()) return unesc(value(fn)).trim();
  const n = c.lines.find(l => prop(l) === 'N'); if (n) { const p = value(n).split(';').map(unesc); const s = [p[1], p[2], p[0]].filter(x => x && x.trim()).join(' ').trim(); if (s) return s; }
  const org = c.lines.find(l => prop(l) === 'ORG'); return org ? unesc(value(org)).replace(/;/g, ' ').trim() : '';
}
export const tels = c => c.lines.filter(l => prop(l) === 'TEL').map(value);
export const mails = c => c.lines.filter(l => prop(l) === 'EMAIL').map(v => value(v).trim().toLowerCase()).filter(Boolean);
/* numer w zapisie międzynarodowym; null, gdy nie da się go bezpiecznie poprawić */
export function fixPl(t) {
  const d = String(t).replace(/[\s\-().]/g, '');
  if (/^\+\d{6,15}$/.test(d)) return null;                     // już ma kierunkowy
  let n = null;
  if (/^00\d{6,15}$/.test(d)) n = '+' + d.slice(2);
  else if (/^48\d{9}$/.test(d)) n = '+' + d;
  else if (/^\d{9}$/.test(d)) n = '+48' + d;
  if (!n) return null;
  return n.startsWith('+48') && n.length === 12 ? `+48 ${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}` : n;
}
export const telKey = t => { const d = String(t).replace(/[^\d+]/g, ''); const f = fixPl(d); return (f || d).replace(/\s/g, ''); };
/* znajdź: numery bez +48, puste wpisy, duplikaty (ta sama nazwa albo ten sam numer) */
export function analyze(cards) {
  const changes = [];
  cards.forEach((c, ci) => c.lines.forEach((l, li) => { if (prop(l) !== 'TEL') return; const f = fixPl(value(l)); if (f) changes.push({kind: 'plus48', ci, li, from: value(l), to: f, text: `${cardName(c) || 'Bez nazwy'}: ${value(l)} → ${f}`}); }));
  cards.forEach((c, ci) => { if (!tels(c).length && !mails(c).length && !c.lines.some(l => prop(l) === 'ADR')) changes.push({kind: 'empty', ci, text: `${cardName(c) || 'Wpis bez nazwy'}: bez numeru i e-maila`}); });
  const parent = cards.map((_, i) => i), find = i => parent[i] === i ? i : (parent[i] = find(parent[i])), join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); };
  const byName = {}, byTel = {};
  cards.forEach((c, i) => { const n = norm(cardName(c)).replace(/\s+/g, ' ').trim(); if (n) (byName[n] = byName[n] || []).push(i); for (const t of tels(c)) { const k = telKey(t); if (k.replace(/\D/g, '').length >= 6) (byTel[k] = byTel[k] || []).push(i); } });
  for (const g of [...Object.values(byName), ...Object.values(byTel)]) for (const i of g.slice(1)) join(g[0], i);
  const groups = {}; cards.forEach((_, i) => { const r = find(i); (groups[r] = groups[r] || []).push(i); });
  for (const g of Object.values(groups)) if (g.length > 1) changes.push({kind: 'merge', group: g, text: `Połącz ${g.length} wpisy: ${[...new Set(g.map(i => cardName(cards[i]) || 'bez nazwy'))].join(' / ')}`});
  return changes.map((c, id) => ({id, on: false, ...c}));
}
/* zastosuj zatwierdzone zmiany; oryginalne karty zostają nietknięte */
export function applyChanges(cards, changes) {
  const out = cards.map(c => ({lines: [...c.lines]})), drop = new Set();
  for (const ch of changes.filter(c => c.on && c.kind === 'plus48')) { const l = out[ch.ci].lines[ch.li]; out[ch.ci].lines[ch.li] = l.slice(0, l.indexOf(':') + 1) + ch.to; }
  for (const ch of changes.filter(c => c.on && c.kind === 'merge')) {
    const [first, ...rest] = ch.group; const base = out[first];
    const haveT = new Set(tels(base).map(telKey)), haveM = new Set(mails(base)), have = new Set(base.lines.map(prop));
    for (const i of rest) {
      for (const l of out[i].lines) {
        const p = prop(l);
        if (p === 'TEL') { const k = telKey(value(l)); if (!haveT.has(k)) { haveT.add(k); base.lines.push(l.replace(/^item\d+\./i, '')); } }
        else if (p === 'EMAIL') { const k = value(l).trim().toLowerCase(); if (k && !haveM.has(k)) { haveM.add(k); base.lines.push(l.replace(/^item\d+\./i, '')); } }
        else if (['ORG', 'BDAY', 'NOTE', 'ADR', 'TITLE', 'URL'].includes(p) && !have.has(p)) { have.add(p); base.lines.push(l.replace(/^item\d+\./i, '')); }
      }
      drop.add(i);
    }
  }
  for (const ch of changes.filter(c => c.on && c.kind === 'empty')) drop.add(ch.ci);
  return out.filter((_, i) => !drop.has(i));
}
const fold = l => { if (l.length <= 75) return l; const parts = [l.slice(0, 75)]; for (let i = 75; i < l.length; i += 74) parts.push(' ' + l.slice(i, i + 74)); return parts.join('\r\n'); };
export const toVcf = cards => cards.map(c => ['BEGIN:VCARD', ...c.lines, 'END:VCARD'].map(fold).join('\r\n')).join('\r\n') + '\r\n';

/* ---------- dane ---------- */
let who = null;
const W = () => who || me();
const doc = id => one('dom_phone', id);
const sess = () => doc(W() + '-sesje') || {sessions: []};
const perm = () => doc(W() + '-uprawnienia') || {};
const yearPhotos = (y, w = W()) => live('dom_phone').filter(p => p.kind === 'year' && p.who === w && p.year === y).sort((a, b) => a.month - b.month || (a.order || 0) - (b.order || 0) || (a.createdAt || '').localeCompare(b.createdAt || ''));
async function setDoc(id, data) { if (watch('dom_phone').byId.has(id)) await patch('dom_phone', id, data); else await add('dom_phone', {...data}, id); }

/* ---------- Na dziś i szukanie (dla osoby przy tym telefonie) ---------- */
export function tasks(d = today()) {
  const out = [], w = me(), s = doc(w + '-sesje') || {sessions: []}, pm = doc(w + '-uprawnienia') || {};
  if (!(s.snoozeUntil > d)) { const last = (s.sessions || []).map(x => x.date).sort().pop(); if (!last || daysBetween(last, d) >= 7) { const n = nextSession(s.sessions); out.push({id: 'ph-s', icon: '📱', text: `Porządki w telefonie (${pname(w)}): ${n[2].toLowerCase()}, ${SESSION_MIN} minut.`, act: 'Zacznij', run: () => { go('zdjecia', w); setTimeout(() => sessionSheet(n[0]), 50); }, snooze: () => setDoc(w + '-sesje', {kind: 'sessions', who: w, snoozeUntil: addDays(d, 7)}).then(() => toast('Przypomnę za tydzień.'))}); } }
  if (!(pm.snoozeUntil > d) && (!pm.lastReview || daysBetween(pm.lastReview, d) >= PERM_DAYS)) out.push({id: 'ph-p', icon: '🔐', text: `Przegląd uprawnień aplikacji (${pname(w)}): ${pm.lastReview ? 'ostatnio ' + fmtD(pm.lastReview) : 'jeszcze nie było'}.`, act: 'Otwórz', run: () => go('uprawnienia', w), snooze: () => setDoc(w + '-uprawnienia', {kind: 'perm', who: w, snoozeUntil: addDays(d, 14)}).then(() => toast('Przypomnę za 2 tygodnie.'))});
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)), dd = Number(d.slice(8));
  if (dd >= 25 && y >= 2026) { const n = yearPhotos(y, w).filter(p => p.month === m).length; if (n < PER_MONTH) out.push({id: 'ph-y', icon: '🗓️', text: `Rok w 100 zdjęciach: wybierz zdjęcia z miesiąca ${MONTHS[m - 1]} (masz ${n} z ok. ${PER_MONTH}).`, act: 'Wybierz', run: () => go('rok', w, y), snooze: null}); }
  return out;
}
export function search(q) {
  const hits = [];
  if (matches(q, 'telefon porządki zdjęcia zrzuty duplikaty filmy')) hits.push({icon: '📱', title: 'Porządki w zdjęciach', sub: 'Telefon · sesje po 10 minut', open: () => go('zdjecia')});
  if (matches(q, 'kontakty vcf duplikaty +48')) hits.push({icon: '👥', title: 'Kontakty: duplikaty i +48', sub: 'Telefon · tylko na tym telefonie', open: () => go('kontakty')});
  if (matches(q, 'nazwy plików pliki faktura skrót')) hits.push({icon: '🗂️', title: 'Nazwy plików', sub: 'Telefon · wzór RRRR-MM-DD_typ_opis', open: () => go('pliki')});
  if (matches(q, 'uprawnienia prywatność lokalizacja subskrypcje śledzenie')) hits.push({icon: '🔐', title: 'Przegląd uprawnień', sub: 'Telefon · raz na kwartał', open: () => go('uprawnienia')});
  for (const p of live('dom_phone').filter(p => p.kind === 'year' && p.caption && matches(q, p.caption))) hits.push({icon: '🖼️', title: p.caption, sub: `Rok ${p.year} w 100 zdjęciach · ${MONTHS[p.month - 1]}`, open: () => go('rok', p.who, p.year)});
  return hits;
}
const go = (v, w, y) => { view = v; if (w) who = w; if (y) year = y; closeSheet(); window.domOpen?.('telefon'); draw(); };

/* ---------- widok ---------- */
let host = null, offs = [], view = 'zdjecia', year = Math.max(2026, Number(today().slice(0, 4))), contacts = null;
export function render(el) { host = el; for (const f of offs) f(); offs = COLS.map(c => on(c, draw)); draw(); }
export function leave() { for (const f of offs) f(); offs = []; host = null; contacts = null; }
export function fab() { if (view === 'rok') return addYear(new Date().getFullYear() === year ? new Date().getMonth() + 1 : 12); if (view === 'pliki') return pickNames(); if (view === 'kontakty') return pickVcf(); return sessionSheet(nextSession(sess().sessions)[0]); }
export function click(e) {
  const t = e.target.closest('[data-tv],[data-who],[data-ses],[data-yr],[data-ym],[data-yp],[data-ta],[data-pk],[data-ch],[data-call],[data-cx]'); if (!t || !host?.contains(t)) return false;
  const d = t.dataset;
  if (d.pk) { togglePerm(d.pk); return true; }
  if (d.ch || d.call || d.cx) { contactClick(t); return true; }
  if (d.tv) { view = d.tv; draw(); }
  else if (d.who) { who = d.who; contacts = null; draw(); }
  else if (d.ses) sessionSheet(d.ses);
  else if (d.yr) { year = Number(d.yr); draw(); }
  else if (d.ym) addYear(Number(d.ym));
  else if (d.yp) yearPhotoSheet(one('dom_phone', d.yp));
  else if (d.ta) ({backup: () => setDoc(W() + '-sesje', {kind: 'sessions', who: W(), backupAt: today()}).then(() => success('Kopia sprawdzona')), show: () => slideshow(yearPhotos(year)), collage: () => collage(yearPhotos(year)),
    names: pickNames, vcf: pickVcf, permdone: finishPerm}[d.ta])?.();
  return true;
}
function draw() {
  if (!host?.isConnected) return;
  const w = W();
  host.innerHTML = `<div class="dom-seg" role="group" aria-label="Czyj telefon">${['a', 'b'].map(p => `<button type="button" data-who="${p}" aria-pressed="${w === p}">📱 ${esc(pname(p))}</button>`).join('')}</div>
    <div class="dom-chips" role="group" aria-label="Widok">${[['zdjecia', '🧹 Zdjęcia'], ['rok', '🗓️ Rok w 100'], ['pliki', '🗂️ Pliki'], ['kontakty', '👥 Kontakty'], ['uprawnienia', '🔐 Uprawnienia']].map(([v, l]) => `<button type="button" class="dom-chip" data-tv="${v}" aria-pressed="${view === v}">${l}</button>`).join('')}</div>
    ${view === 'zdjecia' ? vPhotos() : view === 'rok' ? vYear() : view === 'pliki' ? vFiles() : view === 'kontakty' ? vContacts() : vPerms()}
    <p class="dom-mini" style="margin:4px 2px">Strona nie widzi Twojej galerii, kontaktów ani ustawień. Nazwy ekranów sprawdzone dla ${esc(IOS.version)} ${esc(fmtD(IOS.checked))}: ${IOS.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(', ')}.</p>`;
}

/* --- Zdjęcia: sesje po 10 minut --- */
function vPhotos() {
  const s = sess(), list = s.sessions || [], n = nextSession(list), tot = freedTotal(list), wk = list.filter(x => daysBetween(x.date, today()) < 7).length;
  return `<div class="dom-kpis"><div class="dom-kpi"><div class="l">Odzyskane</div><div class="v">${fmtMB(tot)}</div></div><div class="dom-kpi"><div class="l">Sesje</div><div class="v">${list.length}</div></div><div class="dom-kpi"><div class="l">Ten tydzień</div><div class="v">${wk}</div></div></div>
    ${!s.backupAt ? `<div class="dom-card warn"><b>Najpierw kopia zapasowa</b><span class="dom-mini">${esc(BACKUP_NOTE)}</span><button type="button" class="dom-btn sm" data-ta="backup">✓ Kopia sprawdzona</button></div>` : `<span class="dom-mini">Kopia sprawdzona ${esc(fmtD(s.backupAt))}.</span>`}
    <div class="dom-card ok"><b>Następna sesja: ${n[1]} ${esc(n[2])}</b><span class="dom-mini">${esc(n[3])}</span><button type="button" class="dom-btn pri" data-ses="${n[0]}">▶️ Zacznij (${SESSION_MIN} minut)</button></div>
    <div class="dom-card"><b>Wszystkie sesje</b>${PH_SESSIONS.map(([k, ic, name]) => { const l = list.filter(x => x.type === k), last = l.map(x => x.date).sort().pop(); return `<button type="button" class="dom-row" data-ses="${k}" style="width:100%;text-align:left"><span style="font-size:22px">${ic}</span><span class="t" style="flex:1"><b>${esc(name)}</b><span class="dom-mini">${l.length ? `${l.length} ${plural(l.length, 'raz', 'razy', 'razy')} · ostatnio ${fmtD(last)} · ${fmtMB(freedTotal(l))}` : 'jeszcze nie'}</span></span></button>`; }).join('')}</div>
    ${list.length ? `<div class="dom-card"><b>Ostatnie sesje</b>${list.slice(-6).reverse().map(x => `<div class="dom-r1"><span>${esc(fmtD(x.date))} · ${esc((PH_SESSIONS.find(p => p[0] === x.type) || [, '', ''])[2])}</span><b>${fmtMB(Number(x.freedMB) || 0)}</b></div>`).join('')}</div>` : ''}`;
}
let timer = null;
function sessionSheet(type) {
  const t = PH_SESSIONS.find(p => p[0] === type) || PH_SESSIONS[0], s = sess();
  const el = sheet({title: `${t[1]} ${t[2]}`, body: `
    ${!s.backupAt ? `<div class="dom-card warn"><b>Najpierw kopia</b><span class="dom-mini">${esc(BACKUP_NOTE)}</span></div>` : ''}
    <div class="dom-card info"><b>Gdzie to znaleźć</b><span class="dom-mini">${esc(t[3])}</span><span class="dom-mini">${esc(t[4])}</span></div>
    <div class="dom-card ok" style="align-items:center"><div class="dom-num" data-clock style="font-size:44px">${SESSION_MIN}:00</div><div class="dom-g2" style="width:100%"><button type="button" class="dom-btn" data-start>▶️ Start</button><button type="button" class="dom-btn" data-stop disabled>⏸️ Pauza</button></div></div>
    <label class="dom-fld"><span>Ile miejsca odzyskałem (MB)</span><input data-mb inputmode="decimal" placeholder="np. 850 albo 1,2 GB"></label>
    <span class="dom-mini">Ile miejsca zwolniłeś, zobaczysz w Ustawienia › Ogólne › Pamięć iPhone'a przed sesją i po niej (po opróżnieniu „Ostatnio usuniętych”).</span>`,
    foot: `<button type="button" class="dom-btn" data-close>Zamknij</button><button type="button" class="dom-btn pri" data-done>Zapisz sesję</button>`});
  let left = SESSION_MIN * 60, end = 0, run = false;
  const clock = el.querySelector('[data-clock]'), show = () => { clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; };
  const tick = () => { if (!el.isConnected) { clearInterval(timer); return; } left = Math.max(0, Math.round((end - Date.now()) / 1000)); show(); if (!left) { clearInterval(timer); run = false; clock.textContent = 'Koniec!'; toast('10 minut minęło. Wpisz, ile miejsca odzyskałeś.'); } };
  el.querySelector('[data-start]').onclick = () => { if (run) return; end = Date.now() + left * 1000; run = true; clearInterval(timer); timer = setInterval(tick, 500); el.querySelector('[data-stop]').disabled = false; };
  el.querySelector('[data-stop]').onclick = () => { run = false; clearInterval(timer); };
  el.querySelector('[data-done]').onclick = async () => {
    const raw = el.querySelector('[data-mb]').value.trim().toLowerCase().replace(',', '.'), gb = /gb/.test(raw), n = raw === '' ? 0 : Number(raw.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(n) || n < 0) { toast('Wpisz liczbę, np. 850.', {bad: true}); return; }
    const mb = Math.round(gb ? n * 1024 : n), cur = sess(), list = [...(cur.sessions || []), {date: today(), type: t[0], freedMB: mb, min: Math.round((SESSION_MIN * 60 - left) / 60) || SESSION_MIN}];
    clearInterval(timer);
    try { await setDoc(W() + '-sesje', {kind: 'sessions', who: W(), sessions: list, snoozeUntil: null}); closeSheet(); const nx = nextSession(list); success(`Zapisano. Razem ${fmtMB(freedTotal(list))}. Następnym razem: ${nx[2].toLowerCase()}`); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  };
}

/* --- Rok w 100 zdjęciach --- */
function vYear() {
  const list = yearPhotos(year), n = list.length, now = Number(today().slice(0, 4)), years = []; for (let y = Math.max(now, 2026); y >= 2018; y--) years.push(y);
  const lastM = year < now ? 12 : year > now ? 0 : Number(today().slice(5, 7));
  return `<div class="dom-chips" role="group" aria-label="Rok">${years.map(y => `<button type="button" class="dom-chip" data-yr="${y}" aria-pressed="${y === year}">${y}</button>`).join('')}</div>
    <div class="dom-card"><div class="dom-r1"><b>Rok ${year} w 100 zdjęciach</b><span class="dom-num" style="font-size:22px">${n}/${GOAL}</span></div><div class="dom-bar"><i style="width:${Math.min(100, n / GOAL * 100)}%"></i></div>
      <span class="dom-mini">Co miesiąc wybierz ok. ${PER_MONTH} zdjęć. Zapisuję zmniejszone kopie, więc do druku zrób w telefonie album „Rok ${year}” z oryginałami.</span>
      ${n ? `<div class="dom-g2"><button type="button" class="dom-btn" data-ta="show">▶️ Pokaz</button><button type="button" class="dom-btn" data-ta="collage">🧩 Kolaż</button></div>` : ''}</div>
    ${Array.from({length: 12}, (_, i) => i + 1).filter(m => m <= lastM || list.some(p => p.month === m)).reverse().map(m => { const ps = list.filter(p => p.month === m);
      return `<div class="dom-card"><div class="dom-r1"><b>${MONTHS[m - 1][0].toUpperCase() + MONTHS[m - 1].slice(1)}</b><span class="dom-badge">${ps.length}/${PER_MONTH}</span></div>
        <div class="dom-phs" style="flex-wrap:wrap">${ps.map(p => `<button type="button" class="dom-phx" data-yp="${esc(p.id)}" aria-label="${esc(p.caption || 'Zdjęcie')}"><img src="${blob(p.thumbId)}" alt=""></button>`).join('')}<button type="button" class="dom-phadd" data-ym="${m}" aria-label="Dodaj zdjęcia z miesiąca ${MONTHS[m - 1]}">＋📷</button></div></div>`; }).join('')
      || `<div class="dom-card">${empty('Ten rok jeszcze się nie zaczął', 'Wróć, gdy będzie z czego wybierać.', 'sleep')}</div>`}`;
}
async function addYear(month) {
  const files = await pickFiles({multiple: true}); if (!files.length) return;
  const have = yearPhotos(year), inMonth = have.filter(p => p.month === month).length;
  let ok = 0, dup = 0; toast(`Dodaję ${files.length} ${plural(files.length, 'zdjęcie', 'zdjęcia', 'zdjęć')}…`);
  for (const f of files) {
    try { const up = await uploadPhoto(f); if (have.some(p => p.assetId === up.assetId)) { dup++; continue; }
      await add('dom_phone', {kind: 'year', who: W(), year, month, assetId: up.assetId, thumbId: up.thumbId, sha: up.sha, caption: '', order: inMonth + ok}); ok++; }
    catch { toast('Nie udało się wgrać zdjęcia.', {bad: true}); }
  }
  const tot = have.length + ok;
  success(`Dodano ${ok}${dup ? `, ${dup} już było` : ''}. Razem ${tot}/${GOAL}${tot > GOAL ? ' (ponad 100: może coś zamienić?)' : ''}`);
}
function yearPhotoSheet(p) {
  if (!p) return;
  const el = sheet({title: `${MONTHS[p.month - 1]} ${p.year}`, body: `<img src="${blob(p.assetId)}" alt="" style="width:100%;border-radius:14px;max-height:50vh;object-fit:contain;background:#f3f4f6">
    <label class="dom-fld"><span>Podpis</span><input data-cap value="${esc(p.caption || '')}" maxlength="120" placeholder="np. pierwszy śnieg Bailey"></label>
    <label class="dom-fld"><span>Miesiąc</span><select data-mo>${MONTHS.map((m, i) => `<option value="${i + 1}"${p.month === i + 1 ? ' selected' : ''}>${m}</option>`).join('')}</select></label>
    <div class="dom-g2"><button type="button" class="dom-btn" data-swap>🔁 Zamień zdjęcie</button><button type="button" class="dom-btn bad" data-del>Usuń</button></div>`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-del]')) { closeSheet(); remove('dom_phone', p.id, 'Usunięto zdjęcie'); return; }
    if (e.target.closest('[data-swap]')) { const [f] = await pickFiles(); if (!f) return; try { const up = await uploadPhoto(f); await patch('dom_phone', p.id, {assetId: up.assetId, thumbId: up.thumbId, sha: up.sha}); closeSheet(); success('Zamienione'); } catch { toast('Nie udało się wgrać zdjęcia.', {bad: true}); } return; }
    if (!e.target.closest('[data-ok]')) return;
    const ch = {}, cap = el.querySelector('[data-cap]').value.trim(), mo = Number(el.querySelector('[data-mo]').value);
    if (cap !== (p.caption || '')) ch.caption = cap; if (mo !== p.month) ch.month = mo;
    try { if (Object.keys(ch).length) await patch('dom_phone', p.id, ch); closeSheet(); toast('Zapisano.'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}
function slideshow(list) {
  if (!list.length) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, ov = document.createElement('div');
  ov.className = 'dom-ov dom-root'; ov.style.cssText = 'z-index:80;background:#000;align-items:center;justify-content:center;flex-direction:column';
  ov.innerHTML = `<img alt="" style="max-width:100%;max-height:82vh;object-fit:contain;${calm ? '' : 'transition:opacity .5s'}"><p style="color:#fff;font-weight:800;margin:12px;text-align:center" aria-live="polite"></p><button type="button" class="dom-btn" style="position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px">Zamknij</button>`;
  const img = ov.querySelector('img'), cap = ov.querySelector('p'); let i = 0, paused = false;
  const showI = () => { const p = list[i]; if (!calm) img.style.opacity = 0; setTimeout(() => { img.src = blob(p.assetId); img.style.opacity = 1; }, calm ? 0 : 250); cap.textContent = `${MONTHS[p.month - 1]} ${p.year}${p.caption ? ' · ' + p.caption : ''}${paused ? ' (pauza)' : ''}`; };
  const t = setInterval(() => { if (paused || document.hidden) return; i = (i + 1) % list.length; showI(); }, calm ? 5000 : 3500);
  const close = () => { clearInterval(t); ov.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); };
  ov.addEventListener('click', e => { if (e.target.closest('button')) return close(); paused = !paused; showI(); });
  document.addEventListener('keydown', key); document.body.append(ov); showI();
}
async function collage(list) {
  if (!list.length) return;
  const n = list.length, cols = n <= 9 ? 3 : n <= 16 ? 4 : n <= 30 ? 5 : n <= 49 ? 7 : 10, rows = Math.ceil(n / cols), s = 300, gap = 8, top = 120;
  const c = document.createElement('canvas'); c.width = cols * s + (cols + 1) * gap; c.height = top + rows * s + (rows + 1) * gap; const g = c.getContext('2d');
  g.fillStyle = '#fffaf3'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#1f2937'; g.font = '800 54px Nunito, Arial, sans-serif'; g.fillText(`Rok ${list[0].year} w ${n} zdjęciach`, gap * 2, 80);
  toast('Składam kolaż…');
  await Promise.all(list.map((p, k) => new Promise(res => { const im = new Image(); im.onload = () => { const x = gap + (k % cols) * (s + gap), y = top + gap + Math.floor(k / cols) * (s + gap), r = Math.max(s / im.width, s / im.height), w = im.width * r, h = im.height * r;
    g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip(); g.drawImage(im, x + (s - w) / 2, y + (s - h) / 2, w, h); g.restore(); res(); }; im.onerror = res; im.src = blob(p.thumbId); })));
  const dl = await use('downloads'); if (!dl) { toast('Zapisywanie plików nie działa w tym widoku.', {bad: true}); return; }
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
  try { await dl.save({filename: `rok-${list[0].year}-w-100-zdjeciach.jpg`, data: new Uint8Array(await b.arrayBuffer())}); toast('Zapisano kolaż. Udostępnisz go z Plików.'); } catch (e) { if (e?.code !== 'declined') toast('Nie udało się zapisać.', {bad: true}); }
}

/* --- Nazwy plików: kopie z nowymi nazwami, oryginały nietknięte, nic nie trafia do bazy --- */
let batch = [];
function vFiles() {
  return `<div class="dom-card ok"><b>🗂️ Nazwy plików według wzoru</b><span class="dom-mini">Na przykład 2026-12-25_faktura_ikea.pdf. Wskaż pliki, sprawdź podgląd „było → będzie” i zapisz kopie z nowymi nazwami. Oryginały zostają bez zmian, a pliki nie trafiają do bazy.</span><button type="button" class="dom-btn pri" data-ta="names">📂 Wybierz pliki</button></div>
    <div class="dom-card"><b>⚡ To samo jako Skrót w iPhonie</b><ol class="dom-mini" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px">${SHORTCUT_STEPS.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>`;
}
async function pickNames() {
  const files = await pickFiles({multiple: true, accept: ''}); if (!files.length) return;
  batch = files.slice(0, 30).map(f => { const dt = f.lastModified ? new Date(f.lastModified) : new Date(); const date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const base = f.name.replace(/\.[^.]+$/, ''), type = FTYPES.find(t => norm(base).includes(t)) || (/^image\//.test(f.type) ? 'zdjecie' : 'dokument');
    return {file: f, name: f.name, date, type, desc: slug(base.replace(/^(img|dsc|scan|skan|photo)[_-]?\d*/i, '').replace(/\d{4}[-_]?\d{2}[-_]?\d{2}/g, '')).slice(0, 30)}; });
  namesSheet(files.length > 30);
}
function namesSheet(cut) {
  const el = sheet({title: '🗂️ Nowe nazwy', body: `${cut ? '<div class="dom-card warn"><span class="dom-mini">Naraz biorę 30 plików. Resztę zrób w kolejnej paczce.</span></div>' : ''}<button type="button" class="dom-btn sm" data-ai hidden>✨ Podpowiedz nazwy (AI)</button><span class="dom-mini" data-aiinfo hidden>AI zobaczy obecne nazwy, daty i mały podgląd zdjęć. Dokumentów PDF nie wysyłam. Wszystko poprawisz przed zapisem.</span><div data-nl style="display:flex;flex-direction:column;gap:10px"></div>`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-save>💾 Zapisz kopie</button>`});
  const list = el.querySelector('[data-nl]');
  const names = () => uniqueNames(batch.map(newName));
  const fill = () => { const nn = names(); list.innerHTML = batch.map((b, i) => `<div class="dom-card" data-i="${i}"><span class="dom-mini" style="word-break:break-all">było: ${esc(b.name)}</span><b style="word-break:break-all" data-nn>${esc(nn[i])}</b>
    <div class="dom-g2"><label class="dom-fld"><span>Data</span><input type="date" data-k="date" value="${esc(b.date)}"></label><label class="dom-fld"><span>Typ</span><select data-k="type">${FTYPES.map(t => `<option${b.type === t ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <label class="dom-fld"><span>Opis${b.unsure ? ' (AI niepewne: sprawdź)' : ''}</span><input data-k="desc" value="${esc(b.desc)}" autocomplete="off" placeholder="np. ikea"></label></div>`).join(''); };
  const upd = () => { const nn = names(); list.querySelectorAll('[data-i]').forEach((c, i) => { c.querySelector('[data-nn]').textContent = nn[i]; }); };
  fill();
  list.addEventListener('input', e => { const c = e.target.closest('[data-i]'), k = e.target.dataset.k; if (c && k) { batch[Number(c.dataset.i)][k] = e.target.value; upd(); } });
  list.addEventListener('change', e => { const c = e.target.closest('[data-i]'), k = e.target.dataset.k; if (c && k) { batch[Number(c.dataset.i)][k] = e.target.value; upd(); } });
  import('./dom-ai.js').then(async A => { if (await A.ai() && el.isConnected) { el.querySelector('[data-ai]').hidden = false; el.querySelector('[data-aiinfo]').hidden = false; } }).catch(() => {});
  el.querySelector('[data-ai]').onclick = async e => {
    const btn = e.currentTarget, A = await import('./dom-ai.js'); btn.disabled = true; btn.textContent = 'AI myśli…';
    try {
      const prev = []; for (const b of batch) { let p = null; if (/^image\//.test(b.file.type)) { try { const { decodeImg, toJpeg } = await import('./wspolne.js'); const im = await decodeImg(b.file); p = await toJpeg(im, 512, 0.7); im.close?.(); } catch {} } prev.push(p); }
      const r = await A.fileNames(batch.map((b, i) => ({name: b.name, date: b.date, preview: prev[i]})), FTYPES);
      for (const f of r.files) if (batch[f.i]) { batch[f.i].type = f.type; if (f.desc) batch[f.i].desc = slug(f.desc); batch[f.i].unsure = r.unsure.includes(f.i); }
      fill(); toast('Propozycje AI są w polach. Popraw, zanim zapiszesz.');
    } catch (er) { toast(A.aiWhy(er), {bad: true}); } finally { btn.disabled = false; btn.textContent = '✨ Podpowiedz nazwy (AI)'; }
  };
  el.querySelector('[data-save]').onclick = async e => {
    const btn = e.currentTarget, dl = await use('downloads'); if (!dl) { toast('Zapisywanie plików nie działa w tym widoku. Użyj Skrótu z instrukcji.', {bad: true}); return; }
    const nn = names(); btn.disabled = true; let ok = 0;
    for (let i = 0; i < batch.length; i++) { btn.textContent = `Zapisuję ${i + 1}/${batch.length}…`; try { await dl.save({filename: nn[i], data: new Uint8Array(await batch[i].file.arrayBuffer())}); ok++; } catch (er) { if (er?.code === 'declined') continue; if (er?.code === 'host_unavailable') { toast('Ta aplikacja nie zapisuje plików. Użyj Skrótu z instrukcji.', {bad: true}); break; } } }
    btn.disabled = false; btn.textContent = '💾 Zapisz kopie';
    if (ok) { closeSheet(); batch = []; success(`Zapisano ${ok} ${plural(ok, 'kopię', 'kopie', 'kopii')} z nowymi nazwami`); }
  };
}

/* --- Kontakty: tylko w pamięci tej strony --- */
function vContacts() {
  if (!contacts) return `<div class="dom-card info"><b>🔒 Kontakty zostają w telefonie</b><span class="dom-mini">Plik czytam tylko na tym telefonie. Nie zapisuję go w bazie i nie wysyłam do AI. Po wyjściu z zakładki wszystko znika.</span></div>
    <div class="dom-card"><b>1. Eksport kontaktów do pliku</b><ol class="dom-mini" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px"><li>Otwórz Kontakty (albo Telefon › Kontakty).</li><li>Stuknij „Listy” (Lists) w lewym górnym rogu.</li><li>Przytrzymaj „Wszystkie kontakty” (All Contacts) › „Eksportuj” (Export).</li><li>Wybierz pola (możesz wszystkie) › zatwierdź › „Zachowaj w Plikach” (Save to Files).</li></ol>
      <span class="dom-mini">Ten plik to Twój oryginał. Nie kasuj go, dopóki wszystko nie będzie gotowe.</span></div>
    <div class="dom-card ok"><b>2. Sprawdzenie</b><span class="dom-mini">Szukam duplikatów (ta sama nazwa albo numer), pustych wpisów i numerów bez +48. Każdą zmianę zatwierdzasz sam.</span><button type="button" class="dom-btn pri" data-ta="vcf">📂 Wybierz plik .vcf</button></div>`;
  const ch = contacts.changes, on = ch.filter(c => c.on).length, grp = (k, title, note) => { const l = ch.filter(c => c.kind === k); return `<div class="dom-card"><div class="dom-r1"><b>${title} (${l.length})</b>${l.length ? `<button type="button" class="dom-btn sm" data-call="${k}">Zaznacz wszystkie</button>` : ''}</div>${note ? `<span class="dom-mini">${note}</span>` : ''}${l.length ? l.map(c => `<label class="dom-tglrow"><span style="word-break:break-word">${esc(c.text)}</span><button type="button" class="dom-tgl" role="switch" data-ch="${c.id}" aria-checked="${c.on}" aria-label="Zatwierdź zmianę"></button></label>`).join('') : '<span class="dom-mini">Nic do poprawy.</span>'}</div>`; };
  return `<div class="dom-card info"><b>${esc(contacts.file)}</b><span class="dom-mini">${contacts.cards.length} ${plural(contacts.cards.length, 'kontakt', 'kontakty', 'kontaktów')} · zatwierdzone zmiany: ${on}. Dane są tylko w pamięci tej strony.</span></div>
    ${grp('merge', '👯 Duplikaty', 'Połączę numery i e-maile w jeden wpis (pierwszy na liście).')}${grp('plus48', '🇵🇱 Numery bez +48', '')}${grp('empty', '🫥 Puste wpisy', 'Bez numeru, e-maila i adresu. Zatwierdzone usunę z nowego pliku.')}
    <div class="dom-card warn"><b>Zanim cokolwiek zaimportujesz</b><span class="dom-mini">Zachowaj plik z oryginałem. Import pliku .vcf do iPhone'a dodaje kontakty obok obecnych, nie podmienia ich: bez wcześniejszego usunięcia starych powstaną nowe duplikaty. Najbezpieczniej poprawić wpisy ręcznie według listy zmian.</span>
      <div class="dom-g2"><button type="button" class="dom-btn" data-cx="list"${on ? '' : ' disabled'}>📋 Lista zmian</button><button type="button" class="dom-btn pri" data-cx="vcf"${on ? '' : ' disabled'}>💾 Nowy plik .vcf</button></div>
      <button type="button" class="dom-btn sm" data-cx="clear">Zamknij plik (wyczyść z pamięci)</button></div>`;
}
async function pickVcf() {
  const [f] = await pickFiles({accept: '.vcf,text/vcard,text/x-vcard'}); if (!f) return;
  try { const text = await f.text(), cards = parseVcf(text); if (!cards.length) { toast('W pliku nie ma kontaktów (.vcf).', {bad: true}); return; }
    contacts = {file: f.name, cards, changes: analyze(cards)}; view = 'kontakty'; draw(); }
  catch { toast('Nie udało się odczytać pliku.', {bad: true}); }
}
async function contactClick(t) {
  {
    if (!contacts) return;
    if (t.dataset.ch) { const c = contacts.changes[Number(t.dataset.ch)]; c.on = !c.on; draw(); return; }
    if (t.dataset.call) { const l = contacts.changes.filter(c => c.kind === t.dataset.call), all = l.every(c => c.on); l.forEach(c => { c.on = !all; }); draw(); return; }
    const k = t.dataset.cx;
    if (k === 'clear') { contacts = null; draw(); toast('Plik wyczyszczony z pamięci.'); return; }
    const done = contacts.changes.filter(c => c.on), txt = `Zmiany w kontaktach (${today()}):\n` + done.map(c => '• ' + c.text).join('\n');
    if (k === 'list') { try { await navigator.clipboard.writeText(txt); toast('Lista zmian skopiowana.'); } catch { const dl = await use('downloads'); if (dl) { try { await dl.save({filename: `kontakty-zmiany-${today()}.txt`, data: txt}); toast('Zapisano listę zmian.'); } catch {} } else toast('Nie udało się skopiować.', {bad: true}); } return; }
    if (k === 'vcf') { const dl = await use('downloads'); if (!dl) { toast('Zapisywanie plików nie działa w tym widoku.', {bad: true}); return; }
      const out = applyChanges(contacts.cards, contacts.changes);
      try { await dl.save({filename: `kontakty-poprawione-${today()}.vcf`, data: toVcf(out)}); toast(`Zapisano nowy plik: ${out.length} ${plural(out.length, 'kontakt', 'kontakty', 'kontaktów')}. Oryginał zostaw bez zmian.`); } catch (er) { if (er?.code !== 'declined') toast('Nie udało się zapisać.', {bad: true}); } }
  }
}

/* --- Uprawnienia raz na kwartał --- */
function vPerms() {
  const p = perm(), done = p.done || {}, n = PH_PERMS.filter(([k]) => done[k]).length, next = p.lastReview ? addDays(p.lastReview, PERM_DAYS) : null;
  return `<div class="dom-card ${next && next > today() ? 'ok' : 'warn'}"><b>🔐 Przegląd raz na kwartał</b><span class="dom-mini">${p.lastReview ? `Ostatni przegląd ${esc(fmtD(p.lastReview))}, następny ok. ${esc(fmtD(next))}.` : 'Jeszcze nie było przeglądu.'} Teraz: ${n}/${PH_PERMS.length}.</span></div>
    ${PH_PERMS.map(([k, ic, name, where, tip]) => `<div class="dom-card"><label class="dom-tglrow"><b>${ic} ${esc(name)}</b><button type="button" class="dom-tgl" role="switch" data-pk="${k}" aria-checked="${!!done[k]}" aria-label="Sprawdzone: ${esc(name)}"></button></label><span class="dom-mini"><b>Gdzie:</b> ${esc(where)}</span><span class="dom-mini"><b>Zwykle:</b> ${esc(tip)}</span></div>`).join('')}
    <button type="button" class="dom-btn pri" data-ta="permdone">✅ Zakończ przegląd</button>`;
}
async function finishPerm() { try { await setDoc(W() + '-uprawnienia', {kind: 'perm', who: W(), lastReview: today(), done: null, snoozeUntil: null}); success('Przegląd zapisany. Następny za kwartał'); } catch { toast('Nie udało się zapisać.', {bad: true}); } }
async function togglePerm(k) { const d = {...(perm().done || {})}; d[k] = !d[k]; try { await setDoc(W() + '-uprawnienia', {kind: 'perm', who: W(), done: d}); } catch { toast('Nie udało się zapisać.', {bad: true}); } }

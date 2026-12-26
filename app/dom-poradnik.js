/* „Dom” › 🗓️ Zapasy › Poradnik: karty Siri i Skrótów (lampy MiLight), Wi-Fi dla gości, instrukcja dla opiekuna kotów.
   Aplikacja niczym nie steruje, tylko przechowuje instrukcje.

   dom_cards/wifi:    type 'wifi', ssid, pass (hasło żyje TYLKO w bazie), enc ('WPA'|'WEP'|'nopass'), hidden (sieć ukryta)
   dom_cards/opiekun: type 'sitter', from, to (RRRR-MM-DD), food (gdzie karma), litter (kuweta), water, play, habits, avoid,
                      phoneUs, vetName, phoneVet, clinic (najbliższa całodobowa lecznica: nazwa, adres, telefon), keys, alarm,
                      withWifi (dołącz Wi-Fi), withAlarm (dołącz kod alarmu), extra
   dom_cards/{id}:    type 'scene', icon, title, when (kiedy), steps (krok w linii), siri (komenda)
   Kod QR Wi-Fi powstaje w telefonie (qr.js), nic nie idzie do zewnętrznej usługi. Telefony, adresy i kody są tylko w bazie. */
import {esc, live, one, add, patch, remove, toast, success, sheet, closeSheet, empty, fmtD, today, addDays, daysBetween, use, loadScript, getDb, plural, parseYmd} from './wspolne.js';
import {makePdf} from './dom-pudla.js';

export const TRIP = '2027-02-11';                       // nasz wyjazd: instrukcja ma być gotowa wcześniej
const DOW = ['niedz.', 'pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.'];
export const SCENES = [
  {icon: '🗣️', title: 'Jak zrobić komendę dla Siri', when: 'Raz, na początek', steps: 'Otwórz aplikację Skróty\nStuknij ＋ (nowy skrót)\nStuknij „Dodaj czynność” i wybierz, co ma się stać\nNazwij skrót, np. „Wieczór”\nGotowe: powiedz „Hej Siri, Wieczór”', siri: 'Hej Siri, <nazwa skrótu>'},
  {icon: '💡', title: 'Lampy MiLight: co sprawdzić', when: 'Zanim zrobisz skróty do lamp', steps: 'Lampy MiLight działają z pilota radiowego\nTelefonem steruje się nimi tylko przez mostek Wi-Fi MiLight i jego aplikację\nSprawdź, czy macie mostek i czy jego aplikacja pokazuje czynności w Skrótach\nJeśli nie: zostaje pilot, a Siri tych lamp nie włączy', siri: ''},
  {icon: '🎬', title: 'Wieczór filmowy', when: 'Wieczorem przed filmem', steps: 'LED: przyciemnij do ok. 20%\nBarwa ciepła\n(dopisz, które przyciski pilota albo czynności w aplikacji)', siri: 'Hej Siri, Wieczór'},
  {icon: '🚪', title: 'Wychodzę z domu', when: 'Przy wyjściu', steps: 'LED: wyłącz wszystkie strefy\nSprawdź okna i wodę kotów', siri: 'Hej Siri, Wychodzę'},
  {icon: '⏰', title: 'Przypomnienie głosem', when: 'Gdy coś trzeba zrobić później', steps: 'Powiedz Siri, co i kiedy\nPrzypomnienie pojawi się w aplikacji Przypomnienia\nListę z „Na dziś” możesz tam wkleić', siri: 'Hej Siri, przypomnij mi jutro o 18 zamówić karmę'}
];
const S_FIELDS = [['food', 'Gdzie jest karma i miski', 'Karma i miski'], ['litter', 'Kuweta: gdzie, jak sprzątać, gdzie żwirek', 'Kuweta'], ['water', 'Woda: miski, fontanna', 'Woda'], ['play', 'Zabawa: zabawki, ile czasu', 'Zabawa'], ['habits', 'Zwyczaje Bailey i Ivo', 'Zwyczaje'], ['avoid', 'Czego unikać (np. otwarte okna, sznurki, rośliny)', 'Czego unikać'], ['keys', 'Klucze (gdzie, jak oddać)', 'Klucze'], ['extra', 'Inne', 'Inne']];
const REQUIRED = [['food', 'gdzie karma'], ['litter', 'kuweta'], ['phoneUs', 'telefon do nas'], ['phoneVet', 'telefon do weterynarza'], ['clinic', 'całodobowa lecznica'], ['from', 'daty']];

const sitter = () => ({from: TRIP, ...(one('dom_cards', 'opiekun') || {})});
const wifi = () => one('dom_cards', 'wifi') || {};
const scenes = () => live('dom_cards').filter(c => c.type === 'scene').sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
export const missing = s => REQUIRED.filter(([k]) => !String(s[k] ?? '').trim()).map(x => x[1]);
async function setCard(id, data) { const db = await getDb(); if (!db) throw {code: 'nodb'}; const r = db.collection('dom_cards').doc(id); const ex = one('dom_cards', id) || (await r.get()).exists; if (ex) await patch('dom_cards', id, data); else await add('dom_cards', data, id); }

/* Na dziś: od 3 tygodni przed wyjazdem, jeśli instrukcja jest niepełna */
export function tasks(d = today()) {
  const s = sitter(), m = missing(s), start = s.from || TRIP;
  if (!m.length || d > start || daysBetween(d, start) > 21 || (s.snoozeUntil && s.snoozeUntil > d)) return [];
  return [{id: 'sitter', icon: '🐾', text: `Instrukcja dla opiekuna kotów na ${fmtD(start)}: brakuje ${m.join(', ')}.`, act: 'Uzupełnij', run: () => sitterSheet(), snooze: () => setCard('opiekun', {snoozeUntil: addDays(d, 3)}).then(() => toast('Przypomnę za 3 dni.'))}];
}
export function search(q) {
  const n = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
  const w = n(q).split(/\s+/).filter(Boolean), hit = (...f) => w.length && w.every(x => n(f.join(' ')).includes(x));
  return [
    ...scenes().filter(c => hit(c.title, c.steps, c.siri)).map(c => ({icon: c.icon || '🗣️', title: c.title, sub: c.siri || 'karta w Poradniku', open: () => sceneSheet(c)})),
    ...(hit('wifi wi-fi siec gosc haslo', wifi().ssid) ? [{icon: '📶', title: 'Wi-Fi dla gości', sub: wifi().ssid || 'uzupełnij', open: () => wifiSheet()}] : []),
    ...(hit('opiekun koty kotow bailey ivo instrukcja karmienie') ? [{icon: '🐾', title: 'Instrukcja dla opiekuna kotów', sub: 'Poradnik', open: () => sitterSheet()}] : [])
  ];
}

/* ---------- widok ---------- */
export function view() {
  const s = sitter(), m = missing(s), w = wifi(), sc = scenes();
  return `<div class="dom-card${m.length ? ' warn' : ' ok'}"><b>🐾 Instrukcja dla opiekuna kotów</b>
      <span class="dom-mini">${s.from ? `Na ${esc(fmtD(s.from))}${s.to ? '–' + esc(fmtD(s.to)) : ''}. ` : ''}${m.length ? `Brakuje: ${esc(m.join(', '))}.` : 'Gotowa. Udostępnij ją jako obraz, PDF z listą na każdy dzień albo tekst.'}</span>
      <div class="dom-g2"><button type="button" class="dom-btn" data-pa="sitter">${m.length ? 'Uzupełnij' : 'Edytuj'}</button><button type="button" class="dom-btn pri" data-pa="share">Udostępnij</button></div></div>
    <div class="dom-card"><b>📶 Wi-Fi dla gości</b><span class="dom-mini">${w.ssid ? `Sieć „${esc(w.ssid)}”. Kod QR powstaje w telefonie: gość skanuje aparatem i jest połączony.` : 'Wpisz nazwę sieci i hasło. Hasło zostaje tylko w bazie aplikacji.'}</span><button type="button" class="dom-btn" data-pa="wifi">${w.ssid ? 'Pokaż kod QR' : 'Ustaw'}</button></div>
    <div class="dom-h2">Siri, Skróty i lampy</div>
    ${sc.length ? `<div class="dom-card">${sc.map(c => `<button type="button" class="dom-row" data-scene="${esc(c.id)}" style="text-align:left;width:100%"><span style="font-size:22px">${esc(c.icon || '🗣️')}</span><span class="t"><b>${esc(c.title)}</b><span class="dom-mini">${esc(c.siri ? '„' + c.siri + '”' : c.when || '')}</span></span></button>`).join('')}</div>`
      : `<div class="dom-card">${empty('Brak kart', 'Karty to ściągawki: scenariusz, kroki i komenda dla Siri. Aplikacja niczym nie steruje.', 'lupa')}<button type="button" class="dom-btn pri" data-pa="seed">Dodaj przykładowe karty (MiLight, Siri)</button></div>`}`;
}
export function fab() { sceneSheet(); }
export function click(e, host) {
  const t = e.target.closest('[data-pa],[data-scene]'); if (!t || !host?.contains(t)) return false;
  const a = t.dataset.pa;
  if (t.dataset.scene) sceneSheet(one('dom_cards', t.dataset.scene));
  else if (a === 'sitter') sitterSheet();
  else if (a === 'share') shareSheet();
  else if (a === 'wifi') wifiSheet();
  else if (a === 'seed') (async () => { for (const c of SCENES) await add('dom_cards', {type: 'scene', ...c}); success('Dodano karty'); })().catch(() => toast('Nie udało się dodać.', {bad: true}));
  return true;
}

const fld = (label, inner) => `<label class="dom-fld"><span>${label}</span>${inner}</label>`;
const inp = (f, v, extra = '') => `<input data-f="${f}" value="${esc(v ?? '')}" ${extra}>`;
const ta = (f, v, rows = 2, ph = '') => `<textarea data-f="${f}" rows="${rows}" placeholder="${esc(ph)}">${esc(v ?? '')}</textarea>`;
const val = (el, f) => el.querySelector(`[data-f="${f}"]`)?.value.trim() ?? '';
const tgl = (k, on, l) => `<div class="dom-tglrow"><span>${l}</span><button type="button" class="dom-tgl" role="switch" data-tg="${k}" aria-checked="${!!on}" aria-label="${esc(l)}"></button></div>`;

/* ---------- karta Siri / scenariusz ---------- */
function sceneSheet(c) {
  const n = !c; c = c || {icon: '💡'};
  const el = sheet({title: n ? 'Nowa karta' : c.title, body: `
    <div class="dom-g2">${fld('Ikona', inp('icon', c.icon, 'maxlength="4"'))}${fld('Kiedy', inp('when', c.when))}</div>
    ${fld('Nazwa', inp('title', c.title, 'placeholder="np. Pobudka" autocomplete="off"'))}
    ${fld('Kroki (każdy w nowej linii)', ta('steps', c.steps, 5))}
    ${fld('Komenda dla Siri', inp('siri', c.siri, 'placeholder="Hej Siri, …"'))}
    ${n ? '' : '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń</button>'}`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-del]')) { closeSheet(); remove('dom_cards', c.id, 'Usunięto kartę'); return; }
    if (!e.target.closest('[data-ok]')) return;
    const next = {type: 'scene', icon: val(el, 'icon') || '💡', title: val(el, 'title'), when: val(el, 'when'), steps: val(el, 'steps'), siri: val(el, 'siri')};
    if (!next.title) { toast('Wpisz nazwę.', {bad: true}); return; }
    try { if (n) await add('dom_cards', next); else await patch('dom_cards', c.id, next); closeSheet(); success('Zapisano kartę'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

/* ---------- Wi-Fi dla gości ---------- */
export const wifiEsc = s => String(s ?? '').replace(/([\\;,:"])/g, '\\$1');
export const wifiString = w => `WIFI:T:${w.enc === 'nopass' ? 'nopass' : w.enc || 'WPA'};S:${wifiEsc(w.ssid)};${w.enc === 'nopass' ? '' : `P:${wifiEsc(w.pass)};`}${w.hidden ? 'H:true;' : ''};`;
async function qrCanvas(text, px = 640) {
  await loadScript('qr.js');
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), cell = Math.floor(px / (n + 8)), size = cell * (n + 8), c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + 4) * cell, (r + 4) * cell, cell, cell);
  return c;
}
function wifiSheet() {
  const w = {enc: 'WPA', ...wifi()};
  let show = false;
  const el = sheet({title: '📶 Wi-Fi dla gości', body: `
    <div data-qr style="display:flex;justify-content:center;min-height:40px"></div>
    ${fld('Nazwa sieci', inp('ssid', w.ssid, 'autocomplete="off" autocapitalize="off"'))}
    <label class="dom-fld"><span>Hasło</span><div style="display:flex;gap:6px"><input data-f="pass" type="password" value="${esc(w.pass ?? '')}" autocomplete="off" autocapitalize="off" style="flex:1"><button type="button" class="dom-btn sm" data-show>Pokaż</button></div></label>
    <div class="dom-fld"><span>Zabezpieczenie</span><div class="dom-seg" role="group">${[['WPA', 'WPA/WPA2/WPA3'], ['WEP', 'WEP'], ['nopass', 'Bez hasła']].map(([k, l]) => `<button type="button" data-enc="${k}" aria-pressed="${w.enc === k}">${l}</button>`).join('')}</div></div>
    ${tgl('hidden', w.hidden, 'Sieć ukryta')}
    <span class="dom-mini">Hasło jest zapisane tylko w bazie tej aplikacji (widzicie je oboje), nigdy w kodzie strony. Kod QR rysuje telefon.</span>`,
    foot: `<button type="button" class="dom-btn" data-png>Zapisz obraz</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const cur = () => ({ssid: val(el, 'ssid'), pass: el.querySelector('[data-f=pass]').value, enc: w.enc, hidden: !!w.hidden});
  const draw = async () => { const c = cur(), box = el.querySelector('[data-qr]'); if (!c.ssid) { box.innerHTML = '<span class="dom-mini">Wpisz nazwę sieci, a pokażę kod QR.</span>'; return; } try { const cv = await qrCanvas(wifiString(c)); cv.style.cssText = 'width:220px;height:220px;border-radius:12px'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Kod QR do Wi-Fi'); box.replaceChildren(cv); } catch { box.innerHTML = '<span class="dom-mini">Nie udało się narysować kodu.</span>'; } };
  draw();
  el.addEventListener('input', () => { clearTimeout(el._t); el._t = setTimeout(draw, 250); });
  el.addEventListener('click', async e => {
    const en = e.target.closest('[data-enc]'); if (en) { w.enc = en.dataset.enc; el.querySelectorAll('[data-enc]').forEach(b => b.setAttribute('aria-pressed', b === en)); draw(); return; }
    if (e.target.closest('[data-tg=hidden]')) { w.hidden = !w.hidden; e.target.closest('[data-tg]').setAttribute('aria-checked', w.hidden); draw(); return; }
    if (e.target.closest('[data-show]')) { show = !show; el.querySelector('[data-f=pass]').type = show ? 'text' : 'password'; e.target.closest('[data-show]').textContent = show ? 'Ukryj' : 'Pokaż'; return; }
    if (e.target.closest('[data-png]')) { const c = cur(); if (!c.ssid) { toast('Wpisz nazwę sieci.', {bad: true}); return; } return savePng(await wifiCard(c), 'wifi-dla-gosci.png'); }
    if (!e.target.closest('[data-ok]')) return;
    const c = cur(); if (!c.ssid) { toast('Wpisz nazwę sieci.', {bad: true}); return; }
    try { await setCard('wifi', {type: 'wifi', ...c}); closeSheet(); success('Zapisano Wi-Fi'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}
async function wifiCard(w) {
  const qr = await qrCanvas(wifiString(w), 900), W = 1200, H = 1500, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#111827'; g.textAlign = 'center';
  try { await document.fonts?.load('800 60px Nunito'); } catch {}
  g.font = '800 72px Nunito, Arial, sans-serif'; g.fillText('Wi-Fi dla gości', W / 2, 130);
  g.drawImage(qr, (W - qr.width) / 2, 190);
  g.font = '700 48px Nunito, Arial, sans-serif'; g.fillText('Sieć: ' + w.ssid, W / 2, 190 + qr.height + 90);
  if (w.enc !== 'nopass' && w.pass) g.fillText('Hasło: ' + w.pass, W / 2, 190 + qr.height + 160);
  g.fillStyle = '#4b5563'; g.font = '600 34px Nunito, Arial, sans-serif'; g.fillText('Zeskanuj aparatem telefonu', W / 2, H - 60);
  return c;
}
async function savePng(canvas, filename) {
  const dl = await use('downloads'); if (!dl) { toast('Zapisywanie plików nie działa w tym widoku.', {bad: true}); return; }
  const b = await new Promise(r => canvas.toBlob(r, 'image/png'));
  try { await dl.save({filename, data: new Uint8Array(await b.arrayBuffer())}); toast('Zapisano obraz.'); }
  catch (e) { toast(e?.code === 'declined' ? 'Nie zapisano pliku.' : 'Nie udało się zapisać obrazu.', {bad: e?.code !== 'declined'}); }
}

/* ---------- instrukcja dla opiekuna ---------- */
/* pre {from, to}: daty z karty wyjazdu w Planach (zapisują się dopiero po „Zapisz”) */
export function sitterSheet(pre) {
  const s = {...sitter(), ...(pre?.from ? {from: pre.from, to: pre.to || pre.from} : {})};
  const el = sheet({title: '🐾 Opiekun kotów', body: `
    <div class="dom-g2">${fld('Od', inp('from', s.from, 'type="date"'))}${fld('Do', inp('to', s.to, 'type="date"'))}</div>
    <div class="dom-card info"><span class="dom-mini">Porcje i pory biorę z karty karmy (Zapasy). Tu wpisz resztę. Telefony i kody zostają w bazie; do opiekuna trafiają tylko w udostępnionym obrazie albo tekście.</span></div>
    ${S_FIELDS.map(([k, l]) => fld(l, ta(k, s[k]))).join('')}
    <div class="dom-g2">${fld('Telefon do nas', inp('phoneUs', s.phoneUs, 'type="tel" inputmode="tel"'))}${fld('Weterynarz (nazwa)', inp('vetName', s.vetName))}</div>
    ${fld('Telefon do weterynarza', inp('phoneVet', s.phoneVet, 'type="tel" inputmode="tel"'))}
    ${fld('Najbliższa całodobowa lecznica (nazwa, adres, telefon)', ta('clinic', s.clinic, 2, 'sprawdź w internecie i wpisz'))}
    ${fld('Alarm (kod tylko, jeśli opiekun ma go znać)', inp('alarm', s.alarm, 'autocomplete="off"'))}
    ${tgl('withAlarm', s.withAlarm, 'Dołącz kod alarmu')}
    ${tgl('withWifi', s.withWifi, 'Dołącz hasło do Wi-Fi')}`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const tg = {withWifi: !!s.withWifi, withAlarm: !!s.withAlarm};
  el.addEventListener('click', async e => {
    const t = e.target.closest('[data-tg]'); if (t) { tg[t.dataset.tg] = !tg[t.dataset.tg]; t.setAttribute('aria-checked', tg[t.dataset.tg]); return; }
    if (!e.target.closest('[data-ok]')) return;
    const next = {type: 'sitter', ...tg}; for (const k of ['from', 'to', 'phoneUs', 'vetName', 'phoneVet', 'clinic', 'alarm', ...S_FIELDS.map(f => f[0])]) next[k] = val(el, k);
    if (next.to && next.from && next.to < next.from) { toast('Data „do” jest przed „od”.', {bad: true}); return; }
    const old = one('dom_cards', 'opiekun') || {}; const ch = Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v ?? '') !== JSON.stringify(old[k] ?? '')));
    try { if (Object.keys(ch).length) await setCard('opiekun', ch); closeSheet(); success('Zapisano instrukcję'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}
/* porcje z kart karmy */
export async function feeding() {
  const Z = await import('./dom-zapasy.js'), [wet, dry] = Z.foods();
  const lines = [];
  if (wet.perMealG) lines.push(`Mokra: ${wet.meals || 3} razy dziennie (${(wet.times || []).join(', ') || 'rano, po południu, wieczorem'}), ${wet.perMealG} g dla każdego kota${wet.cats ? ` (${wet.cats} koty)` : ''}. Puszka ${wet.canG || 400} g: resztę przykryj i trzymaj w lodówce.`);
  else lines.push(`Mokra: ${wet.meals || 3} razy dziennie (${(wet.times || []).join(', ') || 'rano, po południu, wieczorem'}). Porcję dopiszemy.`);
  lines.push(dry.perDayG ? `Sucha: ${dry.perDayG} g dziennie dla każdego kota, do miski.` : 'Sucha: porcję dopiszemy.');
  return {lines, wet, dry};
}
export async function sitterText(s = sitter()) {
  const f = await feeding(), w = wifi(), L = [];
  L.push('Bailey i Ivo: instrukcja dla opiekuna', s.from ? `Termin: ${fmtD(s.from)}${s.to ? ' – ' + fmtD(s.to) : ''}` : '', '');
  L.push('KARMIENIE', ...f.lines, '');
  for (const [k, , h] of S_FIELDS) if (s[k]) L.push(h.toUpperCase(), s[k], '');
  L.push('TELEFONY', s.phoneUs ? `Do nas: ${s.phoneUs}` : '', s.phoneVet ? `Weterynarz${s.vetName ? ' (' + s.vetName + ')' : ''}: ${s.phoneVet}` : '', s.clinic ? `Całodobowa lecznica: ${s.clinic}` : '', 'Nagły wypadek: 112', '');
  if (s.withAlarm && s.alarm) L.push('ALARM', s.alarm, '');
  if (s.withWifi && w.ssid) L.push('WI-FI', `Sieć: ${w.ssid}`, w.enc !== 'nopass' && w.pass ? `Hasło: ${w.pass}` : '', '');
  return L.filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n').trim();
}
export function days(s) { const out = []; if (!s.from) return out; const to = s.to && s.to >= s.from ? s.to : s.from; for (let d = s.from; d <= to && out.length < 62; d = addDays(d, 1)) out.push(d); return out; }
function shareSheet() {
  const s = sitter(), m = missing(s);
  const el = sheet({title: 'Udostępnij instrukcję', body: `
    ${m.length ? `<div class="dom-card warn"><span class="dom-mini">Brakuje jeszcze: ${esc(m.join(', '))}. Możesz udostępnić mimo to.</span></div>` : ''}
    <span class="dom-mini">Opiekun nie ma dostępu do aplikacji, więc dostaje obraz, PDF albo tekst. ${s.withWifi ? 'Hasło do Wi-Fi jest dołączone.' : 'Hasła do Wi-Fi nie dołączam (włączysz w edycji).'} ${s.withAlarm && s.alarm ? 'Kod alarmu jest dołączony.' : ''}</span>
    <div style="display:flex;flex-direction:column;gap:8px">
      <button type="button" class="dom-btn pri" data-sh="pdf">📄 PDF: instrukcja + lista na każdy dzień${days(s).length ? ` (${days(s).length} ${plural(days(s).length, 'dzień', 'dni', 'dni')})` : ''}</button>
      <button type="button" class="dom-btn" data-sh="png">🖼️ Obraz z instrukcją</button>
      <button type="button" class="dom-btn" data-sh="txt">📋 Kopiuj tekst</button></div>
    <pre data-prev class="dom-card" style="white-space:pre-wrap;font:inherit;font-size:13px;max-height:260px;overflow:auto;margin:0"></pre>`});
  sitterText(s).then(t => { const p = el.querySelector('[data-prev]'); if (p) p.textContent = t; });
  el.addEventListener('click', async e => {
    const k = e.target.closest('[data-sh]')?.dataset.sh; if (!k) return;
    const b = e.target.closest('[data-sh]'), old = b.textContent; b.disabled = true; b.textContent = 'Przygotowuję…';
    try {
      if (k === 'txt') { await navigator.clipboard.writeText(await sitterText(s)); toast('Skopiowane. Wklej w wiadomości do opiekuna.'); }
      else {
        const pages = await sitterPages(s);
        if (k === 'png') await savePng(pages[0], `opiekun-kotow-${s.from || today()}.png`);
        else { const dl = await use('downloads'); if (!dl) { toast('Zapisywanie plików nie działa w tym widoku. Użyj „Kopiuj tekst”.', {bad: true}); return; }
          const jp = []; for (const c of pages) { const j = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); jp.push({w: c.width, h: c.height, bytes: new Uint8Array(await j.arrayBuffer())}); }
          await dl.save({filename: `opiekun-kotow-${s.from || today()}.pdf`, data: makePdf(jp)}); toast('Zapisano PDF.'); }
      }
    } catch (er) { toast(er?.code === 'declined' ? 'Nie zapisano pliku.' : 'Nie udało się.', {bad: er?.code !== 'declined'}); }
    finally { b.disabled = false; b.textContent = old; }
  });
}
/* strony A4 (200 dpi): 1) instrukcja, 2+) lista do odhaczania na każdy dzień */
const MM = 200 / 25.4, PW = Math.round(210 * MM), PH = Math.round(297 * MM);
function page() { const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH); g.fillStyle = '#111827'; return [c, g]; }
function wrapText(g, t, w) { const out = []; for (const para of String(t).split('\n')) { let line = ''; for (const word of para.split(/\s+/)) { const x = line ? line + ' ' + word : word; if (g.measureText(x).width > w && line) { out.push(line); line = word; } else line = x; } out.push(line); } return out; }
export async function sitterPages(s = sitter()) {
  try { await document.fonts?.load('800 40px Nunito'); await document.fonts?.load('600 30px Nunito'); } catch {}
  const text = await sitterText(s), pages = [], M = 16 * MM, W = PW - 2 * M;
  let [c, g] = page(); pages.push(c); let y = M + 10 * MM;
  g.font = `800 ${9 * MM}px Nunito, Arial, sans-serif`; g.fillText('Bailey i Ivo 🐾', M, y); y += 6 * MM;
  const lines = text.split('\n').slice(1);
  for (const raw of lines) {
    const head = raw && raw === raw.toUpperCase() && /[A-ZĄĆĘŁŃÓŚŹŻ]/.test(raw);
    g.font = head ? `800 ${4.6 * MM}px Nunito, Arial, sans-serif` : `600 ${4.2 * MM}px Nunito, Arial, sans-serif`;
    if (head) y += 3 * MM;
    for (const l of raw ? wrapText(g, raw, W) : ['']) { if (y > PH - M) { [c, g] = page(); pages.push(c); y = M + 6 * MM; g.font = head ? `800 ${4.6 * MM}px Nunito, Arial, sans-serif` : `600 ${4.2 * MM}px Nunito, Arial, sans-serif`; } y += (raw ? 6 : 2.5) * MM; g.fillStyle = head ? '#7c3aed' : '#111827'; g.fillText(l, M, y); }
  }
  /* lista na każdy dzień */
  const ds = days(s), f = await feeding(), meals = Math.min(4, f.wet.meals || 3), times = (f.wet.times || []).slice(0, meals);
  const cols = [...Array.from({length: meals}, (_, i) => times[i] ? 'Mokra: ' + times[i] : `Mokra ${i + 1}`), 'Sucha', 'Woda', 'Kuweta', 'Zabawa'];
  const rowH = 13 * MM, first = 30 * MM, perPage = Math.floor((PH - M - first - M) / rowH);
  for (let i = 0; i < ds.length; i += perPage) {
    [c, g] = page(); pages.push(c);
    g.font = `800 ${7 * MM}px Nunito, Arial, sans-serif`; g.fillText('Lista na każdy dzień', M, M + 8 * MM);
    g.font = `600 ${3.6 * MM}px Nunito, Arial, sans-serif`; g.fillStyle = '#4b5563'; g.fillText('Odhaczaj po zrobieniu. Bailey i Ivo dziękują!', M, M + 15 * MM);
    const dw = 34 * MM, cw = (W - dw) / cols.length, top = M + first - 9 * MM;
    g.fillStyle = '#111827'; g.font = `800 ${3.4 * MM}px Nunito, Arial, sans-serif`; g.textAlign = 'center';
    cols.forEach((h, k) => { const ls = wrapText(g, h.replace(': ', ' '), cw - 1 * MM); ls.slice(0, 2).forEach((l, j) => g.fillText(l, M + dw + k * cw + cw / 2, top + j * 4 * MM)); }); g.textAlign = 'left';
    ds.slice(i, i + perPage).forEach((d, r) => {
      const y0 = M + first + r * rowH; g.strokeStyle = '#d1d5db'; g.lineWidth = 2; g.beginPath(); g.moveTo(M, y0); g.lineTo(PW - M, y0); g.stroke();
      g.fillStyle = '#111827'; g.font = `800 ${4.2 * MM}px Nunito, Arial, sans-serif`; const dd = parseYmd(d); g.fillText(`${DOW[dd.getDay()]} ${dd.getDate()}.${String(dd.getMonth() + 1).padStart(2, '0')}`, M, y0 + 8.5 * MM);
      g.strokeStyle = '#111827'; g.lineWidth = 3; cols.forEach((_, k) => g.strokeRect(M + dw + k * cw + (cw - 7 * MM) / 2, y0 + 3 * MM, 7 * MM, 7 * MM));
    });
  }
  return pages;
}

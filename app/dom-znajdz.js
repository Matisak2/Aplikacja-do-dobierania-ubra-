/* „Dom” › 🏷️ Sprzedaż › 🔎 Znajdź: skąd brać rzeczy do sprzedania.
   Dawno nienoszone ubrania z Szafy, „Przejrzyj szafę” (Zostaje / Sprzedaj / Oddaj), obchód mieszkania z pytaniami (można przerwać i wrócić),
   lista rzeczy, o których się zapomina, kreator „sprzedać, oddać czy wyrzucić”, wycena półki ze zdjęcia (AI), ukryte w Szafie.

   dom_settings/main (nowe pola): walk {pokój: numer następnego pytania}, found {klucz: 'none'|'sale'}, reviewed {id ubrania: 'RRRR-MM-DD'}
   Szafę (items, worn) tylko czytamy; zmiany w items robi dom-szafa.js (forSale, saleId, soldHidden). */
import {esc, live, one, add, toast, sheet, closeSheet, success, settings, setSetting, today, daysBetween, fmtD, plural, blob, pickFiles} from './wspolne.js';
import {addItemSheet} from './dom-pudla.js';
import {sellFromSzafa, unhide} from './dom-szafa.js';

/* ---------- Szafa: dawno nienoszone (te same zasady co „Dawno nienoszone” w Szafie: 3 miesiące, liczone od miesiąca po dodaniu) ---------- */
const wornMap = () => { const m = new Map(); for (const w of live('worn')) for (const id of (w.items || [])) { const a = m.get(id) || []; a.push(w.date); m.set(id, a); } for (const a of m.values()) a.sort().reverse(); return m; };
export function unworn(d = today()) {
  const wm = wornMap(), all = live('worn').map(w => w.date).filter(Boolean).sort();
  const since = all[0] || null, enough = since && daysBetween(since, d) >= 90;
  const list = live('items').filter(i => !i.soldHidden && !i.forSale && !i.stored && !i.needsReview && i.createdAt && daysBetween(i.createdAt.slice(0, 10), d) >= 30)
    .filter(i => { const w = (wm.get(i.id) || []).filter(x => x <= d)[0]; return !w || daysBetween(w, d) >= 90; })
    .map(i => ({...i, last: (wm.get(i.id) || []).filter(x => x <= d)[0] || null}))
    .sort((a, b) => (a.last || '').localeCompare(b.last || ''));
  return {list: enough ? list : [], since, enough};
}
const szImg = i => i.assetId ? `<img src="${blob(i.thumbId || i.assetId)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:contain">` : '👕';

/* ---------- obchód mieszkania ---------- */
export const WALK = [
  ['przedpokoj', '🚪 Przedpokój', ['Szafka na buty: buty, których nikt nie założył w tym roku?', 'Wieszaki: kurtki i torby, które tylko wiszą?', 'Szuflada lub półka: klucze, smycze, parasole, rękawiczki bez pary?']],
  ['kuchnia', '🍳 Kuchnia', ['Górne szafki: sprzęty używane rzadziej niż raz w roku (blender, gofrownica, sokowirówka)?', 'Szafka z garnkami: dublujące się garnki, patelnie, formy do pieczenia?', 'Szuflada „na wszystko”: kable, ładowarki, instrukcje, gadżety?', 'Kubki, szklanki, pojemniki: zestawy, których nie używacie?']],
  ['salon', '🛋️ Salon', ['Półki: książki, gry planszowe, płyty, których już nie ruszacie?', 'Szafka RTV: stara elektronika, piloty, konsole, pady, kable?', 'Dekoracje: wazony, ramki, świeczniki, nietrafione prezenty?']],
  ['sypialnia', '🛏️ Sypialnia', ['Szafa: ubrania spoza Szafy w aplikacji (np. sportowe, okazjonalne)?', 'Pod łóżkiem: pudła, pościel, walizki, rzeczy „na kiedyś”?', 'Szafki nocne: biżuteria, zegarki, puste pudełka po nich?']],
  ['lazienka', '🛁 Łazienka', ['Szafka: kosmetyki nieotwarte albo nietrafione, puste flakony po perfumach?', 'Sprzęty: suszarki, prostownice, golarki, których nie używacie?']],
  ['biurko', '💻 Biurko i elektronika', ['Szuflady: stare telefony, słuchawki, pendrive’y, pudełka po telefonach i zegarkach?', 'Podręczniki, kursy, zeszyty, przybory, które już się nie przydadzą?', 'Końcówki filamentu, części do drukarki, nietrafione wydruki?']],
  ['koty', '🐱 Rzeczy kotów', ['Akcesoria, które się nie sprawdziły: legowiska, drapaki, zabawki, transportery?']],
  ['piwnica', '📦 Piwnica, balkon, schowek', ['Sprzęt sportowy i turystyczny: narty, rolki, namiot, rower, kask?', 'Resztki po remoncie: farby, płytki, panele, narzędzia?', 'Starocie i rzeczy „po kimś”: meble, lampy, naczynia, kolekcje?', 'Pudła, których nikt nie otwierał od roku: zajrzyj do środka.']],
];
/* ---------- rzeczy, o których się zapomina ---------- */
export const FORGOT = [
  ['pudelka', '📱', 'Pudełka po telefonach i zegarkach', 'Kupujący z pudełkiem płacą więcej; same pudełka też się sprzedają.', 'inne'],
  ['ladowarki', '🔌', 'Ładowarki, kable, przejściówki', 'Oryginalne ładowarki i kable markowe sprzedają się w zestawach.', 'kable'],
  ['paski', '⌚', 'Paski do zegarków i opaski', 'Zwłaszcza oryginalne paski do smartwatchy.', 'inne'],
  ['elektro', '🛠️', 'Zepsuta elektronika „na części”', 'Telefony, laptopy, konsole: sprzedaj z opisem „na części”, uczciwie.', 'elektronika'],
  ['podreczniki', '📚', 'Podręczniki i książki', 'Aktualne wydania podręczników i kursów schodzą szybko.', 'ksiazka'],
  ['gry', '🎮', 'Gry (planszowe, na konsole)', 'Sprawdź, czy są wszystkie elementy.', 'gra'],
  ['klocki', '🧱', 'Niekompletne klocki', 'Klocki sprzedaje się też na wagę albo jako zestaw części.', 'zabawka'],
  ['flakony', '🧴', 'Puste flakony po perfumach', 'Niektóre markowe flakony mają kupców (kolekcjonerzy, ozdoba).', 'kosmetyki'],
  ['prezenty', '🎁', 'Nietrafione prezenty', 'Nowe z metką albo w folii: najlepszy stan „nowy”.', 'inne'],
  ['starocie', '🏺', 'Starocie i rzeczy po dziadkach', 'Przed wystawieniem sprawdź podobne oferty, czasem są warte więcej, niż się wydaje.', 'dekoracja'],
  ['remont', '🧰', 'Resztki po remoncie', 'Pełne opakowania płytek, paneli, farb: OLX, odbiór osobisty.', 'narzedzia'],
  ['koty', '🐱', 'Akcesoria dla kotów', 'Drapaki, transportery, legowiska w dobrym stanie.', 'kot'],
  ['filament', '🧵', 'Końcówki filamentu', 'Kilka szpul końcówek jako zestaw dla innych drukujących.', 'wydruk'],
];

/* ---------- kreator: sprzedać, oddać czy wyrzucić ---------- */
export const WIZ = [
  ['value', 'Ile mniej więcej jest warta używana?', [['low', 'do 20 zł'], ['mid', '20–100 zł'], ['high', 'ponad 100 zł'], ['unk', 'nie wiem']]],
  ['cond', 'W jakim jest stanie?', [['ok', 'działa, wygląda dobrze'], ['worn', 'działa, ale ma ślady'], ['broken', 'zepsuta albo niekompletna']]],
  ['size', 'Jak duża i ciężka?', [['small', 'mała, zmieści się w paczkomacie'], ['big', 'duża albo ciężka']]],
  ['time', 'Ile masz czasu i chęci?', [['yes', 'mogę zrobić zdjęcia i odpisywać'], ['no', 'chcę się tego szybko pozbyć']]],
];
export function decide(a) {
  const {value, cond, size, time} = a;
  if (cond === 'broken' && (value === 'low' || value === 'unk')) return ['wyrzucic', 'Wyrzuć (albo oddaj do zbiórki)', 'Zepsuta i mało warta: sprzedaż nie zwróci czasu. Elektronikę i baterie oddaj do punktu zbiórki elektrośmieci, nie do zwykłego kosza.'];
  if (cond === 'broken') return ['sprzedac', 'Sprzedaj „na części”', 'Nawet zepsuta, ta rzecz ma wartość dla kogoś, kto naprawia. Opisz uczciwie, co nie działa.'];
  if (value === 'unk') return ['sprawdz', 'Najpierw sprawdź ceny', 'Otwórz wyszukiwarkę Vinted lub OLX i zobacz, za ile schodzą podobne. Potem przejdź kreator jeszcze raz.'];
  if (value === 'low' && (size === 'big' || time === 'no')) return ['oddac', 'Oddaj', size === 'big' ? 'Mało warta i duża: wysyłka zje zysk. Oddaj znajomym, na grupie „za darmo” albo sprzedaj tylko z odbiorem osobistym.' : 'Przy niskiej cenie i braku czasu oddanie jest najprostsze.'];
  if (value === 'low') return ['sprzedac', 'Sprzedaj w zestawie', 'Pojedynczo za mało warta. Połącz z podobnymi rzeczami w zestaw (🧩 Kreator zestawów).'];
  if (time === 'no' && value === 'mid') return ['oddac', 'Oddaj albo sprzedaj szybko taniej', 'Bez czasu na odpisywanie: wystaw od razu nisko albo oddaj rodzinie.'];
  return ['sprzedac', 'Sprzedaj', `Warta ${value === 'high' ? 'ponad 100 zł' : '20–100 zł'} i w dobrym stanie: warto. ${size === 'big' ? 'Duża: OLX z odbiorem osobistym.' : 'Mała: paczkomat, Vinted lub OLX.'}`];
}

/* ---------- widok ---------- */
export function view() {
  const st = settings(), walk = st.walk || {}, found = st.found || {};
  const u = unworn(), hidden = live('items').filter(i => i.soldHidden);
  const walkDone = WALK.filter(([k, , qs]) => (walk[k] || 0) >= qs.length).length;
  const fLeft = FORGOT.filter(f => !found[f[0]]);
  const rev = reviewQueue();
  return `
    <div class="dom-card"><b>👕 Z Szafy: dawno nienoszone</b>
      ${!u.since ? '<span class="dom-mini">Szafa nie ma jeszcze zapisanych założeń, więc nie wiem, czego nie nosicie. Odhaczajcie w Szafie, co zakładacie; po 3 miesiącach pokażę tu kandydatów.</span>'
        : !u.enough ? `<span class="dom-mini">Założenia zapisujecie od ${esc(fmtD(u.since))}. To za krótko, żeby uczciwie powiedzieć, czego nie nosicie. Pokażę kandydatów od ${esc(fmtD(addD(u.since, 90)))}.</span>`
        : u.list.length ? `<span class="dom-mini">${u.list.length} ${plural(u.list.length, 'ubranie', 'ubrania', 'ubrań')} bez założenia od ponad 3 miesięcy.</span><div class="dom-phs">${u.list.slice(0, 12).map(i => `<button type="button" class="dom-phx" data-fsz="${esc(i.id)}" aria-label="${esc(i.name)}" style="padding:0;background:#f8fafc">${szImg(i)}</button>`).join('')}</div>` : '<span class="dom-mini">Wszystko było noszone w ostatnich 3 miesiącach. 👍</span>'}
      <button type="button" class="dom-btn${rev.length ? ' pri' : ''}" data-fa="review">🔁 Przejrzyj szafę${rev.length ? ` (${rev.length})` : ''}</button></div>

    <div class="dom-card" data-shelf hidden><b>📸 Wycena półki</b><span class="dom-mini">Zrób zdjęcie półki albo szuflady. AI wypisze rzeczy warte sprzedania z orientacyjną ceną, a Ty zaznaczysz, co dodać.</span><button type="button" class="dom-btn" data-fa="shelf">📷 Zdjęcie półki</button></div>

    <div class="dom-card"><b>🚶 Obchód mieszkania</b><span class="dom-mini">Pokój po pokoju, kilka pytań. Możesz przerwać i wrócić, pamiętam, gdzie skończyłeś. Zrobione: ${walkDone} z ${WALK.length}.</span>
      <div class="dom-chips" style="flex-wrap:wrap">${WALK.map(([k, l, qs]) => { const n = Math.min(walk[k] || 0, qs.length); return `<button type="button" class="dom-chip" data-walk="${k}" aria-pressed="${n >= qs.length}">${n >= qs.length ? '✓ ' : ''}${esc(l)}${n && n < qs.length ? ` ${n}/${qs.length}` : ''}</button>`; }).join('')}</div></div>

    <div class="dom-card"><b>💡 O tym łatwo zapomnieć</b><span class="dom-mini">Odhacz, jeśli nie masz, albo dodaj do sprzedaży jednym stuknięciem.${fLeft.length < FORGOT.length ? ` Zostało ${fLeft.length}.` : ''}</span>
      ${fLeft.map(([k, ic, l, tip]) => `<div class="dom-row"><span class="t"><b>${ic} ${esc(l)}</b><span class="dom-mini" style="white-space:normal">${esc(tip)}</span></span><div style="display:flex;gap:6px"><button type="button" class="dom-btn sm" data-fnone="${k}" aria-label="Nie mam: ${esc(l)}">✓</button><button type="button" class="dom-btn sm pri" data-fadd="${k}" aria-label="Do sprzedaży: ${esc(l)}">＋</button></div></div>`).join('') || '<span class="dom-mini">Wszystko przejrzane. 🎉</span>'}
      ${fLeft.length < FORGOT.length ? '<button type="button" class="dom-btn sm" data-fa="freset" style="align-self:flex-start">Pokaż listę od nowa</button>' : ''}</div>

    <div class="dom-card"><b>🤔 Sprzedać, oddać czy wyrzucić?</b><span class="dom-mini">Cztery pytania i podpowiedź z uzasadnieniem.</span><button type="button" class="dom-btn" data-fa="wiz">Zacznij</button></div>

    ${hidden.length ? `<div class="dom-card"><b>🙈 Ukryte w Szafie (sprzedane lub oddane)</b>${hidden.map(i => `<div class="dom-row"><div class="dom-ph" style="background:#f8fafc">${szImg(i)}</div><span class="t"><b>${esc(i.name || 'Ubranie')}</b></span><button type="button" class="dom-btn sm" data-unhide="${esc(i.id)}">Przywróć</button></div>`).join('')}</div>` : ''}`;
}
const addD = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

/* po narysowaniu: przyciski AI tylko, gdy AI widzi zdjęcia */
export function after(host) { import('./dom-ai.js').then(async A => { if ((await A.limits()).images && host.isConnected) host.querySelector('[data-shelf]')?.removeAttribute('hidden'); }).catch(() => {}); }

export function click(e, redraw) {
  const t = e.target.closest('[data-fa],[data-fsz],[data-walk],[data-fnone],[data-fadd],[data-unhide]'); if (!t) return false;
  const d = t.dataset;
  if (d.fsz) szafaCard(d.fsz);
  else if (d.fa === 'review') reviewSheet();
  else if (d.fa === 'shelf') shelfPhoto();
  else if (d.fa === 'wiz') wizard();
  else if (d.fa === 'freset') setSetting({found: {}});
  else if (d.walk) walkSheet(d.walk);
  else if (d.fnone) { const f = {...(settings().found || {})}; f[d.fnone] = 'none'; setSetting({found: f}); }
  else if (d.fadd) addForgot(d.fadd);
  else if (d.unhide) unhide(d.unhide);
  return true;
}

/* jedno ubranie: Zostaje / Sprzedaj / Oddaj */
function szafaCard(id, next) {
  const i = one('items', id); if (!i) return;
  const w = wornMap().get(id) || [];
  const el = sheet({title: i.name || 'Ubranie', body: `<div style="display:flex;justify-content:center"><div style="width:180px;height:220px;border-radius:14px;background:#f8fafc;display:flex;align-items:center;justify-content:center;overflow:hidden">${szImg(i)}</div></div>
    <p class="dom-p" style="text-align:center">${w.length ? `Założone ${w.length}×, ostatnio ${esc(fmtD(w[0]))}.` : 'Ani razu nie założone (od kiedy jest w Szafie).'}${i.label?.brand ? ' · ' + esc(i.label.brand) : ''}${i.label?.size ? ' · rozm. ' + esc(i.label.size) : ''}</p>
    ${next ? `<p class="dom-mini" style="text-align:center;margin:0">${esc(next.pos)}</p>` : ''}`,
    foot: `<button type="button" class="dom-btn" data-k="stay">Zostaje</button><button type="button" class="dom-btn" data-k="give">🎁 Oddaj</button><button type="button" class="dom-btn pri" data-k="sell">🏷️ Sprzedaj</button>`});
  el.addEventListener('click', async e => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    const mark = () => { const r = {...(settings().reviewed || {})}; r[id] = today(); return setSetting({reviewed: r}); };
    if (k === 'stay') { await mark(); closeSheet(); next ? next.go() : toast('Zostaje.'); }
    else { await mark(); closeSheet(); await sellFromSzafa(id, {give: k === 'give', after: () => next && setTimeout(next.go, 400)}); }
  });
}
/* kolejka „Przejrzyj szafę”: najpierw nienoszone, potem reszta; pomija przejrzane w ostatnich 180 dniach */
function reviewQueue() {
  const r = settings().reviewed || {}, d = today(), u = unworn(d).list.map(i => i.id);
  const rest = live('items').filter(i => !i.soldHidden && !i.forSale && !i.needsReview && !u.includes(i.id)).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '')).map(i => i.id);
  return [...u, ...rest].filter(id => !r[id] || daysBetween(r[id], d) >= 180);
}
function reviewSheet() {
  const q = reviewQueue();
  if (!q.length) { toast('Wszystko przejrzane. Wrócę z tym za pół roku.'); return; }
  let n = 0;
  const step = () => { const id = reviewQueue()[0]; if (!id) { success('Szafa przejrzana'); return; } n++; szafaCard(id, {pos: `${n} z ${q.length} · możesz przerwać w każdej chwili`, go: step}); };
  step();
}

/* obchód: pytanie po pytaniu; „Jest coś” dodaje rzecz i kandydata do sprzedaży */
function walkSheet(k) {
  const [, label, qs] = WALK.find(w => w[0] === k);
  let i = Math.min((settings().walk || {})[k] || 0, qs.length);
  if (i >= qs.length) i = 0;
  const save = n => { const w = {...(settings().walk || {})}; w[k] = n; return setSetting({walk: w}); };
  const draw = () => {
    const el = sheet({title: label, body: `<div class="dom-bar"><i style="width:${i / qs.length * 100}%"></i></div><p class="dom-mini" style="margin:0">Pytanie ${i + 1} z ${qs.length}</p><p class="dom-p" style="font-size:18px">${esc(qs[i])}</p>`,
      foot: `<button type="button" class="dom-btn" data-w="stop">Przerwij</button><button type="button" class="dom-btn" data-w="none">Nic tu</button><button type="button" class="dom-btn pri" data-w="some">＋ Jest coś</button>`});
    el.addEventListener('click', async e => {
      const w = e.target.closest('[data-w]')?.dataset.w; if (!w) return;
      if (w === 'stop') { await save(i); closeSheet(); toast('Zapamiętałem, gdzie skończyłeś.'); return; }
      if (w === 'some') { closeSheet(); addItemSheet({onSaved: async id => { await saleOf(id); await save(i + 1); i++; i < qs.length ? setTimeout(draw, 300) : success(`${label}: zrobione`); }}); return; }
      i++; await save(i);
      if (i >= qs.length) { closeSheet(); success(`${label}: zrobione`); } else draw();
    });
  };
  draw();
}
const saleOf = async id => { const sm = await import('./dom-sprzedaz.js'); return sm.sellItem(id, {stage: 'pomysl'}); };
function addForgot(k) {
  const f = FORGOT.find(x => x[0] === k); if (!f) return;
  addItemSheet({name: f[2], kind: f[4], onSaved: async id => { await saleOf(id); const fo = {...(settings().found || {})}; fo[k] = 'sale'; await setSetting({found: fo}); success('Dodane do „Pomysł”'); }});
}

/* kreator decyzji */
function wizard() {
  const a = {}; let i = 0;
  const draw = () => {
    if (i >= WIZ.length) {
      const [k, title, why] = decide(a);
      const el = sheet({title: k === 'sprzedac' ? '🏷️ ' + title : k === 'oddac' ? '🎁 ' + title : k === 'wyrzucic' ? '🗑️ ' + title : '🔎 ' + title,
        body: `<div class="dom-card ${k === 'sprzedac' ? 'ok' : 'info'}"><span class="dom-p">${esc(why)}</span></div><p class="dom-mini" style="margin:0">To podpowiedź, decyzja należy do Ciebie.</p>`,
        foot: `<button type="button" class="dom-btn" data-z="again">Jeszcze raz</button>${k === 'sprzedac' ? '<button type="button" class="dom-btn pri" data-z="add">＋ Dodaj do sprzedaży</button>' : '<button type="button" class="dom-btn pri" data-close>OK</button>'}`});
      el.addEventListener('click', e => { const z = e.target.closest('[data-z]')?.dataset.z; if (z === 'again') { i = 0; draw(); } else if (z === 'add') { closeSheet(); addItemSheet({onSaved: async id => { await saleOf(id); success('Dodane do „Pomysł”'); }}); } });
      return;
    }
    const [k, q, opts] = WIZ[i];
    const el = sheet({title: `Pytanie ${i + 1} z ${WIZ.length}`, body: `<p class="dom-p" style="font-size:18px">${esc(q)}</p><div style="display:flex;flex-direction:column;gap:8px">${opts.map(([v, l]) => `<button type="button" class="dom-btn" data-v="${v}">${esc(l)}</button>`).join('')}</div>`,
      foot: `${i ? '<button type="button" class="dom-btn" data-z="back">‹ Wstecz</button>' : ''}<button type="button" class="dom-btn" data-close>Anuluj</button>`});
    el.addEventListener('click', e => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) { a[k] = v; i++; draw(); } else if (e.target.closest('[data-z=back]')) { i--; draw(); } });
  };
  draw();
}

/* wycena półki */
async function shelfPhoto() {
  const [f] = await pickFiles({camera: true}); if (!f) return;
  const A = await import('./dom-ai.js');
  await A.shelf(f, async list => {
    const sm = await import('./dom-sprzedaz.js');
    for (const x of list) {
      const id = await add('dom_items', {name: x.name, photos: [], kind: '', owner: null, boxId: null, note: x.min ? `Szacunek AI z wyceny półki: ${(x.min / 100).toFixed(0)}–${((x.max || x.min) / 100).toFixed(0)} zł (${today()}), sprawdź w ofertach.` : ''});
      await sm.sellItem(id, {stage: 'pomysl', portal: x.portal});
    }
    success(`Dodane do „Pomysł”: ${list.length}`);
  });
}

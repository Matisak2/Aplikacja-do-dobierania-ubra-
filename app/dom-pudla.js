/* „Dom” › 📦 Pudła: pudła w piwnicy i rzeczy w nich, szukanie, tryb pakowania, etykiety A4 z kodem QR.

   dom_boxes/{id}:  no (numer, liczba), name, place, photo {assetId, thumbId, sha}, note
   dom_items/{id}:  name, photos [{assetId, thumbId, sha}], kind (KINDS), brand, size, dims {l, w, h} w cm, weightG (gramy),
                    condition (CONDS), flaws, owner ('a'|'b'|'ab'|'fam:<imię>'), boxId (id pudła albo null),
                    boughtAt (RRRR-MM-DD), buyPrice (grosze), note; z Szafy także fromItem (id w items), model, materials, colors, pattern;
                    usuwanie tła (etap 4): bgQueue, bgIdx, bgColor ('white'|'grey'), bgDone, bgFail; zdjęcie po zmianie ma origId, origThumb, origSha, bg
   + wspólne pola: createdAt, updatedAt, by, deleted, deletedAt. */
import {esc, live, one, on, add, patch, remove, toast, success, sheet, closeSheet, empty, me, pname, settings, zl, parseZl, fmtD, today,
  uploadPhoto, pickFiles, blob, matches, loadScript, use, plural} from './wspolne.js';

export const KINDS = [['ubranie', '👕', 'Ubranie'], ['buty', '👟', 'Buty'], ['ksiazka', '📚', 'Książka'], ['gra', '🎮', 'Gra'], ['zabawka', '🧸', 'Zabawka, klocki'],
  ['elektronika', '🎧', 'Elektronika'], ['kable', '🔌', 'Kable, ładowarki'], ['sport', '⛷️', 'Sport'], ['dom', '🏠', 'Dom i kuchnia'], ['dekoracja', '🖼️', 'Dekoracje'],
  ['narzedzia', '🔧', 'Narzędzia'], ['kot', '🐱', 'Dla kota'], ['kosmetyki', '🧴', 'Kosmetyki, perfumy'], ['wydruk', '🖨️', 'Wydruk 3D'], ['inne', '📦', 'Inne']];
export const CONDS = [['nowy', 'Nowy z metką'], ['jaknowy', 'Jak nowy'], ['dobry', 'Dobry'], ['slady', 'Widoczne ślady'], ['naprawa', 'Do naprawy'], ['czesci', 'Na części']];
export const kindIcon = k => (KINDS.find(x => x[0] === k) || KINDS[KINDS.length - 1])[1];
export const kindName = k => (KINDS.find(x => x[0] === k) || [, , ''])[2];
export const COLS = ['dom_items', 'dom_boxes'];

export const items = () => live('dom_items');
export const boxes = () => live('dom_boxes').sort((a, b) => (a.no || 0) - (b.no || 0));
export const boxOf = it => it?.boxId ? one('dom_boxes', it.boxId) : null;
export const boxByNo = n => boxes().find(b => b.no === n);
const inBox = id => items().filter(i => i.boxId === id);
export const ownerName = o => !o ? '' : o.startsWith('fam:') ? o.slice(4) : pname(o);
export const ownerOpts = () => [['a', pname('a') || 'Mati'], ['b', pname('b') || 'Wercia'], ['ab', 'Wspólne'], ...(settings().family || []).map(f => ['fam:' + f, f])];
const thumb = (p, icon) => p?.thumbId ? `<img src="${blob(p.thumbId)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:12px">` : icon;
const ph = (p, icon, h = 205) => `<div class="dom-ph" style="--c:hsl(${h} 72% 92%)">${thumb(p, icon)}</div>`;
const dimTxt = d => d && (d.l || d.w || d.h) ? `${[d.l, d.w, d.h].map(x => x || '?').join('×')} cm` : '';
const wTxt = g => g ? (g >= 1000 ? (g / 1000).toLocaleString('pl-PL', {maximumFractionDigits: 2}) + ' kg' : g + ' g') : '';

/* ---------- zakładka ---------- */
let host = null, st = {q: '', box: null}, offs = [];
export function render(el, ctx) {
  host = el;
  if (ctx?.box != null) { const b = boxByNo(ctx.box); st.box = b ? b.id : 'no:' + ctx.box; }
  for (const f of offs) f(); offs = COLS.map(c => on(c, update));
  update();
}
export function leave() { for (const f of offs) f(); offs = []; host = null; }
export function openBox(n) { const b = boxByNo(n); st.box = b ? b.id : 'no:' + n; st.q = ''; update(); window.scrollTo(0, 0); }
export function fab() { addItemSheet({boxId: curBox()?.id || null}); }
const curBox = () => { if (!st.box) return null; if (String(st.box).startsWith('no:')) { const b = boxByNo(Number(st.box.slice(3))); if (b) st.box = b.id; return b || null; } return one('dom_boxes', st.box) || null; };

function update() {
  if (!host?.isConnected) return;
  if (st.box) return drawBox();
  if (!host.querySelector('#dom-pq')) {
    host.innerHTML = `<label class="dom-fld"><span class="dom-sr" style="position:absolute;left:-9999px">Szukaj w pudłach</span><input id="dom-pq" type="search" enterkeyhint="search" placeholder="🔍 Szukaj, np. narty" autocomplete="off" value="${esc(st.q)}"></label><div id="dom-pres"></div>`;
    host.querySelector('#dom-pq').addEventListener('input', e => { st.q = e.target.value; drawList(); });
  }
  drawList();
}

function drawList() {
  const out = host.querySelector('#dom-pres'); if (!out) return;
  const all = items(), bx = boxes();
  if (st.q.trim()) {
    const hitI = all.filter(i => matches(st.q, i.name, i.brand, kindName(i.kind), i.note, i.size, ownerName(i.owner)));
    const hitB = bx.filter(b => matches(st.q, b.name, b.place, b.note, String(b.no)));
    out.innerHTML = (hitI.length || hitB.length) ? `<div class="dom-card">${hitB.map(boxRow).join('')}${hitI.map(i => itemRow(i, true)).join('')}</div>`
      : `<div class="dom-card">${empty('Nic nie znalazłem', 'Spróbuj innego słowa albo części nazwy.', 'lupa')}</div>`;
    return;
  }
  const loose = all.filter(i => !i.boxId || !one('dom_boxes', i.boxId) || one('dom_boxes', i.boxId).deleted);
  out.innerHTML = `
    <div class="dom-kpis"><div class="dom-kpi k-am"><div class="l">Pudła</div><div class="v">${bx.length}</div></div><div class="dom-kpi k-sk"><div class="l">Rzeczy</div><div class="v">${all.length}</div></div><div class="dom-kpi k-vi"><div class="l">Bez pudła</div><div class="v">${loose.length}</div></div></div>
    <div class="dom-g2"><button type="button" class="dom-btn pri" data-pa="pack">📦 Tryb pakowania</button><button type="button" class="dom-btn" data-pa="labels"${bx.length ? '' : ' disabled'}>🏷️ Etykiety z QR</button></div>
    <div class="dom-r1"><span class="dom-h2" style="margin:0">Pudła · ${bx.length}</span><button type="button" class="dom-btn sm" data-pa="newbox">＋ Nowe pudło</button></div>
    ${bx.length ? `<div class="dom-card">${bx.map(boxRow).join('')}</div>` : `<div class="dom-card">${empty('Jeszcze nie ma pudeł', 'Dodaj pierwsze pudło, nadaj mu numer i wrzucaj do niego rzeczy.', 'box')}</div>`}
    ${loose.length ? `<div class="dom-h2">Rzeczy bez pudła · ${loose.length}</div><div class="dom-card">${loose.map(i => itemRow(i)).join('')}</div>` : ''}`;
}
const bigNo = n => `<span class="dom-num dom-boxno">${esc(n ?? '?')}</span>`;
function boxRow(b) {
  const n = inBox(b.id).length;
  return `<button type="button" class="dom-row" style="width:100%;text-align:left" data-box="${esc(b.id)}">${bigNo(b.no)}<span class="t"><b>${esc(b.name || 'Pudło ' + b.no)}</b><span class="dom-mini">${esc(b.place || 'bez miejsca')} · ${n} ${plural(n, 'rzecz', 'rzeczy', 'rzeczy')}</span></span><span class="dom-mini" aria-hidden="true">›</span></button>`;
}
function itemRow(i, showBox) {
  const b = boxOf(i), meta = [kindName(i.kind), i.size, dimTxt(i.dims), ownerName(i.owner)].filter(Boolean).join(' · ');
  return `<button type="button" class="dom-row" style="width:100%;text-align:left" data-item="${esc(i.id)}">${ph(i.photos?.[0], kindIcon(i.kind))}<span class="t"><b>${esc(i.name || 'Bez nazwy')}</b><span class="dom-mini">${esc(meta || 'uzupełnij szczegóły')}</span></span>${showBox && b ? `<span class="dom-num" style="font-size:24px">#${esc(b.no)}</span>` : ''}</button>`;
}
function drawBox() {
  const b = curBox();
  if (!b) {
    const waiting = !live('dom_boxes').length && String(st.box).startsWith('no:');
    host.innerHTML = `<button type="button" class="dom-btn sm" data-pa="all" style="align-self:flex-start">‹ Wszystkie pudła</button><div class="dom-card">${empty(waiting ? 'Szukam pudła…' : 'Nie ma takiego pudła', waiting ? '' : 'Może zostało usunięte albo ma inny numer.', 'box')}</div>`;
    return;
  }
  const list = inBox(b.id);
  host.innerHTML = `<button type="button" class="dom-btn sm" data-pa="all" style="align-self:flex-start">‹ Wszystkie pudła</button>
    <div class="dom-card" style="background:#fffbeb;border-color:#fde68a"><div class="dom-r1"><div style="display:flex;gap:12px;align-items:center;min-width:0">${bigNo(b.no)}<div style="min-width:0"><h3 style="font-size:18px">${esc(b.name || 'Pudło ' + b.no)}</h3><span class="dom-mini">${esc(b.place || 'bez miejsca')}</span></div></div><button type="button" class="dom-btn sm" data-pa="editbox">Edytuj</button></div>
      ${b.photo?.assetId ? `<img src="${blob(b.photo.thumbId || b.photo.assetId)}" alt="Zdjęcie pudła" style="width:100%;max-height:220px;object-fit:cover;border-radius:12px">` : ''}
      ${b.note ? `<span class="dom-mini">${esc(b.note)}</span>` : ''}</div>
    <div class="dom-g2"><button type="button" class="dom-btn pri" data-pa="pack">📦 Pakuj do tego pudła</button><button type="button" class="dom-btn" data-pa="labels1">🏷️ Etykieta</button></div>
    <div class="dom-h2">W środku · ${list.length}</div>
    ${list.length ? `<div class="dom-card">${list.map(i => itemRow(i)).join('')}</div>` : `<div class="dom-card">${empty('Pudło jest puste', 'Dodaj rzeczy przyciskiem ＋ albo w trybie pakowania.', 'box')}</div>`}`;
}

/* kliknięcia w zakładce (podpina dom.js raz na cały pokój) */
export function click(e) {
  const t = e.target.closest('[data-box],[data-item],[data-pa]'); if (!t || !host?.contains(t)) return false;
  if (t.dataset.box) { st.box = t.dataset.box; update(); window.scrollTo(0, 0); }
  else if (t.dataset.item) itemSheet(one('dom_items', t.dataset.item));
  else {
    const a = t.dataset.pa;
    if (a === 'all') { st.box = null; host.innerHTML = ''; update(); }
    else if (a === 'newbox') boxSheet();
    else if (a === 'editbox') boxSheet(curBox());
    else if (a === 'pack') packMode(curBox()?.id);
    else if (a === 'labels') labelsSheet();
    else if (a === 'labels1') labelsPdf([curBox()]);
  }
  return true;
}

/* ---------- szukanie ogólne (🔍 w nagłówku) ---------- */
export function search(q) {
  const r = [];
  for (const b of boxes()) if (matches(q, b.name, b.place, b.note, String(b.no))) r.push({icon: '📦', title: `Pudło ${b.no}: ${b.name || ''}`, sub: b.place || '', open: () => { closeSheet(); window.domOpen?.('pudla', {box: b.no}); }});
  for (const i of items()) if (matches(q, i.name, i.brand, kindName(i.kind), i.note, i.size)) { const b = boxOf(i); r.push({icon: kindIcon(i.kind), title: i.name || 'Bez nazwy', sub: b ? `pudło ${b.no}${b.place ? ' · ' + b.place : ''}` : 'bez pudła', badge: b ? '#' + b.no : '', open: () => itemSheet(i)}); }
  return r;
}

/* ---------- pola formularza ---------- */
const opt = (list, v) => list.map(([k, a, b]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(b ? a + ' ' + b : a)}</option>`).join('');
const boxOpts = v => `<option value="">— bez pudła —</option>` + boxes().map(b => `<option value="${esc(b.id)}"${b.id === v ? ' selected' : ''}>nr ${esc(b.no)} · ${esc(b.name || '')}${b.place ? ' (' + esc(b.place) + ')' : ''}</option>`).join('');
const fld = (label, inner) => `<label class="dom-fld"><span>${label}</span>${inner}</label>`;
const inp = (f, v, extra = '') => `<input data-f="${f}" value="${esc(v ?? '')}" ${extra}>`;
const num = v => { const s = String(v ?? '').replace(',', '.').trim(); if (s === '') return null; const n = Number(s); return isFinite(n) && n >= 0 ? n : null; };

function photoStrip(list) {
  return `<div class="dom-phs">${list.map((p, i) => `<div class="dom-phx"><img src="${blob(p.thumbId || p.assetId)}" alt="Zdjęcie ${i + 1}"><button type="button" data-phdel="${i}" aria-label="Usuń zdjęcie ${i + 1}">×</button></div>`).join('')}
    <button type="button" class="dom-phadd" data-phadd="cam">📷<span>Aparat</span></button><button type="button" class="dom-phadd" data-phadd="gal">🖼️<span>Galeria</span></button></div>`;
}
async function addPhotos(camera, list, redraw) {
  const files = await pickFiles({camera, multiple: !camera}); if (!files.length) return;
  for (const f of files) {
    try { toast('Wgrywam zdjęcie…'); const p = await uploadPhoto(f); if (!list.some(x => x.assetId === p.assetId)) list.push({assetId: p.assetId, thumbId: p.thumbId, sha: p.sha}); redraw(); toast(p.reused ? 'To zdjęcie już było w aplikacji: użyłem go ponownie.' : 'Zdjęcie dodane.'); }
    catch (e) { toast(e?.code === 'noassets' ? 'Zdjęcia nie działają w tym widoku.' : 'Nie udało się wgrać zdjęcia.', {bad: true}); }
  }
}

/* ---------- szybkie dodanie rzeczy: wystarczy nazwa albo zdjęcie ---------- */
export function addItemSheet(pre = {}) {
  const photos = [];
  const el = sheet({title: 'Nowa rzecz', body: `<p class="dom-mini" style="margin:-4px 0 0">Wystarczy nazwa albo zdjęcie. Resztę uzupełnisz później.</p>
    <div id="dom-nph">${photoStrip(photos)}</div>
    ${fld('Nazwa', inp('name', pre.name, 'placeholder="np. buty trekkingowe 42" enterkeyhint="done" autocomplete="off"'))}
    <div class="dom-g2">${fld('Czyje', `<select data-f="owner">${opt(ownerOpts(), pre.owner || me() || 'a')}</select>`)}${fld('Pudło', `<select data-f="boxId">${boxOpts(pre.boxId)}</select>`)}</div>
    ${fld('Rodzaj', `<select data-f="kind"><option value="">— wybierz później —</option>${opt(KINDS, pre.kind)}</select>`)}`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-save>Zapisz</button>`});
  const redraw = () => { el.querySelector('#dom-nph').innerHTML = photoStrip(photos); };
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-phadd]'); if (a) return addPhotos(a.dataset.phadd === 'cam', photos, redraw);
    const d = e.target.closest('[data-phdel]'); if (d) { photos.splice(Number(d.dataset.phdel), 1); redraw(); return; }
    if (e.target.closest('[data-save]')) {
      const v = f => el.querySelector(`[data-f=${f}]`).value.trim();
      if (!v('name') && !photos.length) { toast('Wpisz nazwę albo dodaj zdjęcie.', {bad: true}); return; }
      try { const id = await add('dom_items', {name: v('name'), photos, owner: v('owner') || null, boxId: v('boxId') || null, kind: v('kind') || null}); closeSheet(); success('Dodano rzecz'); pre.onSaved?.(id); }
      catch { toast('Nie udało się zapisać.', {bad: true}); }
    }
  });
  setTimeout(() => el.querySelector('[data-f=name]')?.focus(), 50);
}

/* ---------- karta rzeczy ---------- */
export function itemSheet(it) {
  if (!it) return;
  const photos = [...(it.photos || [])];
  const d = it.dims || {}, b = boxOf(it);
  const el = sheet({title: it.name || 'Rzecz', body: `
    <div id="dom-nph">${photoStrip(photos)}</div>
    ${fld('Nazwa', inp('name', it.name, 'autocomplete="off"'))}
    <div class="dom-g2">${fld('Rodzaj', `<select data-f="kind"><option value="">—</option>${opt(KINDS, it.kind)}</select>`)}${fld('Czyje', `<select data-f="owner">${opt(ownerOpts(), it.owner)}</select>`)}</div>
    ${fld('Pudło', `<select data-f="boxId">${boxOpts(it.boxId)}</select>`)}
    <div class="dom-g2">${fld('Marka', inp('brand', it.brand, 'autocomplete="off"'))}${fld('Rozmiar', inp('size', it.size, 'autocomplete="off"'))}</div>
    <div class="dom-fld"><span>Wymiary (cm) i waga</span><div class="dom-g4">${inp('l', d.l, 'inputmode="decimal" placeholder="dł." aria-label="Długość w cm"')}${inp('w', d.w, 'inputmode="decimal" placeholder="szer." aria-label="Szerokość w cm"')}${inp('h', d.h, 'inputmode="decimal" placeholder="wys." aria-label="Wysokość w cm"')}${inp('kg', it.weightG ? it.weightG / 1000 : '', 'inputmode="decimal" placeholder="kg" aria-label="Waga w kg"')}</div></div>
    ${fld('Stan', `<select data-f="condition"><option value="">—</option>${opt(CONDS, it.condition)}</select>`)}
    ${fld('Wady (uczciwie, np. „mała plama na rękawie”)', `<textarea data-f="flaws" rows="2">${esc(it.flaws || '')}</textarea>`)}
    <div class="dom-g2">${fld('Data zakupu', inp('boughtAt', it.boughtAt, 'type="date"'))}${fld('Cena zakupu (zł)', inp('buyPrice', it.buyPrice != null ? (it.buyPrice / 100).toFixed(2).replace('.', ',') : '', 'inputmode="decimal" placeholder="0,00"'))}</div>
    ${fld('Notatka', `<textarea data-f="note" rows="2">${esc(it.note || '')}</textarea>`)}
    <p class="dom-mini" style="margin:0">${b ? `📦 W pudle nr ${esc(b.no)}${b.place ? ', ' + esc(b.place) : ''}. ` : ''}Dodane ${esc(fmtD((it.createdAt || '').slice(0, 10)))}${it.by ? ' przez ' + esc(pname(it.by)) : ''}.</p>
    <button type="button" class="dom-btn" data-sell>🏷️ Sprzedaj</button>
    <button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń rzecz</button>`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-save>Zapisz</button>`});
  const redraw = () => { el.querySelector('#dom-nph').innerHTML = photoStrip(photos); };
  import('./dom-sprzedaz.js').then(m => { const s = m.saleOfItem(it.id), b = el.querySelector('[data-sell]'); if (s && b) b.textContent = `🏷️ W sprzedaży: ${(m.STAGES.find(x => x[0] === s.stage) || [, , ''])[2]} ›`; }).catch(() => {});
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-sell]')) { const m = await import('./dom-sprzedaz.js'); closeSheet(); const sid = await m.sellItem(it.id); window.domOpen?.('sprzedaz'); m.saleSheet(sid); return; }
    const a = e.target.closest('[data-phadd]'); if (a) return addPhotos(a.dataset.phadd === 'cam', photos, redraw);
    const dd = e.target.closest('[data-phdel]'); if (dd) { photos.splice(Number(dd.dataset.phdel), 1); redraw(); return; }
    if (e.target.closest('[data-del]')) { closeSheet(); remove('dom_items', it.id, `Usunięto: ${it.name || 'rzecz'}`); return; }
    if (!e.target.closest('[data-save]')) return;
    const v = f => el.querySelector(`[data-f=${f}]`).value.trim();
    const bp = v('buyPrice') ? parseZl(v('buyPrice')) : null;
    if (v('buyPrice') && bp == null) { toast('Cena zakupu: wpisz liczbę, np. 59,99.', {bad: true}); return; }
    const kg = num(v('kg'));
    const next = {name: v('name'), kind: v('kind') || null, owner: v('owner') || null, boxId: v('boxId') || null, brand: v('brand'), size: v('size'),
      dims: {l: num(v('l')), w: num(v('w')), h: num(v('h'))}, weightG: kg != null ? Math.round(kg * 1000) : null, condition: v('condition') || null,
      flaws: v('flaws'), boughtAt: v('boughtAt') || null, buyPrice: bp, note: v('note'), photos};
    /* zapisuję tylko zmienione pola */
    const ch = {};
    for (const [k, val] of Object.entries(next)) if (JSON.stringify(val ?? null) !== JSON.stringify(it[k] ?? (k === 'dims' ? {l: null, w: null, h: null} : null)) && !(val === '' && it[k] == null)) ch[k] = val;
    if (!Object.keys(ch).length) { closeSheet(); return; }
    try { await patch('dom_items', it.id, ch); closeSheet(); toast('Zapisano.'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

/* ---------- pudło: nowe / edycja ---------- */
export function boxSheet(b) {
  const nextNo = Math.max(0, ...live('dom_boxes').map(x => x.no || 0)) + 1;
  let photo = b?.photo ? {...b.photo} : null;
  const el = sheet({title: b ? `Pudło ${b.no}` : 'Nowe pudło', body: `
    <div class="dom-g2">${fld('Numer', inp('no', b ? b.no : nextNo, 'inputmode="numeric"'))}${fld('Miejsce', inp('place', b?.place, 'placeholder="np. piwnica, regał lewy" autocomplete="off"'))}</div>
    ${fld('Nazwa', inp('name', b?.name, 'placeholder="np. zimowe ubrania" autocomplete="off"'))}
    <div id="dom-bph"></div>
    ${fld('Notatka', `<textarea data-f="note" rows="2">${esc(b?.note || '')}</textarea>`)}
    ${b ? '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń pudło</button><p class="dom-mini" style="margin:0;text-align:center">Rzeczy z usuniętego pudła zostają w aplikacji jako „bez pudła”.</p>' : ''}`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-save>Zapisz</button>`});
  const drawPh = () => { el.querySelector('#dom-bph').innerHTML = photo ? `<div class="dom-phs"><div class="dom-phx"><img src="${blob(photo.thumbId || photo.assetId)}" alt="Zdjęcie pudła"><button type="button" data-phdel="0" aria-label="Usuń zdjęcie">×</button></div></div>` : `<div class="dom-phs"><button type="button" class="dom-phadd" data-phadd="cam">📷<span>Zdjęcie pudła</span></button><button type="button" class="dom-phadd" data-phadd="gal">🖼️<span>Galeria</span></button></div>`; };
  drawPh();
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-phadd]');
    if (a) { const l = []; await addPhotos(a.dataset.phadd === 'cam', l, () => {}); if (l[0]) { photo = l[0]; drawPh(); } return; }
    if (e.target.closest('[data-phdel]')) { photo = null; drawPh(); return; }
    if (e.target.closest('[data-del]')) { closeSheet(); st.box = null; remove('dom_boxes', b.id, `Usunięto pudło ${b.no}`); return; }
    if (!e.target.closest('[data-save]')) return;
    const v = f => el.querySelector(`[data-f=${f}]`).value.trim();
    const no = Number(v('no'));
    if (!Number.isInteger(no) || no < 1) { toast('Numer pudła: wpisz liczbę od 1.', {bad: true}); return; }
    const dup = boxes().find(x => x.no === no && x.id !== b?.id);
    if (dup) { toast(`Numer ${no} ma już pudło „${dup.name || ''}”.`, {bad: true}); return; }
    const data = {no, name: v('name'), place: v('place'), note: v('note'), photo};
    try {
      if (b) { const ch = {}; for (const [k, val] of Object.entries(data)) if (JSON.stringify(val ?? null) !== JSON.stringify(b[k] ?? null) && !(val === '' && b[k] == null)) ch[k] = val; if (Object.keys(ch).length) await patch('dom_boxes', b.id, ch); }
      else { const id = await add('dom_boxes', data); st.box = id; }
      closeSheet(); success(b ? 'Zapisano pudło' : `Pudło ${no} gotowe`); update();
    } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

/* ---------- tryb pakowania: wybierasz pudło i dodajesz rzeczy jedna po drugiej, z wymiarami ---------- */
export function packMode(boxId) {
  if (!boxes().length) { boxSheet(); toast('Najpierw dodaj pudło.'); return; }
  const added = []; let photos = [];
  const el = sheet({title: '📦 Pakowanie', body: `
    ${fld('Pakuję do pudła', `<select data-f="boxId">${boxOpts(boxId || boxes()[0].id).replace('<option value="">— bez pudła —</option>', '')}</select>`)}
    ${fld('Rzecz', inp('name', '', 'placeholder="np. narty Atomic 170 cm" autocomplete="off" enterkeyhint="next"'))}
    <div class="dom-fld"><span>Wymiary (cm) i waga, jeśli chcesz</span><div class="dom-g4">${inp('l', '', 'inputmode="decimal" placeholder="dł." aria-label="Długość w cm"')}${inp('w', '', 'inputmode="decimal" placeholder="szer." aria-label="Szerokość w cm"')}${inp('h', '', 'inputmode="decimal" placeholder="wys." aria-label="Wysokość w cm"')}${inp('kg', '', 'inputmode="decimal" placeholder="kg" aria-label="Waga w kg"')}</div></div>
    <div id="dom-nph">${photoStrip(photos)}</div>
    <button type="button" class="dom-btn pri" data-next>Dodaj i następna ›</button>
    <div id="dom-packed"></div>`,
    foot: `<button type="button" class="dom-btn" data-close>Gotowe</button>`});
  const redraw = () => { el.querySelector('#dom-nph').innerHTML = photoStrip(photos); };
  const list = () => { el.querySelector('#dom-packed').innerHTML = added.length ? `<div class="dom-h2" style="margin:4px 0">Spakowane teraz · ${added.length}</div>` + added.map(a => `<div class="dom-row"><span class="t"><b>${esc(a.name)}</b><span class="dom-mini">${esc(dimTxt(a.dims))}</span></span></div>`).join('') : ''; };
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-phadd]'); if (a) return addPhotos(a.dataset.phadd === 'cam', photos, redraw);
    const dd = e.target.closest('[data-phdel]'); if (dd) { photos.splice(Number(dd.dataset.phdel), 1); redraw(); return; }
    if (!e.target.closest('[data-next]')) return;
    const q = f => el.querySelector(`[data-f=${f}]`), v = f => q(f).value.trim();
    if (!v('name') && !photos.length) { toast('Wpisz nazwę albo dodaj zdjęcie.', {bad: true}); return; }
    const kg = num(v('kg'));
    const data = {name: v('name'), boxId: v('boxId'), owner: me() || null, dims: {l: num(v('l')), w: num(v('w')), h: num(v('h'))}, weightG: kg != null ? Math.round(kg * 1000) : null, photos};
    try { await add('dom_items', data); added.unshift(data); for (const f of ['name', 'l', 'w', 'h', 'kg']) q(f).value = ''; photos = []; redraw(); list(); q('name').focus(); toast(`Spakowano: ${data.name || 'rzecz ze zdjęciem'}`); }
    catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
  el.querySelector('[data-f=name]').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.querySelector('[data-next]').click(); } });
  setTimeout(() => el.querySelector('[data-f=name]')?.focus(), 50);
}

/* ---------- etykiety A4: 6 na kartce, duży numer i kod QR, który otwiera to pudło ---------- */
export const APP_URL = 'https://claude.ai/artifact/8zRe2MZNgDGThE5nSYFtxg';
export const boxLink = no => `${settings().appUrl || APP_URL}#pudlo-${no}`;
function labelsSheet() {
  const bx = boxes();
  const el = sheet({title: '🏷️ Etykiety na pudła', body: `
    <p class="dom-mini" style="margin:0">Plik PDF na kartkę A4: 6 etykiet (ok. 9,7 × 9,3 cm). Wydrukuj go z komputera i przytnij wzdłuż linii.</p>
    <div class="dom-tglrow"><span>Kod QR na etykiecie</span><button type="button" class="dom-tgl" role="switch" data-qr aria-checked="${settings().labelQr !== false}" aria-label="Kod QR na etykiecie"></button></div>
    <p class="dom-mini" style="margin:-6px 0 0">Kod otwiera to pudło w aplikacji. Jeśli na iPhonie link nie otwiera pudła, wyłącz kod: etykieta będzie miała sam numer.</p>
    <div class="dom-r1"><span class="dom-h2" style="margin:0">Które pudła</span><button type="button" class="dom-btn sm" data-allb>Zaznacz wszystkie</button></div>
    <div class="dom-card">${bx.map(b => `<label class="dom-row" style="cursor:pointer"><input type="checkbox" data-lb="${esc(b.id)}" checked style="width:24px;height:24px;accent-color:#5cc99c">${bigNo(b.no)}<span class="t"><b>${esc(b.name || '')}</b><span class="dom-mini">${esc(b.place || '')}</span></span></label>`).join('')}</div>`,
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-pdf>📄 Zapisz PDF</button>`});
  el.addEventListener('click', async e => {
    const q = e.target.closest('[data-qr]');
    if (q) { const on2 = q.getAttribute('aria-checked') !== 'true'; q.setAttribute('aria-checked', on2); patch('dom_settings', 'main', {labelQr: on2}).catch(() => {}); return; }
    if (e.target.closest('[data-allb]')) { el.querySelectorAll('[data-lb]').forEach(c => { c.checked = true; }); return; }
    const p = e.target.closest('[data-pdf]');
    if (p) { const sel = [...el.querySelectorAll('[data-lb]:checked')].map(c => one('dom_boxes', c.dataset.lb)).filter(Boolean); if (!sel.length) { toast('Zaznacz co najmniej jedno pudło.', {bad: true}); return; } labelsPdf(sel, el.querySelector('[data-qr]').getAttribute('aria-checked') === 'true', p); }
  });
}
export async function labelsPdf(list, withQr = settings().labelQr !== false, btn) {
  const dl = await use('downloads');
  if (!dl) { toast('Zapisywanie plików nie działa w tym widoku.', {bad: true}); return; }
  const old = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Przygotowuję…'; }
  try {
    if (withQr) await loadScript('qr.js');
    try { await document.fonts?.load('900 120px Nunito'); await document.fonts?.load('700 40px Nunito'); } catch {}
    const pages = [];
    for (let i = 0; i < list.length; i += 6) pages.push(await labelPage(list.slice(i, i + 6), withQr));
    const pdf = makePdf(pages);
    await dl.save({filename: list.length === 1 ? `etykieta-pudlo-${list[0].no}.pdf` : `etykiety-pudla-${today()}.pdf`, data: pdf});
    toast(`Zapisano ${list.length} ${plural(list.length, 'etykietę', 'etykiety', 'etykiet')}.`);
  } catch (e) {
    if (e?.code === 'declined') toast('Nie zapisano pliku.');
    else if (e?.code === 'host_unavailable') toast('Ta aplikacja nie zapisuje plików. Otwórz stronę w przeglądarce na komputerze.', {bad: true});
    else { console.error(e); toast('Nie udało się przygotować etykiet.', {bad: true}); }
  } finally { if (btn) { btn.disabled = false; btn.textContent = old; } }
}
/* jedna kartka A4 przy 200 dpi */
const DPI = 200, MM = DPI / 25.4, A4W = Math.round(210 * MM), A4H = Math.round(297 * MM);
export async function labelPage(list, withQr) {
  const c = document.createElement('canvas'); c.width = A4W; c.height = A4H;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, A4W, A4H);
  const mx = 8 * MM, my = 8 * MM, lw = (A4W - 2 * mx) / 2, lh = (A4H - 2 * my) / 3;
  g.strokeStyle = '#9ca3af'; g.lineWidth = 2; g.setLineDash([14, 12]);
  for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(mx + i * lw, my); g.lineTo(mx + i * lw, A4H - my); g.stroke(); }
  for (let j = 0; j <= 3; j++) { g.beginPath(); g.moveTo(mx, my + j * lh); g.lineTo(A4W - mx, my + j * lh); g.stroke(); }
  g.setLineDash([]);
  list.forEach((b, k) => {
    const x = mx + (k % 2) * lw, y = my + Math.floor(k / 2) * lh, pad = 6 * MM;
    g.fillStyle = '#111827'; g.textBaseline = 'alphabetic';
    g.font = `800 ${Math.round(4.2 * MM)}px Nunito, Arial, sans-serif`; g.fillText('PUDŁO', x + pad, y + pad + 4 * MM);
    const qr = withQr ? 38 * MM : 0;
    const numW = lw - 2 * pad - (qr ? qr + 4 * MM : 0);
    let fs = 52 * MM; g.font = `900 ${fs}px Nunito, Arial, sans-serif`;
    while (g.measureText(String(b.no)).width > numW && fs > 10 * MM) { fs -= 2 * MM; g.font = `900 ${fs}px Nunito, Arial, sans-serif`; }
    g.fillText(String(b.no), x + pad - 1 * MM, y + pad + 4 * MM + fs * 0.8);
    g.font = `800 ${Math.round(6 * MM)}px Nunito, Arial, sans-serif`;
    const lines = wrap(g, b.name || '', lw - 2 * pad, 2);
    let ty = y + lh - pad - (b.place ? 7 * MM : 0) - (lines.length - 1) * 7 * MM;
    for (const l of lines) { g.fillText(l, x + pad, ty); ty += 7 * MM; }
    if (b.place) { g.fillStyle = '#4b5563'; g.font = `700 ${Math.round(4.6 * MM)}px Nunito, Arial, sans-serif`; g.fillText(wrap(g, b.place, lw - 2 * pad, 1)[0] || '', x + pad, y + lh - pad); }
    if (qr) {
      const q = window.qrcode(0, 'M'); q.addData(boxLink(b.no)); q.make();
      const n = q.getModuleCount(), cell = Math.floor(qr / (n + 2)), size = cell * (n + 2), qx = x + lw - pad - size, qy = y + pad;
      g.fillStyle = '#fff'; g.fillRect(qx, qy, size, size); g.fillStyle = '#000';
      for (let r = 0; r < n; r++) for (let cc = 0; cc < n; cc++) if (q.isDark(r, cc)) g.fillRect(qx + (cc + 1) * cell, qy + (r + 1) * cell, cell, cell);
    }
  });
  const jpg = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
  return {w: c.width, h: c.height, bytes: new Uint8Array(await jpg.arrayBuffer())};
}
function wrap(g, text, maxW, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean), out = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width <= maxW) line = t; else { if (line) out.push(line); line = w; } if (out.length === maxLines) break; }
  if (line && out.length < maxLines) out.push(line);
  if (out.length === maxLines && words.join(' ') !== out.join(' ')) { let l = out[maxLines - 1]; while (l && g.measureText(l + '…').width > maxW) l = l.slice(0, -1); out[maxLines - 1] = l + '…'; }
  return out;
}
/* najprostszy PDF: każda strona to obraz JPEG na całą kartkę A4 */
export function makePdf(pages) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'.replace(/[\u0080-\u00ff]/g, '')); push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const np = pages.length, kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${np} >>`));
  pages.forEach((p, i) => {
    const pn = 3 + i * 3, cn = pn + 1, im = pn + 2, cs = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
    obj(pn, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${cn} 0 R >>`));
    obj(cn, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(im, () => { push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`); push(p.bytes); push('\nendstream'); });
  });
  const n = 3 + np * 3, xref = len;
  push(`xref\n0 ${n}\n0000000000 65535 f \n` + offs.slice(1, n).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

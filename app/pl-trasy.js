/* „Plany” › 🥾 Trasy: trasy piesze i rowerowe wokół Szczecina, filtry, „Losuj na dziś”, przejścia z oceną i zdjęciem, kilometry w roku.

   pl_routes/{id}: name, mode ('pieszo'|'rower'), km (długość), min (czas w minutach ze źródła albo wpisany; brak = szacunek „ok.”), up (podejścia, m),
     difficulty, surface, start, access (parking albo dojazd), best (najlepsza pora), note, link (tylko https, źródło albo mapa), source, checked (RRRR-MM-DD),
     starter (klucz trasy startowej z dom-zasady.js; dokument ma wtedy id 'start-<klucz>', więc dwa telefony nie dodadzą jej dwa razy),
     walks [{id, date, with ['a','b', inne imiona], km, rating (1–5), note, photo {assetId, thumbId, sha}}]
   Przebieg trasy: tylko link, bez map w aplikacji. Pogoda: z dokumentu weather/szczecin, tylko gdy prognoza jest aktualna. */
import {esc, live, one, on, add, patch, remove, toast, success, sheet, closeSheet, empty, pname, fmtD, today, plural, safeUrl, uid, norm, pickFiles, uploadPhoto, blob, me} from './wspolne.js';
import {ROUTES, ROUTES_CHECKED, PACE_KMH} from './dom-zasady.js';

export const COLS = ['pl_routes', 'weather', 'dom_settings'];
export const MODES = [['pieszo', '🥾', 'Pieszo'], ['rower', '🚲', 'Rowerem']];

/* ---------- czyste funkcje (testowane) ---------- */
export const minutes = r => r.min || (r.km ? Math.round(r.km / (PACE_KMH[r.mode] || 4) * 60) : null);
export const timeTxt = r => { const m = minutes(r); if (!m) return ''; const t = `${Math.floor(m / 60) ? Math.floor(m / 60) + ' h' : ''}${m % 60 ? ' ' + m % 60 + ' min' : ''}`.trim(); return r.min ? t : 'ok. ' + t; };
export function filter(list, f = {}) {
  return list.filter(r => (!f.mode || r.mode === f.mode) && (!f.maxKm || (r.km || 0) <= f.maxKm) && (!f.maxMin || (minutes(r) || 0) <= f.maxMin));
}
export const yearKm = (list, y) => list.reduce((s, r) => s + (r.walks || []).filter(w => String(w.date || '').startsWith(String(y))).reduce((a, w) => a + (Number(w.km ?? r.km) || 0), 0), 0);
export const avgRating = r => { const v = (r.walks || []).map(w => w.rating).filter(Boolean); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null; };
/* losowanie: najpierw trasy jeszcze nieprzejściowe albo dawno (rnd do testów) */
export function pick(list, rnd = Math.random) {
  if (!list.length) return null;
  const last = r => (r.walks || []).map(w => w.date).sort().pop() || '';
  const fresh = list.filter(r => !last(r)), pool = fresh.length ? fresh : [...list].sort((a, b) => last(a).localeCompare(last(b))).slice(0, Math.max(1, Math.ceil(list.length / 2)));
  return pool[Math.floor(rnd() * pool.length)];
}
/* prognoza na dziś, tylko gdy aktualna (aktualizacja w ciągu 36 h i jest wpis na dziś) */
export function todayWeather(w, d = today(), now = Date.now()) {
  if (!w?.updatedAt || now - new Date(w.updatedAt).getTime() > 36 * 3600e3) return null;
  return (w.days || []).find(x => x.date === d) || null;
}
const wTxt = x => x ? `${x.text || ''}, ${Math.round(x.tmin)}…${Math.round(x.tmax)}°C${x.rainProb != null ? `, deszcz ${x.rainProb}%` : ''}${x.windMax != null ? `, wiatr do ${Math.round(x.windMax)} m/s` : ''}` : '';

/* ---------- dane ---------- */
const routes = () => live('pl_routes').sort((a, b) => (a.km || 0) - (b.km || 0));
export function search(q) {
  const k = norm(q); if (!k) return [];
  return routes().filter(r => norm([r.name, r.start, r.note, r.surface, ...(r.walks || []).map(w => w.note)].join(' ')).includes(k))
    .map(r => ({icon: r.mode === 'rower' ? '🚲' : '🥾', title: r.name, sub: ['Trasa', r.km ? String(r.km).replace('.', ',') + ' km' : '', timeTxt(r)].filter(Boolean).join(' · '), open: () => routeSheet(r)}));
}
export function tasks() { return []; }
async function addStarters() {
  const have = new Set(live('pl_routes').map(r => r.starter).concat(routes().map(r => r.id)));
  const todo = ROUTES.filter(r => !have.has(r.key) && !one('pl_routes', 'start-' + r.key));
  try { for (const r of todo) { const {key, ...rest} = r; await add('pl_routes', {...rest, starter: key, checked: ROUTES_CHECKED, walks: []}, 'start-' + key); } success(todo.length ? `Dodano ${todo.length} ${plural(todo.length, 'trasę', 'trasy', 'tras')}` : 'Trasy startowe już są'); }
  catch { toast('Nie udało się dodać tras.', {bad: true}); }
}

/* ---------- widok ---------- */
let host = null, offs = [], F = {mode: null, maxKm: null, maxMin: null};
export function render(el) { host = el; for (const f of offs) f(); offs = COLS.map(c => on(c, draw)); draw(); }
export function leave() { for (const f of offs) f(); offs = []; host = null; }
export function fab() { routeSheet(); }
export function click(e) {
  const b = e.target.closest('[data-route],[data-fm],[data-fk],[data-ft],[data-rand],[data-starters]'); if (!b || !host?.contains(b)) return false; const d = b.dataset;
  if (d.route) routeSheet(one('pl_routes', d.route));
  else if (d.fm !== undefined) { F.mode = F.mode === d.fm ? null : d.fm || null; draw(); }
  else if (d.fk !== undefined) { F.maxKm = Number(d.fk) || null; draw(); }
  else if (d.ft !== undefined) { F.maxMin = Number(d.ft) || null; draw(); }
  else if (d.rand !== undefined) randomSheet();
  else if (d.starters !== undefined) addStarters();
  return true;
}
const chip = (attr, v, cur, label) => `<button type="button" class="dom-chip" data-${attr}="${v}" aria-pressed="${String(cur ?? '') === String(v)}">${label}</button>`;
function draw() {
  if (!host?.isConnected) return;
  const all = routes(), list = filter(all, F), y = new Date().getFullYear(), km = yearKm(all, y), walks = all.reduce((s, r) => s + (r.walks || []).filter(w => String(w.date).startsWith(String(y))).length, 0), w = todayWeather(one('weather', 'szczecin'));
  const missing = ROUTES.filter(r => !one('pl_routes', 'start-' + r.key)).length;
  host.innerHTML = `<div class="dom-kpis"><div class="dom-kpi"><div class="l">Km w ${y}</div><div class="v">${String(Math.round(km * 10) / 10).replace('.', ',')}</div></div><div class="dom-kpi"><div class="l">Wyjścia</div><div class="v">${walks}</div></div><div class="dom-kpi"><div class="l">Trasy</div><div class="v">${all.length}</div></div></div>
    ${w ? `<div class="dom-card info"><span class="dom-mini">Dziś w Szczecinie: ${esc(wTxt(w))}</span></div>` : ''}
    <div class="dom-chips" aria-label="Pieszo czy rowerem">${chip('fm', '', F.mode, 'Wszystkie')}${MODES.map(([k, ic, l]) => chip('fm', k, F.mode, ic + ' ' + l)).join('')}</div>
    <div class="dom-chips" aria-label="Do ilu km">${chip('fk', '', F.maxKm, 'Każda długość')}${[5, 10, 20, 50].map(k => chip('fk', k, F.maxKm, 'do ' + k + ' km')).join('')}</div>
    <div class="dom-chips" aria-label="Ile mam czasu">${chip('ft', '', F.maxMin, 'Dowolny czas')}${[[60, '1 h'], [120, '2 h'], [240, '4 h'], [480, '8 h']].map(([m, l]) => chip('ft', m, F.maxMin, 'mam ' + l)).join('')}</div>
    <button type="button" class="dom-btn pri" data-rand ${list.length ? '' : 'disabled'}>🎲 Losuj na dziś</button>
    ${list.map(r => { const a = avgRating(r), n = (r.walks || []).length;
      return `<button type="button" class="dom-card" data-route="${esc(r.id)}" style="text-align:left"><div class="dom-r1"><b>${r.mode === 'rower' ? '🚲' : '🥾'} ${esc(r.name)}</b><span class="dom-badge">${r.km ? esc(String(r.km).replace('.', ',')) + ' km' : '? km'}</span></div>
        <span class="dom-mini">${esc([timeTxt(r), r.difficulty, r.start].filter(Boolean).join(' · '))}</span>${n ? `<span class="dom-mini">✓ ${n} ${plural(n, 'raz', 'razy', 'razy')}${a ? ' · ' + '★'.repeat(Math.round(a)) : ''}</span>` : ''}</button>`; }).join('')}
    ${!list.length && all.length ? `<div class="dom-card">${empty('Nic nie pasuje', 'Zmień filtry: dłuższy czas albo więcej kilometrów.', 'lupa')}</div>` : ''}
    ${!all.length ? `<div class="dom-card">${empty('Brak tras', 'Dodaj trasy startowe ze sprawdzonych źródeł albo własną przyciskiem ＋.', 'window')}</div>` : ''}
    ${missing ? `<div class="dom-card info"><b>Trasy startowe (${missing})</b><span class="dom-mini">Szlaki z mapa-turystyczna.pl i trasy rowerowe z portalu województwa rowery.wzp.pl, sprawdzone ${esc(fmtD(ROUTES_CHECKED))}. Długość i czas tylko ze źródła; resztę uzupełnisz po przejściu.</span><button type="button" class="dom-btn sm" data-starters>＋ Dodaj trasy startowe</button></div>` : ''}`;
}

/* ---------- losowanie ---------- */
function randomSheet() {
  const list = filter(routes(), F); let r = pick(list); if (!r) return;
  const w = todayWeather(one('weather', 'szczecin'));
  const el = sheet({title: '🎲 Na dziś', body: '<div data-rb></div>', foot: `<button type="button" class="dom-btn" data-again>🎲 Inna</button><button type="button" class="dom-btn pri" data-open>Otwórz trasę</button>`});
  const fill = () => { el.querySelector('[data-rb]').innerHTML = `<div class="dom-card ok"><b>${r.mode === 'rower' ? '🚲' : '🥾'} ${esc(r.name)}</b><span class="dom-mini">${esc([r.km ? String(r.km).replace('.', ',') + ' km' : '', timeTxt(r), r.start].filter(Boolean).join(' · '))}</span>${r.note ? `<span class="dom-mini">${esc(r.note)}</span>` : ''}</div>
    ${w ? `<div class="dom-card info"><span class="dom-mini">Pogoda dziś: ${esc(wTxt(w))}${w.rainProb >= 60 ? '. Duża szansa deszczu: weź kurtkę albo wybierz krótszą trasę.' : ''}</span></div>` : '<span class="dom-mini">Brak aktualnej prognozy.</span>'}`; };
  fill();
  el.addEventListener('click', e => { if (e.target.closest('[data-again]')) { const others = list.filter(x => x.id !== r.id); if (others.length) { r = pick(others); fill(); } else toast('To jedyna pasująca trasa.'); } else if (e.target.closest('[data-open]')) routeSheet(r); });
}

/* ---------- karta trasy ---------- */
const fld = (label, inner) => `<label class="dom-fld"><span>${label}</span>${inner}</label>`;
const inp = (k, v, extra = '') => `<input data-f="${k}" value="${esc(v ?? '')}" ${extra}>`;
export function routeSheet(r0) {
  const isNew = !r0?.id; const r = JSON.parse(JSON.stringify(r0 || {mode: 'pieszo', walks: []})); r.walks = r.walks || [];
  const el = sheet({title: isNew ? 'Nowa trasa' : r.name, body: '<div data-rt style="display:flex;flex-direction:column;gap:12px"></div>',
    foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const body = el.querySelector('[data-rt]');
  const read = () => { for (const i of body.querySelectorAll('[data-f]')) { const k = i.dataset.f, v = i.value.trim(); r[k] = ['km', 'up'].includes(k) ? (v ? Number(v.replace(',', '.')) : null) : k === 'min' ? (v ? Math.round(Number(v.replace(',', '.')) * 60) : null) : v || null; } };
  const draw = () => {
    const y = new Date().getFullYear(), link = safeUrl(r.link);
    body.innerHTML = `${fld('Nazwa', inp('name', r.name, 'autocomplete="off"'))}
      <div class="dom-seg" role="group">${MODES.map(([k, ic, l]) => `<button type="button" data-mode="${k}" aria-pressed="${r.mode === k}">${ic} ${l}</button>`).join('')}</div>
      <div class="dom-g2">${fld('Długość (km)', inp('km', r.km != null ? String(r.km).replace('.', ',') : '', 'inputmode="decimal"'))}${fld('Czas (h)', inp('min', r.min ? String(Math.round(r.min / 6) / 10).replace('.', ',') : '', `inputmode="decimal" placeholder="${esc(r.km ? timeTxt({...r, min: null}) : '')}"`))}</div>
      <div class="dom-g2">${fld('Trudność', inp('difficulty', r.difficulty, 'placeholder="np. łatwa"'))}${fld('Podejścia (m)', inp('up', r.up, 'inputmode="numeric"'))}</div>
      ${fld('Nawierzchnia', inp('surface', r.surface, 'placeholder="np. asfalt, szuter, leśna ścieżka"'))}
      ${fld('Start', inp('start', r.start))}
      ${fld('Parking albo dojazd', inp('access', r.access))}
      ${fld('Najlepsza pora', inp('best', r.best, 'placeholder="np. wiosną, rano"'))}
      ${fld('Link do mapy albo opisu (https)', inp('link', r.link, 'inputmode="url" placeholder="https://"'))}
      ${link ? `<a class="dom-btn sm" href="${esc(link)}" target="_blank" rel="noopener">🗺️ Otwórz przebieg${r.source ? ' (' + esc(r.source) + ')' : ''}</a>` : ''}
      ${r.checked ? `<span class="dom-mini">Dane ze źródła sprawdzone ${esc(fmtD(r.checked))}. Oznakowanie mogło się zmienić.</span>` : ''}
      ${fld('Notatka', `<textarea data-f="note" rows="2">${esc(r.note || '')}</textarea>`)}
      ${!isNew ? `<div class="dom-h2">Przejścia</div>
        ${r.walks.length ? [...r.walks].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(w => `<div class="dom-card"><div class="dom-r1"><b>${esc(fmtD(w.date))}${w.rating ? ' · ' + '★'.repeat(w.rating) : ''}</b><button type="button" class="dom-btn sm" data-rmw="${w.id}" aria-label="Usuń przejście">×</button></div>
          <span class="dom-mini">${esc([w.km != null ? String(w.km).replace('.', ',') + ' km' : '', (w.with || []).map(x => x === 'a' || x === 'b' ? pname(x) : x).join(', '), w.note].filter(Boolean).join(' · '))}</span>${w.photo?.thumbId ? `<img class="dom-ph" src="${esc(blob(w.photo.thumbId))}" alt="Zdjęcie z trasy" style="width:96px;height:96px;object-fit:cover;border-radius:12px">` : ''}</div>`).join('') : '<span class="dom-mini">Jeszcze nie przeszliście tej trasy.</span>'}
        <button type="button" class="dom-btn" data-walk>✓ Przeszliśmy</button>
        <span class="dom-mini">W ${y}: ${String(Math.round(yearKm([r], y) * 10) / 10).replace('.', ',')} km na tej trasie.</span>
        <button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń trasę</button>` : ''}`;
  };
  draw();
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.mode) { read(); r.mode = d.mode; return draw(); }
    if (d.walk !== undefined) { read(); return walkSheet(r, () => routeSheet(one('pl_routes', r.id))); }
    if (d.rmw) { await patch('pl_routes', r.id, {walks: (one('pl_routes', r.id)?.walks || []).filter(w => w.id !== d.rmw)}); r.walks = r.walks.filter(w => w.id !== d.rmw); toast('Usunięto przejście.'); return draw(); }
    if (d.del !== undefined) { closeSheet(); remove('pl_routes', r.id, 'Usunięto trasę'); return; }
    if (d.ok !== undefined) {
      read();
      if (!r.name) { toast('Wpisz nazwę trasy.', {bad: true}); return; }
      const bad = [...body.querySelectorAll('[data-f=km],[data-f=min],[data-f=up]')].find(i => i.value.trim() && !(Number(i.value.replace(',', '.')) >= 0)); if (bad) { toast('Wpisz liczbę, np. 7,5.', {bad: true}); bad.focus(); return; }
      if (r.link && !safeUrl(r.link)) { toast('Link musi zaczynać się od https://', {bad: true}); return; }
      const data = {name: r.name, mode: r.mode, km: r.km ?? null, min: r.min ?? null, up: r.up ?? null, difficulty: r.difficulty, surface: r.surface, start: r.start, access: r.access, best: r.best, link: r.link ? safeUrl(r.link) : null, note: r.note};
      try { if (isNew) await add('pl_routes', {...data, walks: []}); else { const cur = one('pl_routes', r.id) || {}; const df = Object.fromEntries(Object.entries(data).filter(([k, v]) => (v ?? null) !== (cur[k] ?? null))); if (Object.keys(df).length) await patch('pl_routes', r.id, df); }
        closeSheet(); success(isNew ? 'Dodano trasę' : 'Zapisano'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
    }
  });
}
function walkSheet(r, back) {
  const w = {id: uid(), date: today(), with: [me() || 'a'], km: r.km ?? null, rating: 0, note: '', photo: null};
  const el = sheet({title: '✓ Przeszliśmy: ' + r.name, body: '<div data-wb style="display:flex;flex-direction:column;gap:12px"></div>',
    foot: `<button type="button" class="dom-btn" data-back>Wróć</button><button type="button" class="dom-btn pri" data-save>Zapisz</button>`});
  const body = el.querySelector('[data-wb]');
  const read = () => { w.date = body.querySelector('[data-w=date]').value || today(); const k = body.querySelector('[data-w=km]').value.trim(); w.km = k ? Number(k.replace(',', '.')) : null; w.note = body.querySelector('[data-w=note]').value.trim(); w.other = body.querySelector('[data-w=other]').value.trim(); };
  const draw = () => { body.innerHTML = `<div class="dom-g2">${fld('Kiedy', `<input type="date" data-w="date" value="${esc(w.date)}">`)}${fld('Ile km', `<input data-w="km" inputmode="decimal" value="${esc(w.km != null ? String(w.km).replace('.', ',') : '')}">`)}</div>
    <div class="dom-fld"><span>Z kim</span><div class="dom-chips">${['a', 'b'].map(p => `<button type="button" class="dom-chip" data-wp="${p}" aria-pressed="${w.with.includes(p)}">${esc(pname(p))}</button>`).join('')}</div><input data-w="other" value="${esc(w.other || '')}" placeholder="inne osoby, po przecinku"></div>
    <div class="dom-fld"><span>Ocena</span><div class="dom-chips">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="dom-chip" data-wr="${n}" aria-pressed="${w.rating === n}" aria-label="${n} na 5">${'★'.repeat(n)}</button>`).join('')}</div></div>
    ${w.photo ? `<img class="dom-ph" src="${esc(blob(w.photo.thumbId))}" alt="Zdjęcie z trasy" style="width:120px;height:120px;object-fit:cover;border-radius:12px">` : ''}<button type="button" class="dom-btn sm" data-wph>📷 ${w.photo ? 'Zmień zdjęcie' : 'Dodaj zdjęcie'}</button>
    ${fld('Notatka', `<textarea data-w="note" rows="2" placeholder="np. błoto po deszczu, ładne widoki">${esc(w.note)}</textarea>`)}`; };
  draw();
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.wp) { read(); w.with = w.with.includes(d.wp) ? w.with.filter(x => x !== d.wp) : [...w.with, d.wp]; return draw(); }
    if (d.wr) { read(); w.rating = Number(d.wr); return draw(); }
    if (d.wph !== undefined) { read(); const [f] = await pickFiles({camera: true}); if (!f) return; b.disabled = true; try { const u = await uploadPhoto(f); w.photo = {assetId: u.assetId, thumbId: u.thumbId, sha: u.sha}; } catch { toast('Nie udało się wgrać zdjęcia.', {bad: true}); } return draw(); }
    if (d.back !== undefined) return back();
    if (d.save !== undefined) {
      read(); if (w.km != null && !(w.km >= 0)) { toast('Wpisz kilometry liczbą.', {bad: true}); return; }
      const others = (w.other || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 10);
      const entry = {id: w.id, date: w.date, with: [...w.with, ...others], km: w.km, rating: w.rating || null, note: w.note, photo: w.photo};
      try { await patch('pl_routes', r.id, {walks: [...(one('pl_routes', r.id)?.walks || []), entry]}); closeSheet(); success('Zapisano przejście'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
    }
  });
}

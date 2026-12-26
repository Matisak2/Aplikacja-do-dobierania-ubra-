/* „Plany” › 🎯 Cele i treningi.

   pl_goals/{id}          WSPÓLNE cele (who: 'ab'): title, unit, start, target, current (liczby albo null), deadline, steps [{id, text, done}],
                          log [{date, value}], status ('active'|'done'|'dropped'), reviews [{q: '2027-Q1', verdict ('idzie'|'zmienic'|'odpuscic'), note, date}]
   data/users/{id}/{doc}  PRYWATNA część konta (moduł user): cele osobiste {kind: 'goal', who: 'a'|'b', …te same pola},
                          plany treningów {kind: 'tplan', who, name, type ('silownia'|'cardio'|'inne'), exercises [{id, name, kind ('sila'|'dystans'|'czas')}]},
                          treningi {kind: 'tlog', who, date, planId, items [{exId, name, kind, sets [{reps, kg}], km, min}], note}.
   Prywatne wpisy widzi tylko osoba z pola who (wybrana w ⚙️ „Kto używa tego telefonu”). Aplikacja działa na jednym koncie Claude,
   więc technicznie obie osoby mogą je zobaczyć, zmieniając to ustawienie. Bez kalorii i bez porad zdrowotnych.
   Najwyżej 5 aktywnych celów na osobę (osobiste + wspólne). */
import {esc, live, one, on, add, patch, remove, toast, success, sheet, closeSheet, empty, pname, fmtD, today, addDays, plural, uid, norm, me, userId} from './wspolne.js';

export const COLS = ['pl_goals', 'dom_settings'];
export const MAX_ACTIVE = 5;
export const TTYPES = [['silownia', '🏋️', 'Siłownia'], ['cardio', '🏃', 'Cardio'], ['inne', '🧘', 'Inne']];
export const EKINDS = [['sila', 'serie i ciężar'], ['dystans', 'dystans i czas'], ['czas', 'czas']];
export const VERDICTS = [['idzie', '✅', 'Idzie'], ['zmienic', '✏️', 'Zmienić'], ['odpuscic', '🍃', 'Odpuścić']];

/* ---------- czyste funkcje (testowane) ---------- */
export const quarter = d => { const [y, m] = String(d).split('-').map(Number); return `${y}-Q${Math.floor((m - 1) / 3) + 1}`; };
export const quarterStart = d => { const [y, m] = String(d).split('-').map(Number); return `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0')}-01`; };
export function progress(g) {
  const s = Number(g.start), t = Number(g.target), c = Number(g.current);
  if (g.target != null && g.target !== '' && Number.isFinite(t) && t !== (Number.isFinite(s) ? s : 0) && Number.isFinite(c)) { const b = Number.isFinite(s) && g.start != null && g.start !== '' ? s : 0; return Math.max(0, Math.min(1, (c - b) / (t - b))); }
  const st = g.steps || []; return st.length ? st.filter(x => x.done).length / st.length : 0;
}
/* cele aktywne danej osoby: osobiste + wspólne */
export const activeCount = (priv, shared, who) => priv.filter(g => g.kind === 'goal' && g.who === who && g.status !== 'done' && g.status !== 'dropped').length + shared.filter(g => g.status !== 'done' && g.status !== 'dropped').length;
export const needsReview = (g, d) => (g.status || 'active') === 'active' && (g.createdAt || '').slice(0, 10) < quarterStart(d) && !(g.reviews || []).some(r => r.q === quarter(d));
/* wynik jednego ćwiczenia w treningu: najlepszy ciężar, dystans albo czas */
export const best = it => !it ? null : it.kind === 'sila' ? Math.max(0, ...(it.sets || []).map(s => Number(s.kg) || 0)) || null : it.kind === 'dystans' ? Number(it.km) || null : Number(it.min) || null;
export const unitOf = k => k === 'sila' ? 'kg' : k === 'dystans' ? 'km' : 'min';
export const itemTxt = it => !it ? '' : it.kind === 'sila' ? (it.sets || []).filter(s => s.reps || s.kg).map(s => `${s.reps || '?'}×${s.kg != null && s.kg !== '' ? String(s.kg).replace('.', ',') + ' kg' : ''}`).join(', ') : it.kind === 'dystans' ? [it.km ? String(it.km).replace('.', ',') + ' km' : '', it.min ? it.min + ' min' : ''].filter(Boolean).join(' w ') : it.min ? it.min + ' min' : '';
/* historia ćwiczenia po nazwie (z wszystkich planów), od najstarszej */
export function history(logs, name) {
  const k = norm(name), out = [];
  for (const l of [...logs].sort((a, b) => (a.date || '').localeCompare(b.date || ''))) for (const it of l.items || []) if (norm(it.name) === k && best(it)) out.push({date: l.date, v: best(it), it});
  return out;
}
export const record = h => h.reduce((a, x) => !a || x.v > a.v ? x : a, null);
export function lastOf(logs, name, beforeDate = '9999') { const h = history(logs, name).filter(x => x.date < beforeDate); return h[h.length - 1] || null; }

/* ---------- prywatna część bazy ---------- */
let PRIV = null, privOk = null, privWaiters = [];
userId().then(id => { PRIV = id ? 'data/users/' + id : null; privOk = !!id; for (const f of privWaiters) f(); privWaiters = []; }).catch(() => { privOk = false; });
const priv = () => PRIV ? live(PRIV) : [];
/* dla „Na dziś” w Domu: słuchaj prywatnej części, gdy będzie znana */
export function watchPriv(fn) { let off = null, dead = false; const go = () => { if (!dead && PRIV) off = on(PRIV, fn); }; if (privOk === null) privWaiters.push(go); else go(); return () => { dead = true; off?.(); }; }
const mine = kind => priv().filter(x => x.kind === kind && x.who === me());
const shared = () => live('pl_goals');
const goalsOf = who => [...priv().filter(g => g.kind === 'goal' && g.who === who), ...shared()];
const pathOf = g => g.who === 'ab' ? 'pl_goals' : PRIV;

export function tasks(d = today()) {
  const who = me(); if (!who) return [];
  const out = [], all = goalsOf(who).filter(g => (g.status || 'active') === 'active');
  const rev = all.filter(g => needsReview(g, d) && !(g.reviewSnooze > d));
  if (rev.length) out.push({id: 'goal-rev-' + quarter(d), icon: '🎯', text: `Przegląd celów na ${quarter(d).replace('-Q', ', kwartał ')} (${pname(who)}): ${rev.length} ${plural(rev.length, 'cel', 'cele', 'celów')}.`, act: 'Przejrzyj', run: () => reviewSheet(rev),
    snooze: () => Promise.all(rev.map(g => patch(pathOf(g), g.id, {reviewSnooze: addDays(d, 7)}))).then(() => toast('Przypomnę za tydzień.'))});
  for (const g of all) if (g.deadline && g.deadline >= d && g.deadline <= addDays(d, 7) && !(g.snoozeUntil > d)) out.push({id: 'goal-dl-' + g.id, icon: '⏳', text: `Cel „${g.title}”: termin ${fmtD(g.deadline)}, postęp ${Math.round(progress(g) * 100)}%.`, act: 'Otwórz', run: () => goalSheet(g), snooze: () => patch(pathOf(g), g.id, {snoozeUntil: addDays(d, 3)})});
  return out;
}
export function search(q) {
  const k = norm(q), who = me(); if (!k) return [];
  const g = goalsOf(who).filter(x => norm([x.title, ...(x.steps || []).map(s => s.text)].join(' ')).includes(k)).map(x => ({icon: '🎯', title: x.title, sub: `Cel · ${x.who === 'ab' ? 'wspólny' : 'Twój'} · ${Math.round(progress(x) * 100)}%`, open: () => goalSheet(x)}));
  const t = mine('tplan').filter(x => norm([x.name, ...(x.exercises || []).map(e => e.name)].join(' ')).includes(k)).map(x => ({icon: '🏋️', title: x.name, sub: 'Plan treningu', open: () => logSheet(x)}));
  return [...g, ...t];
}

/* ---------- widok ---------- */
let host = null, offs = [], view = 'cele';
export function render(el) {
  host = el; for (const f of offs) f(); offs = COLS.map(c => on(c, draw));
  const sub = () => { if (PRIV && host) offs.push(on(PRIV, draw)); };
  if (privOk === null) privWaiters.push(() => { sub(); draw(); }); else sub();
  draw();
}
export function leave() { for (const f of offs) f(); offs = []; host = null; }
export function fab() { if (view === 'cele') goalSheet(); else if (privOk) planSheet(); else toast('Treningi wymagają prywatnej części konta, która tu nie działa.', {bad: true}); }
export function click(e) {
  const b = e.target.closest('[data-cv],[data-goal],[data-plan],[data-logp],[data-ex],[data-tlog],[data-rev]'); if (!b || !host?.contains(b)) return false; const d = b.dataset;
  if (d.cv) { view = d.cv; draw(); }
  else if (d.goal) { const g = one('pl_goals', d.goal) || (PRIV && one(PRIV, d.goal)); if (g) goalSheet(g); }
  else if (d.plan) planSheet(one(PRIV, d.plan));
  else if (d.logp) logSheet(one(PRIV, d.logp));
  else if (d.tlog) { const l = one(PRIV, d.tlog); logSheet(one(PRIV, l?.planId) || {name: 'Trening', exercises: l?.items?.map(i => ({id: i.exId, name: i.name, kind: i.kind})) || []}, l); }
  else if (d.ex) exerciseSheet(d.ex);
  else if (d.rev !== undefined) reviewSheet(goalsOf(me()).filter(g => needsReview(g, today())));
  return true;
}
const bar = p => `<div class="dom-bar${p >= 1 ? '' : p < 0.25 ? ' low' : ''}"><i style="width:${Math.round(p * 100)}%"></i></div>`;
function draw() {
  if (!host?.isConnected) return;
  const who = me();
  const seg = `<div class="dom-seg" role="group" aria-label="Widok">${[['cele', '🎯 Cele'], ['treningi', '🏋️ Treningi']].map(([k, l]) => `<button type="button" data-cv="${k}" aria-pressed="${view === k}">${l}</button>`).join('')}</div>`;
  if (!who) { host.innerHTML = seg + `<div class="dom-card warn"><b>Kto używa tego telefonu?</b><span class="dom-mini">Wybierz w ⚙️ Ustawieniach, żeby widzieć swoje cele i treningi.</span></div>`; return; }
  const privNote = privOk === false ? `<div class="dom-card warn"><span class="dom-mini">Prywatna część konta nie działa w tym widoku. Widać tylko wspólne cele; osobistych celów i treningów nie da się teraz zapisać.</span></div>` : '';
  if (view === 'cele') {
    const d = today(), g = goalsOf(who), act = g.filter(x => (x.status || 'active') === 'active'), rest = g.filter(x => x.status === 'done' || x.status === 'dropped'), rev = act.filter(x => needsReview(x, d));
    const n = activeCount(priv(), shared(), who);
    const card = x => `<button type="button" class="dom-card" data-goal="${esc(x.id)}" style="text-align:left"><div class="dom-r1"><b>${esc(x.title)}</b><span class="dom-badge">${x.who === 'ab' ? '👫 wspólny' : '🔒 ' + esc(pname(x.who))}</span></div>
      ${bar(progress(x))}<span class="dom-mini">${esc([`${Math.round(progress(x) * 100)}%`, x.target != null && x.target !== '' ? `${String(x.current ?? x.start ?? 0).replace('.', ',')} z ${String(x.target).replace('.', ',')} ${x.unit || ''}`.trim() : '', (x.steps || []).length ? `kroki ${(x.steps || []).filter(s => s.done).length}/${x.steps.length}` : '', x.deadline ? 'do ' + fmtD(x.deadline) : '', x.status === 'done' ? 'osiągnięty' : x.status === 'dropped' ? 'odpuszczony' : ''].filter(Boolean).join(' · '))}</span></button>`;
    host.innerHTML = seg + privNote + `<span class="dom-mini">Widzisz swoje cele (${esc(pname(who))}) i wspólne. Aktywne: ${n} z ${MAX_ACTIVE}.</span>
      ${rev.length ? `<button type="button" class="dom-card warn" data-rev style="text-align:left"><b>🗓️ Przegląd kwartalny</b><span class="dom-mini">${rev.length} ${plural(rev.length, 'cel czeka', 'cele czekają', 'celów czeka')}: idzie, zmienić czy odpuścić?</span></button>` : ''}
      ${act.map(card).join('') || `<div class="dom-card">${empty('Brak celów', 'Dodaj cel na 2027 przyciskiem ＋: wynik do osiągnięcia, termin i małe kroki.', 'coin')}</div>`}
      ${rest.length ? `<div class="dom-h2">Zakończone</div>${rest.map(card).join('')}` : ''}`;
    return;
  }
  const plans = mine('tplan'), logs = mine('tlog').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const names = [...new Set(logs.flatMap(l => (l.items || []).map(i => i.name)).filter(Boolean))];
  host.innerHTML = seg + privNote + (privOk === false ? '' : `<span class="dom-mini">Treningi widzi tylko ${esc(pname(who))}.</span>
    ${plans.length ? `<div class="dom-h2">Zapisz trening</div>${plans.map(p => { const t = TTYPES.find(x => x[0] === p.type) || TTYPES[2]; const last = logs.find(l => l.planId === p.id);
      return `<div class="dom-card"><div class="dom-r1"><b>${t[1]} ${esc(p.name)}</b><button type="button" class="dom-btn sm" data-plan="${esc(p.id)}">Edytuj</button></div><span class="dom-mini">${esc((p.exercises || []).map(e => e.name).join(', '))}${last ? ' · ostatnio ' + esc(fmtD(last.date)) : ''}</span><button type="button" class="dom-btn pri" data-logp="${esc(p.id)}">▶️ Zapisz trening</button></div>`; }).join('')}`
      : `<div class="dom-card">${empty('Brak planów', 'Dodaj plan przyciskiem ＋ (siłownia, cardio albo inne), a potem zapisuj treningi w kilka sekund.', 'coin')}</div>`}
    ${names.length ? `<div class="dom-h2">Postępy i rekordy</div><div class="dom-card">${names.map(nm => { const h = history(logs, nm), r = record(h); return `<button type="button" class="dom-row" data-ex="${esc(nm)}" style="width:100%;text-align:left"><span class="t"><b>${esc(nm)}</b><span class="dom-mini">${h.length} ${plural(h.length, 'trening', 'treningi', 'treningów')}${r ? ` · rekord ${esc(String(r.v).replace('.', ','))} ${unitOf(r.it.kind)} (${esc(fmtD(r.date))})` : ''}</span></span><span>›</span></button>`; }).join('')}</div>` : ''}
    ${logs.length ? `<div class="dom-h2">Ostatnie treningi</div>${logs.slice(0, 12).map(l => `<button type="button" class="dom-card" data-tlog="${esc(l.id)}" style="text-align:left"><b>${esc(fmtD(l.date))} · ${esc(one(PRIV, l.planId)?.name || 'Trening')}</b><span class="dom-mini">${esc((l.items || []).map(i => `${i.name}: ${itemTxt(i)}`).filter(x => !/: $/.test(x)).join(' · '))}</span></button>`).join('')}` : ''}`);
}

/* ---------- karta celu ---------- */
const fld = (label, inner) => `<label class="dom-fld"><span>${label}</span>${inner}</label>`;
const numIn = v => v != null && v !== '' ? String(v).replace('.', ',') : '';
const toNum = v => { const s = String(v ?? '').trim().replace(',', '.'); return s === '' ? null : Number(s); };
export function goalSheet(g0) {
  const who = me(); if (!who) { toast('Wybierz w ⚙️, kto używa tego telefonu.', {bad: true}); return; }
  const isNew = !g0?.id; const g = JSON.parse(JSON.stringify(g0 || {who: privOk ? who : 'ab', status: 'active', steps: [], log: [], reviews: [], deadline: '2027-12-31'}));
  g.steps = g.steps || []; g.log = g.log || [];
  const el = sheet({title: isNew ? 'Nowy cel' : g.title, body: '<div data-gb style="display:flex;flex-direction:column;gap:12px"></div>', foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const body = el.querySelector('[data-gb]');
  const read = () => { for (const i of body.querySelectorAll('[data-f]')) { const k = i.dataset.f; g[k] = ['start', 'target', 'current'].includes(k) ? toNum(i.value) : i.value.trim(); } for (const i of body.querySelectorAll('[data-st]')) { const s = g.steps.find(x => x.id === i.dataset.st); if (s) s.text = i.value.trim(); } };
  const draw = () => {
    body.innerHTML = `${fld('Cel', `<input data-f="title" value="${esc(g.title || '')}" placeholder="np. Przebiec 10 km" autocomplete="off">`)}
      <div class="dom-fld"><span>Czyj</span><div class="dom-seg" role="group">${(privOk ? [[who, '🔒 Mój (' + pname(who) + ')'], ['ab', '👫 Wspólny']] : [['ab', '👫 Wspólny']]).map(([k, l]) => `<button type="button" data-own="${k}" aria-pressed="${g.who === k}" ${!isNew ? 'disabled' : ''}>${esc(l)}</button>`).join('')}</div>${g.who !== 'ab' ? '<span class="dom-mini">Mój cel widzi tylko osoba wybrana w ⚙️ na tym telefonie.</span>' : ''}</div>
      <div class="dom-card"><b>Mierzalny wynik</b><div class="dom-g2">${fld('Start', `<input data-f="start" inputmode="decimal" value="${esc(numIn(g.start))}" placeholder="np. 0">`)}${fld('Cel', `<input data-f="target" inputmode="decimal" value="${esc(numIn(g.target))}" placeholder="np. 10">`)}</div>
        <div class="dom-g2">${fld('Jednostka', `<input data-f="unit" value="${esc(g.unit || '')}" placeholder="np. km, książek, zł">`)}${fld('Teraz', `<input data-f="current" inputmode="decimal" value="${esc(numIn(g.current))}">`)}</div>
        ${g.log.length ? `<span class="dom-mini">Historia: ${esc(g.log.slice(-6).map(x => `${fmtD(x.date)}: ${numIn(x.value)}`).join(' · '))}</span>` : ''}</div>
      ${fld('Termin', `<input type="date" data-f="deadline" value="${esc(g.deadline || '')}">`)}
      <div class="dom-card"><b>Małe kroki</b>${g.steps.map(s => `<div class="dom-r1"><button type="button" class="dom-tgl" role="switch" data-sd="${s.id}" aria-checked="${!!s.done}" aria-label="Zrobione"></button><input data-st="${s.id}" value="${esc(s.text)}" style="flex:1"><button type="button" class="dom-btn sm" data-rms="${s.id}" aria-label="Usuń krok">×</button></div>`).join('')}
        <div class="dom-r1"><input data-newst placeholder="np. 3 razy w tygodniu po 30 min" style="flex:1"><button type="button" class="dom-btn sm" data-adds>＋</button></div></div>
      <div data-prog>${bar(progress(g))}<span class="dom-mini">Postęp: ${Math.round(progress(g) * 100)}%</span></div>
      ${(g.reviews || []).length ? `<span class="dom-mini">Przeglądy: ${esc(g.reviews.map(r => `${r.q.replace('-Q', ' Q')}: ${(VERDICTS.find(v => v[0] === r.verdict) || [, , r.verdict])[2]}${r.note ? ' (' + r.note + ')' : ''}`).join(' · '))}</span>` : ''}
      ${!isNew ? `<div class="dom-g2">${g.status === 'active' || !g.status ? '<button type="button" class="dom-btn" data-st2="done">🏆 Osiągnięty</button><button type="button" class="dom-btn" data-st2="dropped">🍃 Odpuść</button>' : '<button type="button" class="dom-btn" data-st2="active">↩️ Wróć do aktywnych</button>'}</div><button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń cel</button>` : ''}`;
  };
  draw();
  /* przy wpisywaniu liczb odświeżam tylko pasek postępu (przerysowanie całości zabrałoby fokus z pola, w które ktoś właśnie stuknął) */
  body.addEventListener('input', e => { if (e.target.matches('[data-f=current],[data-f=target],[data-f=start]')) { read(); body.querySelector('[data-prog]').innerHTML = `${bar(progress(g))}<span class="dom-mini">Postęp: ${Math.round(progress(g) * 100)}%</span>`; } });
  const limitOk = (owner, st) => { if (st && st !== 'active') return true; const n = owner === 'ab' ? Math.max(activeCount(priv(), shared(), 'a'), activeCount(priv(), shared(), 'b')) : activeCount(priv(), shared(), owner); return n < MAX_ACTIVE; };
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.own) { read(); g.who = d.own; return draw(); }
    if (d.sd) { read(); const s = g.steps.find(x => x.id === d.sd); s.done = !s.done; return draw(); }
    if (d.rms) { read(); g.steps = g.steps.filter(x => x.id !== d.rms); return draw(); }
    if (d.adds !== undefined) { read(); const v = body.querySelector('[data-newst]').value.trim(); if (v) g.steps.push({id: uid(), text: v.slice(0, 120), done: false}); return draw(); }
    if (d.st2) { if (d.st2 === 'active' && !limitOk(g.who)) { toast(`Masz już ${MAX_ACTIVE} aktywnych celów. Zakończ albo odpuść któryś.`, {bad: true}); return; } await patch(pathOf(g), g.id, {status: d.st2}); closeSheet(); success(d.st2 === 'done' ? 'Brawo! Cel osiągnięty' : d.st2 === 'dropped' ? 'Odpuszczony. Też dobra decyzja.' : 'Cel znowu aktywny'); return; }
    if (d.del !== undefined) { closeSheet(); remove(pathOf(g), g.id, 'Usunięto cel'); return; }
    if (d.ok !== undefined) {
      read(); if (!g.title) { toast('Wpisz, jaki to cel.', {bad: true}); return; }
      const bad = ['start', 'target', 'current'].find(k => g[k] != null && !Number.isFinite(g[k])); if (bad) { toast('Wpisz liczbę, np. 10 albo 2,5.', {bad: true}); return; }
      if (g.target == null && !g.steps.length) { toast('Dodaj liczbę do osiągnięcia albo małe kroki, żeby było widać postęp.', {bad: true}); return; }
      if (g.who !== 'ab' && !PRIV) { toast('Prywatna część konta nie działa. Zapisz cel jako wspólny.', {bad: true}); return; }
      const cur = isNew ? {} : (one(pathOf(g), g.id) || {});
      if (!isNew && g.current != null && g.current !== cur.current) g.log = [...g.log, {date: today(), value: g.current}].slice(-60);
      if (isNew && g.current != null) g.log = [{date: today(), value: g.current}];
      const data = {title: g.title.slice(0, 120), who: g.who, unit: g.unit || '', start: g.start, target: g.target, current: g.current ?? g.start ?? null, deadline: g.deadline || null, steps: g.steps.filter(s => s.text), log: g.log, status: g.status || 'active', reviews: g.reviews || [], ...(g.who !== 'ab' ? {kind: 'goal'} : {})};
      if (isNew && !limitOk(g.who)) { toast(`Najwyżej ${MAX_ACTIVE} aktywnych celów na osobę. Zakończ albo odpuść któryś.`, {bad: true}); return; }
      try { if (isNew) await add(pathOf(g), data); else { const df = Object.fromEntries(Object.entries(data).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(cur[k] ?? null))); if (Object.keys(df).length) await patch(pathOf(g), g.id, df); }
        closeSheet(); success(isNew ? 'Dodano cel' : 'Zapisano'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
    }
  });
}
/* przegląd kwartalny: dla każdego celu idzie / zmienić / odpuścić */
export function reviewSheet(list) {
  if (!list?.length) { toast('Wszystkie cele przejrzane w tym kwartale.'); return; }
  const q = quarter(today()), pick = {};
  const el = sheet({title: `🗓️ Przegląd: ${q.replace('-Q', ', kwartał ')}`, body: `<p class="dom-mini">Przy każdym celu wybierz jedno. „Odpuścić” przenosi cel do zakończonych, „Zmienić” otworzy cel do poprawy.</p>${list.map(g => `<div class="dom-card"><b>${esc(g.title)}</b>${bar(progress(g))}<span class="dom-mini">${Math.round(progress(g) * 100)}%${g.deadline ? ' · do ' + esc(fmtD(g.deadline)) : ''}</span><div class="dom-chips">${VERDICTS.map(([k, ic, l]) => `<button type="button" class="dom-chip" data-v="${esc(g.id)}.${k}" aria-pressed="false">${ic} ${l}</button>`).join('')}</div><input data-vn="${esc(g.id)}" placeholder="krótka notatka (opcjonalnie)"></div>`).join('')}`,
    foot: `<button type="button" class="dom-btn" data-close>Później</button><button type="button" class="dom-btn pri" data-ok>Zapisz przegląd</button>`});
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-v]');
    if (b) { const [id, v] = b.dataset.v.split('.'); pick[id] = v; for (const x of el.querySelectorAll(`[data-v^="${CSS.escape(id)}."]`)) x.setAttribute('aria-pressed', String(x === b)); return; }
    if (!e.target.closest('[data-ok]')) return;
    const done = list.filter(g => pick[g.id]); if (!done.length) { toast('Wybierz coś przy przynajmniej jednym celu.', {bad: true}); return; }
    try {
      for (const g of done) { const note = el.querySelector(`[data-vn="${CSS.escape(g.id)}"]`).value.trim().slice(0, 200); const cur = one(pathOf(g), g.id) || g;
        await patch(pathOf(g), g.id, {reviews: [...(cur.reviews || []), {q, verdict: pick[g.id], note, date: today()}], ...(pick[g.id] === 'odpuscic' ? {status: 'dropped'} : {})}); }
      closeSheet(); success('Przegląd zapisany');
      const ch = done.find(g => pick[g.id] === 'zmienic'); if (ch) setTimeout(() => goalSheet(one(pathOf(ch), ch.id) || ch), 300);
    } catch { toast('Nie udało się zapisać.', {bad: true}); }
  });
}

/* ---------- treningi ---------- */
export function planSheet(p0) {
  if (!PRIV) { toast('Treningi wymagają prywatnej części konta.', {bad: true}); return; }
  const isNew = !p0?.id; const p = JSON.parse(JSON.stringify(p0 || {type: 'silownia', exercises: []})); p.exercises = p.exercises || [];
  const el = sheet({title: isNew ? 'Nowy plan treningu' : p.name, body: '<div data-pb style="display:flex;flex-direction:column;gap:12px"></div>', foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const body = el.querySelector('[data-pb]');
  const read = () => { p.name = body.querySelector('[data-f=name]').value.trim(); for (const i of body.querySelectorAll('[data-en]')) { const x = p.exercises.find(e => e.id === i.dataset.en); if (x) x.name = i.value.trim(); } for (const i of body.querySelectorAll('[data-ek]')) { const x = p.exercises.find(e => e.id === i.dataset.ek); if (x) x.kind = i.value; } };
  const draw = () => { body.innerHTML = `${fld('Nazwa', `<input data-f="name" value="${esc(p.name || '')}" placeholder="np. Siłownia A" autocomplete="off">`)}
    <div class="dom-seg" role="group">${TTYPES.map(([k, ic, l]) => `<button type="button" data-ty="${k}" aria-pressed="${p.type === k}">${ic} ${l}</button>`).join('')}</div>
    <div class="dom-card"><b>Ćwiczenia</b>${p.exercises.map(x => `<div class="dom-r1"><input data-en="${x.id}" value="${esc(x.name || '')}" placeholder="np. Przysiad" style="flex:1"><select data-ek="${x.id}" aria-label="Co zapisuję">${EKINDS.map(([k, l]) => `<option value="${k}"${x.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="dom-btn sm" data-rme="${x.id}" aria-label="Usuń">×</button></div>`).join('')}
      <button type="button" class="dom-btn sm" data-adde>＋ Ćwiczenie</button></div>
    ${!isNew ? '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń plan</button>' : ''}`; };
  draw();
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.ty) { read(); p.type = d.ty; if (!p.exercises.length) p.exercises.push({id: uid(), name: '', kind: d.ty === 'silownia' ? 'sila' : d.ty === 'cardio' ? 'dystans' : 'czas'}); return draw(); }
    if (d.adde !== undefined) { read(); p.exercises.push({id: uid(), name: '', kind: p.type === 'silownia' ? 'sila' : p.type === 'cardio' ? 'dystans' : 'czas'}); return draw(); }
    if (d.rme) { read(); p.exercises = p.exercises.filter(x => x.id !== d.rme); return draw(); }
    if (d.del !== undefined) { closeSheet(); remove(PRIV, p.id, 'Usunięto plan'); return; }
    if (d.ok !== undefined) { read(); const ex = p.exercises.filter(x => x.name); if (!p.name || !ex.length) { toast('Wpisz nazwę planu i przynajmniej jedno ćwiczenie.', {bad: true}); return; }
      const data = {kind: 'tplan', who: p.who || me(), name: p.name.slice(0, 60), type: p.type, exercises: ex};
      try { if (isNew) await add(PRIV, data); else await patch(PRIV, p.id, {name: data.name, type: data.type, exercises: data.exercises}); closeSheet(); success(isNew ? 'Dodano plan' : 'Zapisano'); } catch { toast('Nie udało się zapisać.', {bad: true}); } }
  });
}
/* szybkie zapisanie treningu; podpowiedź z poprzedniego razu przy każdym ćwiczeniu */
export function logSheet(plan, log0) {
  if (!PRIV || !plan) return;
  const logs = mine('tlog'), isNew = !log0?.id, date0 = log0?.date || today();
  const items = (plan.exercises || []).map(x => { const ex = log0?.items?.find(i => i.exId === x.id) || null, last = lastOf(logs, x.name, isNew ? '9999' : date0);
    return ex ? JSON.parse(JSON.stringify(ex)) : {exId: x.id, name: x.name, kind: x.kind, sets: x.kind === 'sila' ? (last?.it.sets?.length ? last.it.sets.map(s => ({reps: s.reps, kg: s.kg})) : [{reps: null, kg: null}]) : [], km: null, min: null}; });
  const el = sheet({title: (isNew ? '▶️ ' : '') + plan.name, body: '<div data-lb style="display:flex;flex-direction:column;gap:12px"></div>', foot: `<button type="button" class="dom-btn" data-close>Anuluj</button><button type="button" class="dom-btn pri" data-ok>Zapisz</button>`});
  const body = el.querySelector('[data-lb]');
  const read = () => { for (const i of body.querySelectorAll('[data-s]')) { const [ei, si, k] = i.dataset.s.split('.'); items[ei].sets[si][k] = toNum(i.value); } for (const i of body.querySelectorAll('[data-v]')) { const [ei, k] = i.dataset.v.split('.'); items[ei][k] = toNum(i.value); } };
  const draw = () => { body.innerHTML = `${fld('Kiedy', `<input type="date" data-date value="${esc(body.querySelector('[data-date]')?.value || date0)}">`)}
    ${items.map((it, ei) => { const last = lastOf(logs, it.name, isNew ? '9999' : date0), rec = record(history(logs, it.name));
      return `<div class="dom-card"><b>${esc(it.name)}</b>${last ? `<span class="dom-mini">Ostatnio (${esc(fmtD(last.date))}): ${esc(itemTxt(last.it))}${rec ? ` · rekord ${esc(String(rec.v).replace('.', ','))} ${unitOf(it.kind)}` : ''}</span>` : '<span class="dom-mini">Pierwszy raz.</span>'}
        ${it.kind === 'sila' ? it.sets.map((s, si) => `<div class="dom-g2">${fld(`Seria ${si + 1}: powtórzenia`, `<input data-s="${ei}.${si}.reps" inputmode="numeric" value="${esc(numIn(s.reps))}">`)}${fld('kg', `<input data-s="${ei}.${si}.kg" inputmode="decimal" value="${esc(numIn(s.kg))}">`)}</div>`).join('') + `<div class="dom-g2"><button type="button" class="dom-btn sm" data-adds="${ei}">＋ Seria</button>${it.sets.length > 1 ? `<button type="button" class="dom-btn sm" data-rms="${ei}">− Seria</button>` : ''}</div>`
          : `<div class="dom-g2">${it.kind === 'dystans' ? fld('Dystans (km)', `<input data-v="${ei}.km" inputmode="decimal" value="${esc(numIn(it.km))}">`) : ''}${fld('Czas (min)', `<input data-v="${ei}.min" inputmode="decimal" value="${esc(numIn(it.min))}">`)}</div>`}</div>`; }).join('')}
    ${fld('Notatka', `<input data-note value="${esc(log0?.note || '')}" placeholder="np. lżej, bo po przerwie">`)}
    ${!isNew ? '<button type="button" class="dom-btn bad sm" data-del style="align-self:center">Usuń trening</button>' : ''}`; };
  draw();
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.adds) { read(); const s = items[d.adds].sets; s.push({...(s[s.length - 1] || {reps: null, kg: null})}); return draw(); }
    if (d.rms) { read(); items[d.rms].sets.pop(); return draw(); }
    if (d.del !== undefined) { closeSheet(); remove(PRIV, log0.id, 'Usunięto trening'); return; }
    if (d.ok !== undefined) {
      read(); const bad = [...body.querySelectorAll('[data-s],[data-v]')].find(i => i.value.trim() && !(toNum(i.value) >= 0)); if (bad) { toast('Wpisz liczbę.', {bad: true}); bad.focus(); return; }
      const out = items.map(it => ({...it, sets: (it.sets || []).filter(s => s.reps != null || s.kg != null)})).filter(it => it.sets.length || it.km != null || it.min != null);
      if (!out.length) { toast('Wpisz wynik przynajmniej jednego ćwiczenia.', {bad: true}); return; }
      const date = body.querySelector('[data-date]').value || today(), note = body.querySelector('[data-note]').value.trim().slice(0, 200);
      const newRec = out.filter(it => { const r = record(history(logs.filter(l => l.id !== log0?.id), it.name)); return r && best(it) > r.v; });
      try { if (isNew) await add(PRIV, {kind: 'tlog', who: me(), date, planId: plan.id || null, items: out, note}); else await patch(PRIV, log0.id, {date, items: out, note});
        closeSheet(); success(newRec.length ? `Nowy rekord: ${newRec.map(x => x.name).join(', ')} 🏆` : 'Trening zapisany'); } catch { toast('Nie udało się zapisać.', {bad: true}); }
    }
  });
}
/* wykres postępów jednego ćwiczenia: jedna linia, rekord podpisany, punkty do stuknięcia; pod spodem lista (tabela) */
export function chartSvg(h, unit) {
  if (h.length < 2) return '';
  const W = 340, H = 150, L = 34, R = 12, T = 18, B = 24, vs = h.map(x => x.v), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo) * 0.15 || 1, y0 = Math.max(0, Math.floor(lo - pad)), y1 = Math.ceil(hi + pad);
  const X = i => L + (W - L - R) * (h.length === 1 ? 0.5 : i / (h.length - 1)), Y = v => T + (H - T - B) * (1 - (v - y0) / (y1 - y0));
  const r = record(h), ri = h.lastIndexOf(r), fmt = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const pts = h.map((x, i) => `${X(i).toFixed(1)},${Y(x.v).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Postęp: od ${fmt(h[0].v)} do ${fmt(h[h.length - 1].v)} ${unit}, rekord ${fmt(r.v)} ${unit}" style="max-width:${W}px;display:block;font:11px system-ui,sans-serif">
    ${[y0, (y0 + y1) / 2, y1].map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" stroke-opacity=".12"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" fill="currentColor" fill-opacity=".6">${fmt(v)}</text>`).join('')}
    <text x="${L}" y="${H - 6}" fill="currentColor" fill-opacity=".6">${esc(fmtD(h[0].date))}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" fill="currentColor" fill-opacity=".6">${esc(fmtD(h[h.length - 1].date))}</text>
    <polyline points="${pts}" fill="none" stroke="var(--a-dk,#c2410c)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${h.map((x, i) => `<g data-pt="${i}" style="cursor:pointer"><circle cx="${X(i)}" cy="${Y(x.v)}" r="14" fill="transparent"/><circle cx="${X(i)}" cy="${Y(x.v)}" r="${i === ri ? 5 : 4}" fill="${i === ri ? 'var(--a-dk,#c2410c)' : '#fff'}" stroke="var(--a-dk,#c2410c)" stroke-width="2"/><title>${esc(fmtD(x.date))}: ${fmt(x.v)} ${unit}</title></g>`).join('')}
    <text x="${Math.min(W - R, Math.max(L, X(ri)))}" y="${Y(r.v) - 9}" text-anchor="${ri === h.length - 1 ? 'end' : ri === 0 ? 'start' : 'middle'}" fill="currentColor" font-weight="700">🏆 ${fmt(r.v)} ${unit}</text></svg>`;
}
function exerciseSheet(name) {
  const logs = mine('tlog'), h = history(logs, name), r = record(h), unit = h[0] ? unitOf(h[0].it.kind) : '';
  const el = sheet({title: '📈 ' + name, body: `${r ? `<div class="dom-kpis"><div class="dom-kpi"><div class="l">Rekord</div><div class="v">${esc(String(r.v).replace('.', ','))} ${unit}</div><div class="s">${esc(fmtD(r.date))}</div></div><div class="dom-kpi"><div class="l">Treningi</div><div class="v">${h.length}</div></div></div>` : ''}
    <div class="dom-card">${chartSvg(h, unit) || '<span class="dom-mini">Wykres pojawi się po dwóch treningach.</span>'}<span class="dom-mini" data-ptinfo>Stuknij punkt, żeby zobaczyć wynik.</span></div>
    <div class="dom-card"><b>Wszystkie wyniki</b>${[...h].reverse().map(x => `<div class="dom-r1"><span>${esc(fmtD(x.date))}</span><span class="dom-mini">${esc(itemTxt(x.it))}${x === r ? ' · 🏆' : ''}</span></div>`).join('')}</div>`});
  el.addEventListener('click', e => { const g = e.target.closest('[data-pt]'); if (g) { const x = h[Number(g.dataset.pt)]; el.querySelector('[data-ptinfo]').textContent = `${fmtD(x.date)}: ${itemTxt(x.it)}`; } });
}

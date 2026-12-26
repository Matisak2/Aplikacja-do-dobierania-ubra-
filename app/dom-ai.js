/* AI w pokoju „Dom” (wbudowane sample, bez kluczy). Działa tylko po naciśnięciu przycisku. Wynik zawsze najpierw do poprawienia,
   zapis dopiero po zatwierdzeniu. AI ma zaznaczać niepewność i nie zmyślać marki, składu ani rozmiaru, których nie widać.
   Do promptów nie trafiają imiona, adresy ani nic prywatnego: tylko opis rzeczy. */
import {use, esc, toast, sheet, closeSheet, blob, safeUrl, parseZl, zl} from './wspolne.js';

let off = false;
export async function ai() { if (off) return null; const s = await use('sample'); return s || null; }
export async function limits() { const s = await ai(); if (!s) return {}; try { return (await s.limits()) || {}; } catch { return {}; } }
async function call(kind, prompt, opts = {}) {
  const s = await ai(); if (!s) throw {code: 'noai'};
  for (let a = 0; a < 2; a++) {
    try { return kind === 'json' ? await s.json(prompt, opts) : await s(prompt, opts); }
    catch (e) {
      if (e?.code === 'not_granted') { off = true; throw e; }
      if (e?.code === 'rate_limited' && a === 0) { toast('Limit AI, czekam chwilę…'); await new Promise(r => setTimeout(r, 5000)); continue; }
      throw e;
    }
  }
}
const why = e => e?.code === 'not_granted' ? 'AI jest wyłączone dla tej strony. Możesz wpisać wszystko ręcznie.' : e?.code === 'rate_limited' ? 'Limit AI na teraz się skończył. Spróbuj później albo wpisz ręcznie.' : 'AI nie odpowiedziało. Wpisz ręcznie albo spróbuj później.';
async function photoBlobs(photos, n = 3) { const out = []; for (const p of (photos || []).slice(0, n)) { try { const r = await fetch(blob(p.assetId)); if (r.ok) out.push(await r.blob()); } catch {} } return out; }
const str = (v, n = 400) => v == null ? '' : String(v).slice(0, n);
const busy = (b, t) => { const o = b?.textContent; if (b) { b.disabled = true; b.textContent = t; } return () => { if (b) { b.disabled = false; b.textContent = o; } }; };

/* ---------- opis ogłoszenia ze zdjęcia (tytuł, opis, słowa kluczowe) ---------- */
export async function describe(s, el, refresh, items) {
  const btn = el.querySelector('[data-x=ai]'), done = busy(btn, 'AI patrzy…');
  const its = items || [];
  const data = its.map(i => ({nazwa: i.name, rodzaj: i.kind, marka: i.brand || null, rozmiar: i.size || null, stan: i.condition || null, wady: i.flaws || null, wymiary_cm: i.dims || null, waga_g: i.weightG || null, sklad: i.materials || null}));
  const prompt = `Piszesz krótkie, uczciwe ogłoszenie sprzedaży używanej rzeczy na polski portal (${s.portal || 'Vinted/OLX'}).
Dane wpisane przez właściciela (są pewne): ${JSON.stringify(data)}.
Zasady: pisz po polsku, prosto, bez wykrzykników i bez przesady. Opis 3–6 krótkich zdań. Wady opisz uczciwie, jeśli są w danych albo wyraźnie widać je na zdjęciu.
NIE wymyślaj marki, składu, rozmiaru ani modelu, jeśli nie ma ich w danych i nie są czytelne na zdjęciu. Nie pisz zdania „chętnie podam wymiary” ani pytań do kupującego.
Odpowiedz JSON: {"title": "do 70 znaków", "desc": "opis", "keywords": "5–10 słów kluczowych po przecinku", "seen": {"brand": "marka czytelna na zdjęciu albo null", "color": "kolor"}, "unsure": ["czego nie jesteś pewien, krótko"]}`;
  try {
    const imgs = (await limits()).images ? await photoBlobs(its.flatMap(i => i.photos || [])) : [];
    const r = await call('json', prompt, {images: imgs.length ? imgs : undefined, modelTier: 'default'});
    done();
    review('✨ Propozycja opisu', [['title', 'Tytuł', str(r?.title, 100)], ['desc', 'Opis', str(r?.desc, 1500), 6], ['keywords', 'Słowa kluczowe', str(r?.keywords, 300)]],
      [...(r?.unsure || []).map(x => 'Niepewne: ' + str(x, 120)), r?.seen?.brand && !its.some(i => i.brand) ? `AI widzi markę „${str(r.seen.brand, 40)}”: sprawdź i wpisz w karcie rzeczy, jeśli się zgadza.` : ''].filter(Boolean),
      vals => { for (const [k, v] of Object.entries(vals)) { const f = el.querySelector(`[data-f="${k}"]`); if (f) f.value = v; } refresh?.(); toast('Wstawione. Zapisz kartę, gdy będzie dobrze.'); });
  } catch (e) { done(); toast(why(e), {bad: true}); }
}

/* ---------- ceny podobnych ofert przez wyszukiwanie w sieci (tylko podpowiedź, ze źródłami) ---------- */
export async function prices(query, el, onPick) {
  const lim = await limits(); if (!lim.webSearch) { toast('Wyszukiwanie w sieci nie działa w tym widoku. Otwórz wyszukiwarkę Vinted lub OLX i wpisz ceny ręcznie.'); return; }
  const btn = el.querySelector('[data-x=aiprice]'), done = busy(btn, 'Szukam ofert…');
  const prompt = `Znajdź w sieci aktualne oferty sprzedaży UŻYWANEJ rzeczy w Polsce (Vinted, OLX, Allegro Lokalnie): „${query}”.
Podaj tylko oferty, które naprawdę widzisz w wynikach, z ceną w złotych i adresem. Nie zgaduj cen. Jeśli nic pewnego nie ma, zwróć pustą listę.
JSON: {"offers": [{"title": "krótko", "price": 49.99, "url": "https://…", "condition": "jeśli podano"}], "note": "krótka uwaga, np. jak bardzo oferty pasują"}`;
  try {
    const r = await call('json', prompt, {webSearch: true, modelTier: 'default'}); done();
    const offers = (r?.offers || []).map(o => ({title: str(o.title, 80), price: Math.round(Number(o.price) * 100), url: safeUrl(o.url), cond: str(o.condition, 40)})).filter(o => o.price > 0 && o.price < 10000000).slice(0, 8);
    const ov = over('🔎 Oferty z sieci', `<p class="dom-mini" style="margin:0">To tylko podpowiedź z wyszukiwania. Sprawdź oferty pod linkami i zostaw zaznaczone tylko te, które naprawdę pasują (ta sama rzecz, podobny stan).</p>
      ${offers.length ? offers.map((o, i) => `<label class="dom-row"><input type="checkbox" data-o="${i}" ${o.url ? 'checked' : ''} style="width:22px;height:22px"><span class="t"><b>${esc(zl(o.price))} · ${esc(o.title)}</b><span class="dom-mini">${esc(o.cond)} ${o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener">źródło</a>` : '(bez linku: nie ufaj)'}</span></span></label>`).join('') : '<p class="dom-p">Nie znalazłem pewnych ofert. Wpisz ceny ręcznie.</p>'}
      ${r?.note ? `<p class="dom-mini">${esc(str(r.note, 300))}</p>` : ''}`,
      `<button type="button" class="dom-btn" data-no>Anuluj</button>${offers.length ? '<button type="button" class="dom-btn pri" data-ok>Wpisz zaznaczone ceny</button>' : ''}`);
    ov.addEventListener('click', e => { if (!e.target.closest('[data-ok]')) return; const pick = [...ov.querySelectorAll('[data-o]:checked')].map(c => offers[Number(c.dataset.o)].price); ov.remove(); onPick?.(pick); });
  } catch (e) { done(); toast(why(e), {bad: true}); }
}

/* ---------- odpowiedź do kupującego ---------- */
export async function reply(s, title, el) {
  const msg = el.querySelector('[data-f=buyer]')?.value.trim(); if (!msg) { toast('Wklej wiadomość od kupującego.', {bad: true}); return; }
  const btn = el.querySelector('[data-x=aireply]'), done = busy(btn, 'Piszę…');
  const prompt = `Napisz krótką, uprzejmą odpowiedź (po polsku, 1–3 zdania) sprzedającego na portalu ${s.portal || ''} do kupującego.
Rzecz: ${title}. Cena: ${s.price ? (s.price / 100) + ' zł' : 'nieznana'}. Najniższa akceptowalna cena: ${s.minPrice ? (s.minPrice / 100) + ' zł' : 'brak'} (NIE zdradzaj jej wprost, możesz zaproponować kwotę nie niższą).
Nie obiecuj niczego, czego nie ma w danych (np. wymiarów, stanu). Wiadomość kupującego: """${msg.slice(0, 800)}"""
Odpowiedz samym tekstem odpowiedzi.`;
  try { const r = await call('text', prompt, {modelTier: 'default'}); done(); const out = el.querySelector('[data-aiout]'); out.hidden = false; out.querySelector('textarea').value = str(r?.text, 1000).trim(); }
  catch (e) { done(); toast(why(e), {bad: true}); }
}

/* ---------- wycena półki: zdjęcie szafki → rzeczy warte sprzedania ---------- */
export async function shelf(file, onAdd) {
  const lim = await limits(); if (!lim.images) { toast('AI nie widzi zdjęć w tym widoku.'); return; }
  toast('AI ogląda zdjęcie…');
  const prompt = `Na zdjęciu jest półka, szafka albo szuflada w polskim domu. Wypisz rzeczy, które WYRAŹNIE widać i które warto sprzedać jako używane (pomiń śmieci i rzeczy codziennego użytku).
Dla każdej: krótka nazwa, orientacyjny przedział ceny używanej w zł (ostrożnie, z pamięci, to tylko szacunek), portal (vinted/olx/allegro) i krótki powód. Jeśli czegoś nie jesteś pewien, napisz to w "unsure".
JSON: {"items": [{"name": "…", "min": 20, "max": 40, "portal": "olx", "why": "…", "unsure": "…albo null"}]}`;
  try {
    const r = await call('json', prompt, {images: [file], modelTier: 'default'});
    const list = (r?.items || []).slice(0, 15).map(i => ({name: str(i.name, 80), min: Math.round(Number(i.min) * 100) || null, max: Math.round(Number(i.max) * 100) || null, portal: ['vinted', 'olx', 'allegro'].includes(i.portal) ? i.portal : 'olx', why: str(i.why, 140), unsure: str(i.unsure, 120)})).filter(i => i.name);
    const sh = sheet({title: '📸 Wycena półki', body: list.length ? `<p class="dom-mini" style="margin:0">Ceny to szacunek AI z pamięci, nie z ofert. Zaznacz, co dodać do sprzedaży (trafi do „Pomysł”).</p>
      ${list.map((i, k) => `<label class="dom-row"><input type="checkbox" data-k="${k}" style="width:22px;height:22px"><span class="t"><b>${esc(i.name)}</b><span class="dom-mini" style="white-space:normal">${i.min ? `ok. ${Math.round(i.min / 100)}–${Math.round((i.max || i.min) / 100)} zł` : 'bez ceny'} · ${esc(i.portal)} · ${esc(i.why)}${i.unsure ? ' · niepewne: ' + esc(i.unsure) : ''}</span></span></label>`).join('')}` : '<p class="dom-p">AI nie znalazło rzeczy wartych sprzedaży. Spróbuj zdjęcia z bliska i przy dobrym świetle.</p>',
      foot: `<button type="button" class="dom-btn" data-close>Zamknij</button>${list.length ? '<button type="button" class="dom-btn pri" data-ok>Dodaj zaznaczone</button>' : ''}`});
    sh.addEventListener('click', async e => { if (!e.target.closest('[data-ok]')) return; const pick = [...sh.querySelectorAll('[data-k]:checked')].map(c => list[Number(c.dataset.k)]); closeSheet(); if (pick.length) await onAdd(pick); });
  } catch (e) { toast(why(e), {bad: true}); }
}

/* ---------- słabe punkty pomysłu na zarobek ---------- */
export async function weak(idea, el) {
  const btn = el.querySelector('[data-weak]'), done = busy(btn, 'AI myśli…');
  const prompt = `Oceń krytycznie pomysł na dodatkowy zarobek osoby prywatnej w Polsce: ${JSON.stringify({pomysl: idea.name, rodzaj: idea.type, cena_zl: idea.price / 100, koszt_zl: idea.cost / 100, godziny_na_sztuke: idea.hours, start_zl: idea.startCost / 100})}.
Wypisz 3–5 słabych punktów i ryzyk (np. czas, konkurencja, przepisy do sprawdzenia, zwroty) oraz 2 tanie sposoby, żeby to sprawdzić w 2 tygodnie.
NIE podawaj zmyślonych liczb o rynku ani statystyk. Jeśli coś zależy od przepisów, napisz „sprawdź w oficjalnym źródle”. Po polsku, krótko, w punktach.`;
  try { const r = await call('text', prompt, {modelTier: 'default'}); done(); over('✨ Słabe punkty', `<p class="dom-mini" style="margin:0">To opinia AI, nie wyrocznia. Liczby sprawdzaj sam.</p><div class="dom-card" style="white-space:pre-wrap">${esc(str(r?.text, 3000))}</div>`, '<button type="button" class="dom-btn pri" data-no>Zamknij</button>'); }
  catch (e) { done(); toast(why(e), {bad: true}); }
}

/* ---------- instrukcja drobnej naprawy ---------- */
export async function repair(d, el, onOk) {
  const btn = el.querySelector('[data-ai]'), done = busy(btn, 'AI myśli…');
  const area = {prad: 'instalacja elektryczna', gaz: 'gaz', woda: 'woda / hydraulika'}[d.area] || 'zwykła naprawa domowa';
  const prompt = `Napisz krótką instrukcję drobnej naprawy w mieszkaniu w Polsce, dla osoby bez doświadczenia: „${String(d.title).slice(0, 200)}” (rodzaj: ${area}).
Zasady: po polsku, 4–10 krótkich kroków, każdy w osobnej linii, zaczynając od zabezpieczenia (np. zakręć wodę, wyłącz bezpiecznik). Jeśli naprawa wymaga fachowca (gaz, praca przy instalacji elektrycznej, przeciek w ścianie), NIE podawaj kroków naprawy, tylko kroki bezpieczeństwa i „wezwij fachowca”. Nie podawaj cen ani marek. Zaznacz, czego nie jesteś pewien.
JSON: {"steps": "krok 1\nkrok 2", "tools": "narzędzia po przecinku", "parts": "części po przecinku albo pusto", "pro": true/false (czy lepiej wezwać fachowca), "unsure": ["…"]}`;
  try {
    const r = await call('json', prompt, {modelTier: 'default'}); done();
    review('✨ Propozycja instrukcji', [['steps', 'Kroki', str(r?.steps, 2000), 7], ['tools', 'Narzędzia', str(r?.tools, 300)], ['parts', 'Części', str(r?.parts, 300)]],
      [r?.pro ? 'AI radzi wezwać fachowca przy tej naprawie.' : '', ...(r?.unsure || []).map(x => 'Niepewne: ' + str(x, 120)), 'To podpowiedź AI. Jeśli coś budzi wątpliwości, zapytaj fachowca.'].filter(Boolean), onOk);
  } catch (e) { done(); toast(why(e), {bad: true}); }
}

/* ---------- nazwy plików: AI widzi tylko obecne nazwy, daty i (dla zdjęć) mały podgląd; wynik trafia do pól do poprawienia ---------- */
export async function fileNames(list, types) {
  const prompt = `Proponujesz krótkie nazwy plików według wzoru RRRR-MM-DD_typ_opis. Typ wybierz z listy: ${types.join(', ')}.
Pliki (numer, obecna nazwa, data zmiany): ${JSON.stringify(list.map((f, i) => [i, String(f.name).slice(0, 120), f.date]))}.
Opis: 1–3 słowa po polsku, małymi literami, bez polskich znaków, słowa oddziel podkreśleniem (np. ikea, prad_grudzien). Gdy na podglądzie widać sklep albo firmę, użyj jej nazwy. Nie wpisuj imion, nazwisk, numerów dokumentów ani adresów.
Nie zgaduj: gdy nie wiesz, daj typ "inne" i opis z obecnej nazwy, a numer pliku dopisz do "unsure".
JSON: {"files": [{"i": 0, "type": "faktura", "desc": "ikea"}], "unsure": [0]}`;
  const imgs = (await limits()).images ? list.map(f => f.preview).filter(Boolean).slice(0, 6) : [];
  const r = await call('json', prompt, {images: imgs.length ? imgs : undefined, modelTier: 'default'});
  return {files: (r?.files || []).map(f => ({i: Number(f.i), type: types.includes(f.type) ? f.type : 'inne', desc: str(f.desc, 40)})), unsure: (r?.unsure || []).map(Number)};
}
export const aiWhy = why;

/* ---------- Plany: ceny transportu z sieci (podpowiedź ze źródłami i datą; wpisuje tylko zaznaczone) ---------- */
const num = v => { const n = Number(String(v ?? '').replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
export async function travel(q, btn, onPick) {
  const lim = await limits(); if (!lim.webSearch) { toast('Wyszukiwanie w sieci nie działa w tym widoku. Wpisz ceny ręcznie.'); return; }
  const done = busy(btn, 'Szukam cen…');
  const prompt = `Sprawdź w sieci koszty podróży w Polsce/Europie z „${str(q.from, 80)}” do „${str(q.to, 80)}”${q.date ? ` w okolicy ${q.date}` : ''}, dla ${q.persons || 2} osób, w jedną stronę.
Szukaj: ceny biletów kolejowych (np. PKP Intercity, koleje zagraniczne) i lotniczych (z bagażem rejestrowanym osobno), opłat za autostrady i winiety po drodze, średniej ceny paliwa (benzyna 95) w Polsce, odległości i czasu jazdy autem.
Podawaj TYLKO liczby, które widzisz w źródłach. Czego nie znalazłeś, daj null. Ceny w złotych (przelicz z euro i napisz to w note).
JSON: {"car": {"km": null, "hours": null, "tolls": null, "fuelPrice": null}, "train": {"ticket": null, "hours": null, "transfers": null}, "plane": {"ticket": null, "baggage": null, "hours": null, "transfers": null}, "sources": [{"title": "…", "url": "https://…"}], "note": "krótko: skąd liczby, czy to ceny za osobę"}`;
  try {
    const r = await call('json', prompt, {webSearch: true, modelTier: 'default'}); done();
    const F = [['car', 'km', 'Auto: odległość (km)'], ['car', 'hours', 'Auto: czas jazdy (h)'], ['car', 'tolls', 'Auto: autostrady i winiety (zł)'], ['car', 'fuelPrice', 'Paliwo (zł za litr)'],
      ['train', 'ticket', 'Pociąg: bilet za osobę (zł)'], ['train', 'hours', 'Pociąg: czas (h)'], ['train', 'transfers', 'Pociąg: przesiadki'],
      ['plane', 'ticket', 'Samolot: bilet za osobę (zł)'], ['plane', 'baggage', 'Samolot: bagaż (zł)'], ['plane', 'hours', 'Samolot: czas lotu (h)'], ['plane', 'transfers', 'Samolot: przesiadki']];
    const vals = F.map(([m, k, l]) => ({m, k, l, v: k === 'transfers' ? (r?.[m]?.[k] != null && Number.isFinite(Number(r[m][k])) ? Math.max(0, Math.round(Number(r[m][k]))) : null) : num(r?.[m]?.[k])})).filter(x => x.v != null);
    const src = (r?.sources || []).map(x => ({title: str(x.title, 80), url: safeUrl(x.url)})).filter(x => x.url).slice(0, 6);
    const ov = over('🔎 Ceny z sieci', `<p class="dom-mini" style="margin:0">To podpowiedź z wyszukiwania (${esc(new Date().toLocaleDateString('pl-PL'))}). Sprawdź w źródłach i zostaw zaznaczone tylko pewne liczby.</p>
      ${vals.length ? vals.map((x, i) => `<label class="dom-row"><input type="checkbox" data-o="${i}" ${src.length ? 'checked' : ''} style="width:22px;height:22px"><span class="t"><b>${esc(x.l)}: ${esc(String(x.v).replace('.', ','))}</b></span></label>`).join('') : '<p class="dom-mini">Nic pewnego nie znalazłem. Wpisz ceny ręcznie.</p>'}
      ${src.length ? `<p class="dom-mini">Źródła: ${src.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title || x.url)}</a>`).join(', ')}</p>` : '<p class="dom-mini">⚠️ Brak źródeł: nie zaznaczyłem niczego.</p>'}
      ${r?.note ? `<p class="dom-mini">${esc(str(r.note, 300))}</p>` : ''}`,
      `<button type="button" class="dom-btn" data-no>Anuluj</button>${vals.length ? '<button type="button" class="dom-btn pri" data-ok>Wpisz zaznaczone</button>' : ''}`);
    ov.addEventListener('click', e => { if (!e.target.closest('[data-ok]')) return; const pick = [...ov.querySelectorAll('[data-o]:checked')].map(c => vals[Number(c.dataset.o)]); ov.remove(); onPick?.(pick, src); });
  } catch (e) { done(); toast(why(e), {bad: true}); }
}

/* ---------- Plany: pomysły na menu (bez imion gości: tylko liczba osób, okazja, diety i alergie) ---------- */
export async function menu(q, btn, onPick) {
  const done = busy(btn, 'AI myśli…');
  const prompt = `Zaproponuj menu i napoje na polską imprezę: ${str(q.kind, 40)}, ${q.count} osób${q.diets ? `, diety: ${str(q.diets, 200)}` : ''}${q.allergies ? `, alergie: ${str(q.allergies, 200)}` : ''}${q.note ? `. Uwagi: ${str(q.note, 200)}` : ''}.
Proste rzeczy do kupienia lub zrobienia w domu. Ilość podaj NA OSOBĘ (np. 150 g, 2 szt., 0,5 l). Zaznacz, co pasuje do diet i bez alergenów. Bez alkoholu, jeśli nie ma go w uwagach.
JSON: {"items": [{"name": "…", "kind": "jedzenie"|"napoje", "perPerson": 0.15, "unit": "kg"|"szt."|"l"|"opak.", "note": "np. wege, bez orzechów"}], "unsure": ["…"]}`;
  try {
    const r = await call('json', prompt, {modelTier: 'default'}); done();
    const items = (r?.items || []).map(x => ({name: str(x.name, 60), kind: x.kind === 'napoje' ? 'napoje' : 'jedzenie', perPerson: num(x.perPerson), unit: ['kg', 'szt.', 'l', 'opak.', 'g'].includes(x.unit) ? x.unit : 'szt.', note: str(x.note, 60)})).filter(x => x.name).slice(0, 20);
    const ov = over('✨ Pomysły na menu', `<p class="dom-mini" style="margin:0">Zaznacz, co dodać. Ilości na osobę poprawisz w karcie.</p>
      ${items.map((x, i) => `<label class="dom-row"><input type="checkbox" data-o="${i}" checked style="width:22px;height:22px"><span class="t"><b>${esc(x.name)}</b><span class="dom-mini">${esc([x.kind, x.perPerson ? String(x.perPerson).replace('.', ',') + ' ' + x.unit + ' na osobę' : '', x.note].filter(Boolean).join(' · '))}</span></span></label>`).join('') || '<p class="dom-mini">Brak propozycji.</p>'}
      ${(r?.unsure || []).map(x => `<p class="dom-mini">Niepewne: ${esc(str(x, 120))}</p>`).join('')}`,
      `<button type="button" class="dom-btn" data-no>Anuluj</button>${items.length ? '<button type="button" class="dom-btn pri" data-ok>Dodaj zaznaczone</button>' : ''}`);
    ov.addEventListener('click', e => { if (!e.target.closest('[data-ok]')) return; const pick = [...ov.querySelectorAll('[data-o]:checked')].map(c => items[Number(c.dataset.o)]); ov.remove(); onPick?.(pick); });
  } catch (e) { done(); toast(why(e), {bad: true}); }
}

/* okienko nad bieżącym okienkiem (nie zamyka karty pod spodem) */
function over(title, body, foot) {
  const ov = document.createElement('div'); ov.className = 'dom-ov dom-root'; ov.style.zIndex = 70;
  ov.innerHTML = `<div class="dom-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body}<div class="dom-foot">${foot}</div></div>`;
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-no]')) ov.remove(); });
  document.body.append(ov);
  return ov;
}
/* „sprawdź i popraw”: pola do poprawy, potem wstawienie do karty */
function review(title, fields, notes, onOk) {
  const ov = over(title, `<p class="dom-mini" style="margin:0">Sprawdź i popraw. Nic nie jest zapisane, dopóki nie zapiszesz karty.</p>
    ${notes.map(n => `<div class="dom-card warn"><span class="dom-mini">${esc(n)}</span></div>`).join('')}
    ${fields.map(([k, l, v, rows]) => `<label class="dom-fld"><span>${esc(l)}</span>${rows ? `<textarea data-r="${k}" rows="${rows}">${esc(v)}</textarea>` : `<input data-r="${k}" value="${esc(v)}">`}</label>`).join('')}`,
    '<button type="button" class="dom-btn" data-no>Odrzuć</button><button type="button" class="dom-btn pri" data-yes>Wstaw do karty</button>');
  ov.addEventListener('click', e => { if (!e.target.closest('[data-yes]')) return; const vals = Object.fromEntries([...ov.querySelectorAll('[data-r]')].map(f => [f.dataset.r, f.value.trim()])); ov.remove(); onOk(vals); });
}
window.domAI = {describe, prices, reply, shelf, weak, repair, fileNames, travel, menu, limits};

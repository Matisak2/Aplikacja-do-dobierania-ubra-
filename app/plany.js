/* Pokój „Plany”: wyjazdy, imprezy, trasy, cele i treningi.

   DANE (pełny opis w README.md, sekcja „Plany”). Wspólne pola jak w dom.js: createdAt, updatedAt, by, deleted, deletedAt.
   Kwoty w groszach, daty RRRR-MM-DD. Nazwa „plan” jest zajęta przez Szafę, dlatego wszystko tu ma przedrostek pl_.
   - pl_trips    wyjazdy: name, from, to (daty), people, transport, porównanie auto/pociąg/samolot, noclegi, sprawy (etap 8)
   - pl_parties  imprezy: name, date, budżet, goście, menu, zakupy, zadania, koszty (etap 8)
   - pl_routes   trasy wokół Szczecina ze źródłem i datą sprawdzenia (etap 9)
   - pl_goals    WSPÓLNE cele na 2027 (etap 9)
   - pl_game     rekordy z gry z Bailey i Ivo (etap 10)
   - data/users/{id}  prywatna część konta: cele osobiste i treningi z polem who ('a' | 'b') (etap 9).
     Uwaga: aplikacja działa na jednym koncie Claude, więc Mati i Wercia widzą swoje prywatne wpisy nawzajem. */
import {esc, shell, empty, on, openSettings, seasonVars, markTab, live, today, daysBetween, fmtD} from './wspolne.js';

export const TABS = [['wyjazdy', '✈️', 'Wyjazdy'], ['imprezy', '🎉', 'Imprezy'], ['trasy', '🥾', 'Trasy'], ['cele', '🎯', 'Cele']];
const SOON = {
  wyjazdy: ['Auto, pociąg czy samolot: pełny koszt i czas od drzwi do drzwi', 'Karta wyjazdu: daty, skład, noclegi, sprawy przed wyjazdem', 'Przyciski do pakowania w Szafie i do instrukcji dla opiekuna kotów'],
  imprezy: ['Goście z potwierdzeniem, dietą i alergiami', 'Menu i zakupy przeliczone na liczbę osób, kto co przynosi', 'Zadania, plan godzinowy, koszty i rozliczenie, szablony'],
  trasy: ['Trasy piesze i rowerowe do ok. 50 km od Szczecina, ze źródłami', 'Filtry, „Losuj na dziś”, pogoda', 'Przejścia, oceny i kilometry w roku'],
  cele: ['Cele na 2027: Twoje, Werci i wspólne, najwyżej 5 aktywnych na osobę', 'Przegląd co kwartał', 'Treningi: serie, ciężar, dystans, czas, rekordy i wykres']
};
const STAGE = {wyjazdy: 'etapie 8', imprezy: 'etapie 8', trasy: 'etapie 9', cele: 'etapie 9'};

let root = null, main = null, tab = 'wyjazdy', offs = [];

/* najbliższe wydarzenie dla kafelka na ekranie startowym: wyjazd albo impreza od dziś */
export function nearest() {
  const t = today();
  const ev = [...live('pl_trips').map(x => ({name: x.name, date: x.from, kind: '✈️'})), ...live('pl_parties').map(x => ({name: x.name, date: x.date, kind: '🎉'}))]
    .filter(x => x.date && x.date >= t && x.name).sort((a, b) => a.date.localeCompare(b.date));
  if (!ev.length) return null;
  const e = ev[0], d = daysBetween(t, e.date);
  return `${e.name} · ${d === 0 ? 'dziś' : d === 1 ? 'jutro' : d < 14 ? 'za ' + d + ' dni' : fmtD(e.date)}`;
}
export function watchNearest(cb) { const f = () => cb(nearest()); const a = on('pl_trips', f), b = on('pl_parties', f); return () => { a(); b(); }; }

export function mount(el, opt = {}) {
  root = el; if (opt.tab && TABS.some(t => t[0] === opt.tab)) tab = opt.tab;
  main = shell(root, {title: 'Plany', tabs: TABS, tab, accent: 'pl-acc'});
  if (!root.dataset.bound) {
    root.dataset.bound = '1';
    root.addEventListener('click', e => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; markTab(root, t); draw(); window.scrollTo(0, 0); return; }
      if (e.target.closest('[data-act]')?.dataset.act === 'settings') openSettings(draw);
    });
  }
  offs.push(on('dom_settings', draw));
  draw();
}
export function unmount() { for (const f of offs) f(); offs = []; }
export const state = () => ({tab});

function draw() {
  if (!main) return;
  seasonVars(root);
  const name = TABS.find(t => t[0] === tab)[2];
  main.innerHTML = `<div class="dom-card">${empty(name + ': już wkrótce', `Ta zakładka powstanie w ${STAGE[tab]}.`, tab === 'cele' ? 'coin' : tab === 'trasy' ? 'window' : tab === 'imprezy' ? 'celebrate' : 'envelope')}
    <ul class="dom-soon">${SOON[tab].map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>`;
}

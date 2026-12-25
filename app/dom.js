/* Pokój „Dom”: sprzedaż na Vinted i OLX, pudła w piwnicy, zapasy i terminy, druk 3D, porządki w telefonie.

   DANE (pełny opis w README.md, sekcja „Dom”). Wspólne dla każdego dokumentu: createdAt, updatedAt (ISO), by ('a' Mati | 'b' Wercia),
   deleted (true = usunięte, da się cofnąć), deletedAt. Kwoty zawsze w groszach (4500 = 45,00 zł). Daty RRRR-MM-DD.
   Zdjęcia: {assetId, thumbId} z assets, w bazie tylko identyfikatory. Osoby: 'a' Mati, 'b' Wercia, 'ab' wspólne, 'fam:<imię>' rodzina.
   - dom_settings/main   kotki ('lots'|'few'|'off'), sellers {vinted,olx,allegro: 'a'|'b'}   (kolejne ustawienia w następnych etapach)
   - dom_items            rzeczy (etap 2)            - dom_boxes      pudła (etap 2)
   - dom_sales            ogłoszenia i sprzedaż (3)  - dom_ideas      „Czy to się opłaca?” (3)
   - dom_stock            zapasy i karma (5)         - dom_docs       terminy dokumentów, bez numerów i skanów (5)
   - dom_coupons          kody, cashback, wyprzedaże (5)   - dom_repairs  drobne naprawy (5)   - dom_cards  poradnik: Siri, Skróty, opiekun kotów (5)
   - dom_prints           wydruki 3D (6)             - dom_filaments  szpule (6)   - dom_models  moje modele 3D (6)
   - dom_phone            porządki w telefonie, osobno 'a' i 'b' (7)
   Kod tego pokoju nie zmienia kolekcji Szafy, poza opcjonalnymi nowymi polami w items (etap 4). */
import {esc, shell, empty, on, openSettings, seasonVars, markTab} from './wspolne.js';

export const TABS = [['sprzedaz', '🏷️', 'Sprzedaż'], ['pudla', '📦', 'Pudła'], ['zapasy', '🗓️', 'Zapasy'], ['druk', '🖨️', 'Druk 3D'], ['telefon', '📱', 'Telefon']];
const SOON = {
  sprzedaz: ['Tablica: Pomysł → Do zdjęć → Gotowe → Wystawione → Do wysłania → Sprzedane', 'Karta rzeczy, ogłoszenie, ceny, wysyłka, zysk i licznik podatkowy', '„Czy to się opłaca?” dla pomysłów na zarobek', 'Przycisk „🏷️ Sprzedaj” w Szafie i szukanie rzeczy do sprzedania'],
  pudla: ['Pudła z dużym numerem, miejscem, zdjęciem i zawartością', 'Szukanie: wpisujesz „narty” i widzisz numer pudła', 'Etykiety A4 z kodem QR', 'Tryb pakowania'],
  zapasy: ['Karma Bailey i Ivo: kiedy się skończy i kiedy zamówić', 'Zapasy domowe, terminy dokumentów, kody rabatowe, wyprzedaże', 'Drobne naprawy i poradnik: lampy MiLight, Siri, Skróty', 'Instrukcja dla opiekuna kotów na wyjazd 11 lutego'],
  druk: ['Kolejka wydruków na Creality K1 Max i koszt każdego wydruku', 'Filamenty, które same ubywają po wydruku', 'Kocie gadżety, części zamienne, moje modele 3D'],
  telefon: ['Porządki w zdjęciach: sesje po 10 minut', 'Rok w 100 zdjęciach', 'Nazwy plików, kontakty (.vcf), przegląd uprawnień']
};
const STAGE = {sprzedaz: 'etapach 3 i 4', pudla: 'etapie 2', zapasy: 'etapie 5', druk: 'etapie 6', telefon: 'etapie 7'};

let root = null, main = null, tab = 'sprzedaz', offs = [];

/* sprawy „Na dziś”: z każdej zakładki; na razie żadnych, bo nie ma jeszcze danych (kolejne etapy dopisują źródła) */
export function todayTasks() { return []; }
/* liczba spraw na dziś dla kafelka na ekranie startowym */
export function count(cb) { const f = () => cb(todayTasks().length); return on('dom_settings', f); }

export function mount(el, opt = {}) {
  root = el; if (opt.tab && TABS.some(t => t[0] === opt.tab)) tab = opt.tab;
  main = shell(root, {title: 'Dom', tabs: TABS, tab});
  if (!root.dataset.bound) {
    root.dataset.bound = '1';
    root.addEventListener('click', e => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; markTab(root, t); draw(); window.scrollTo(0, 0); return; }
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'settings') openSettings(draw);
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
  const tasks = todayTasks();
  const today = `<button type="button" class="dom-today" data-act="today"><span style="font-size:20px">☀️</span><b>Na dziś</b><span>${tasks.length ? tasks.length + ' ›' : 'nic pilnego ✓'}</span></button>`;
  main.innerHTML = today + `<div class="dom-card">${empty(TABS.find(t => t[0] === tab)[2] + ': już wkrótce', `Ta zakładka powstanie w ${STAGE[tab]}.`, tab === 'pudla' ? 'box' : tab === 'druk' ? 'calc' : tab === 'telefon' ? 'lupa' : tab === 'zapasy' ? 'churu' : 'coin')}
    <ul class="dom-soon">${SOON[tab].map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>`;
}

/* Zasady i liczby z zewnątrz, sprawdzone w źródłach. JEDYNE miejsce w kodzie, gdzie są przepisy, progi i gabaryty.
   Przy zmianie: sprawdź źródło, popraw liczbę i datę „checked”. To informacja, nie porada podatkowa. */

export const CHECKED = '2026-12-26';

export const PIT = {
  checked: CHECKED,
  url: 'https://podatki.gov.pl/podatki-osobiste/pit/informacje-podstawowe/co-jest-opodatkowane/zbycie-rzeczy-ruchomej',
  /* sprzedaż rzeczy z prywatnego majątku po pół roku, licząc od końca miesiąca nabycia, nie podlega PIT */
  months: 6,
  text: 'Sprzedaż rzeczy z prywatnego majątku po 6 miesiącach, licząc od końca miesiąca zakupu, nie podlega PIT. Dotyczy sprzedaży poza działalnością gospodarczą. Wcześniej podatek liczy się od dochodu (cena sprzedaży minus koszt zakupu).'
};
/* pierwszy dzień, od którego sprzedaż jest wolna od PIT: koniec miesiąca zakupu + 6 miesięcy, czyli 1. dzień 7. miesiąca po miesiącu zakupu */
export function pitFreeFrom(bought) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bought || '')) return null;
  const [y, m] = bought.split('-').map(Number);
  const t = (m - 1) + PIT.months + 1, yy = y + Math.floor(t / 12), mm = t % 12 + 1;
  return `${yy}-${String(mm).padStart(2, '0')}-01`;
}

export const DAC7 = {
  checked: CHECKED,
  url: 'https://podatki.gov.pl/podatkowa-wspolpraca-miedzynarodowa/dpi-digital-platform-information',
  tx: 30, eur: 2000,
  /* Uwaga: opisy różnią się spójnikiem („i” / „lub”). Według wyjaśnień MF platforma NIE zgłasza sprzedawcy, który w roku ma
     mniej niż 30 transakcji i jednocześnie nie więcej niż 2000 euro. Liczymy osobno dla każdej platformy i roku. */
  text: 'Platforma zgłasza sprzedawcę do urzędu skarbowego, gdy w roku kalendarzowym na tej platformie ma co najmniej 30 sprzedaży albo łącznie ponad 2000 euro. Zgłoszenie to nie podatek: o podatku decydują inne przepisy (np. zasada 6 miesięcy).'
};

/* Gabaryty sprawdzone w cennikach przewoźników. Wymiary w cm (posortowane od największego), waga w kg. */
export const CARRIERS = [
  {id: 'inpost', name: 'InPost Paczkomat', checked: CHECKED, url: 'https://inpost.pl/sites/default/files/docs/regulaminy/cennik-uslug-inpost-paczkomatr-247-obowiazujacy-od-01032026-2317017.pdf',
    sizes: [{n: 'A', d: [64, 38, 8], kg: 25}, {n: 'B', d: [64, 38, 19], kg: 25}, {n: 'C', d: [64, 38, 41], kg: 25}]},
  {id: 'orlen', name: 'ORLEN Paczka', checked: CHECKED, url: 'https://www.orlenpaczka.pl/faq/',
    sizes: [{n: 'S', d: [60, 38, 8], kg: 20}, {n: 'M', d: [60, 38, 19], kg: 20}, {n: 'L', d: [60, 41, 38], kg: 20}]}
];
/* DPD Pickup: źródła podają różne limity automatów (50×44×59 i 47×40×57 cm), więc nie wpisuję ich tutaj. */
export const CARRIER_LINKS = [{name: 'DPD Pickup (sprawdź limity na stronie)', url: 'https://www.dpd.com/pl/en/faq/what-are-the-maximum-dimensions-of-a-parcel-that-can-be-sent-received-in-dpd-pickup-station/'}];
/* zapas na opakowanie, dodawany do każdego wymiaru rzeczy */
export const PACK_MARGIN_CM = 2;

/* najmniejszy gabaryt, w który wejdzie rzecz o wymiarach dims {l,w,h} i wadze g (gramy) */
export function fitSize(carrier, dims, g) {
  const d = [dims?.l, dims?.w, dims?.h].map(Number);
  if (d.some(x => !(x > 0))) return null;
  const s = d.map(x => x + PACK_MARGIN_CM).sort((a, b) => b - a), kg = (g || 0) / 1000;
  for (const z of carrier.sizes) { const b = [...z.d].sort((a, b) => b - a); if (s.every((x, i) => x <= b[i]) && kg <= z.kg) return z; }
  return false;
}

/* ---------- Druk 3D (etap 6) ---------- */
export const K1MAX = {checked: CHECKED, url: 'https://www.creality.com/pages/compare-k1-flagship-series', ratedW: 1000,
  text: 'Creality K1 Max: moc znamionowa 1000 W (szczyt przy nagrzewaniu stołu). Średnio pobiera mniej: najlepiej zmierz miernikiem w gniazdku i wpisz w ⚙️.'};
/* odporność na ciepło: temperatura ugięcia pod obciążeniem (HDT, ISO 75, 0,45 MPa) z kart producenta Prusament */
export const FIL = {
  PLA: {hdt: 55, url: 'https://prusament.com/wp-content/uploads/2022/10/PLA_Prusament_TDS_2021_10_EN.pdf', text: 'Najłatwiejszy, ładny i sztywny. Mięknie już ok. 55 °C, więc nie do auta latem, na parapet w słońcu ani blisko grzejnika.'},
  PETG: {hdt: 68, url: 'https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2023/10/9f229471-tds_prusament-petg_n_es.pdf', text: 'Do rzeczy użytkowych: wytrzymalszy i mniej kruchy niż PLA, znosi ok. 68 °C.'},
  ASA: {hdt: 93, url: 'https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2024/05/e6cbbc16-tds_prusament-asa_2024_it.pdf', text: 'Na zewnątrz: odporny na słońce (UV) i ciepło do ok. 93 °C. Drukuj przy zamkniętej pokrywie, przewietrz pokój po druku.'},
  TPU: {hdt: null, url: 'https://help.prusa3d.com/materials', text: 'Giętki jak guma (np. TPU 95A): uszczelki, nóżki, odboje. Chłonie wilgoć, więc przed drukiem często trzeba go suszyć.'}
};
export const FIL_SRC = [
  {name: 'Prusa: przewodnik po materiałach', url: 'https://help.prusa3d.com/materials'},
  {name: 'Prusa: suszenie filamentu', url: 'https://help.prusa3d.com/article/drying-filament_112313'},
  {name: 'Prusa: wydruki a kontakt z jedzeniem', url: 'https://help.prusa3d.com/article/food-safe-fdm-printing_112313'},
  {name: 'Bambu Lab: tabela materiałów (filamenty w zamkniętej obudowie)', url: 'https://wiki.bambulab.com/en/general/filament-guide-material-table'}
];
/* krótki wybór według zastosowania: [klucz, ikona, nazwa, polecane, uzasadnienie] */
export const USES = [
  ['slonce', '☀️', 'Słońce, na zewnątrz', ['ASA'], 'ASA jest odporny na promienie UV i ciepło do ok. 93 °C (karta Prusament ASA). PLA na słońcu mięknie i blaknie.'],
  ['cieplo', '🔥', 'Ciepło: auto, grzejnik', ['ASA', 'PETG'], 'Według kart Prusament: PLA ugina się ok. 55 °C, PETG ok. 68 °C, ASA ok. 93 °C. W aucie latem bywa ponad 60 °C, więc PLA odpada.'],
  ['woda', '💧', 'Woda, łazienka', ['PETG', 'ASA'], 'PETG i ASA dobrze znoszą wilgoć. Wydruk nie jest szczelny, bo między warstwami są szczeliny (Prusa), więc do pojemników na wodę daj więcej ścianek albo uszczelnij.'],
  ['gietkie', '🪀', 'Giętkie, gumowe', ['TPU'], 'TPU jest elastyczny jak guma. Przed drukiem wysusz go, bo chłonie wilgoć (Prusa).'],
  ['kot', '🐱', 'Kontakt z kotem', ['PETG', 'PLA'], 'Na zabawki i stojaki wystarczy PETG albo PLA. Nie drukuj misek na jedzenie i wodę: w szczelinach między warstwami zostają bakterie i trudno je domyć (Prusa). Wydruk do gryzienia odpada: kot może odgryźć kawałek.'],
  ['ladne', '🎨', 'Ozdoby, prototypy', ['PLA'], 'PLA drukuje się najłatwiej i najładniej. Prusa radzi: PLA do ładnych rzeczy, PETG do użytkowych.']
];
export const ENCLOSURE = {url: 'https://wiki.bambulab.com/en/general/filament-guide-material-table', text: 'K1 Max ma zamkniętą obudowę. Przy PLA i TPU uchyl pokrywę: gdy w środku robi się ponad ok. 45 °C, filament może mięknąć w głowicy i zatkać dyszę (Bambu Lab).'};
/* bezpieczeństwo kocich gadżetów: lista do odhaczenia przy każdym projekcie */
export const CAT_SAFE = [
  ['small', 'Bez drobnych elementów, które mogą odpaść i zostać połknięte'],
  ['edges', 'Bez ostrych krawędzi i podpór, które zostawiają zadziory (wygładź po druku)'],
  ['strings', 'Bez sznurków, gumek i pętli, w które kot może się zaplątać'],
  ['stable', 'Stoi stabilnie i nie przewróci się na kota'],
  ['nochew', 'Nie do gryzienia i nie na miski z jedzeniem lub wodą']
];
/* portale z modelami: prowizje tylko tam, gdzie potwierdził je sam portal; resztę wpisujesz po sprawdzeniu */
export const PORTALS3D = [
  {id: 'printables', name: 'Printables', url: 'https://blog.prusa3d.com/printables-store_87810/', checked: CHECKED, fee: null, text: 'Płatne modele w osobnym sklepie, cena od 5 $. Prowizji nie podano na stronie, którą sprawdziłem: wpisz ją z regulaminu.'},
  {id: 'cults', name: 'Cults3D', url: 'https://cults3d.com/fr/ajouter', checked: CHECKED, fee: 20, text: 'Projektant dostaje 80% ceny netto (bez VAT). Cults bierze 20%, w tym ok. 5% opłat bankowych.'},
  {id: 'makerworld', name: 'MakerWorld', url: 'https://makerworld.com/', checked: CHECKED, fee: null, text: 'Nagrody w punktach za pobrania i wydruki. Zasady zmieniają się często: sprawdź na stronie.'},
  {id: 'thangs', name: 'Thangs', url: 'https://thangs.com/', checked: CHECKED, fee: null, text: 'Sprawdź prowizję na stronie, zanim wpiszesz cenę.'},
  {id: 'inne', name: 'Inny', url: '', checked: CHECKED, fee: null, text: ''}
];
/* licencje i podatki przy sprzedaży wydruków i plików. Informacja, nie porada podatkowa. */
export const NIEREJ = {checked: CHECKED, url: 'https://direct.money.pl/artykuly/porady/dzialalnosc-nierejestrowana-2026-limit-10-813,50-zl,-po-przekroczeniu-7-dni-na-ceidg', limit2026: 1081350, pct: 225,
  text: 'Sprzedaż własnych wydruków to sprzedaż rzeczy zrobionych na sprzedaż, więc zasada 6 miesięcy dla prywatnych rzeczy nie działa. Przy małej skali możesz prowadzić działalność nierejestrowaną: przychód do 225% płacy minimalnej na kwartał (w 2026 r. 10 813,50 zł), bez firmy i ZUS, ale z PIT za rok i ewidencją sprzedaży. Po przekroczeniu limitu masz 7 dni na wpis do CEIDG.'};
export const LICENSE_NOTE = 'Sprzedajesz wydruk cudzego modelu? Sprawdź licencję: CC BY-NC i podobne zabraniają sprzedaży. Własny model: nie używaj cudzych znaków towarowych, logo ani postaci z filmów i gier.';
export const LICENSES = ['CC BY', 'CC BY-SA', 'CC BY-NC', 'CC BY-NC-SA', 'CC0', 'Licencja portalu (standardowa)', 'Własna'];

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

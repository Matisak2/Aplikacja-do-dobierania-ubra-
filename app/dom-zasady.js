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

/* ---------- Porządki w telefonie (etap 7): nazwy ekranów iPhone'a ----------
   Sprawdzone dla iOS 27 w instrukcjach Apple (po angielsku). Polskie nazwy w telefonie mogą się nieznacznie różnić, dlatego
   w nawiasie zostawiam nazwę angielską. Przy nowej wersji iOS: sprawdź źródła i zmień datę. */
export const IOS = {version: 'iOS 27', checked: CHECKED, sources: [
  {name: 'Apple: scalanie duplikatów', url: 'https://support.apple.com/guide/iphone/merge-duplicate-photos-and-videos-iph1978d9c23/ios'},
  {name: 'Apple: albumy i kolekcje w Zdjęciach', url: 'https://support.apple.com/121870'},
  {name: 'Apple: miejsce na zdjęcia i wideo', url: 'https://support.apple.com/105061'},
  {name: 'Apple: eksport kontaktów (iOS 27)', url: 'https://support.apple.com/en-hk/guide/iphone/export-contacts-iph075ddebf2/27/ios/27'},
  {name: 'Apple: gdy aplikacja prosi o śledzenie', url: 'https://support.apple.com/102420'}
]};
export const BACKUP_NOTE = 'Zanim cokolwiek skasujesz, sprawdź kopię: Ustawienia › Twoje imię › iCloud › Zdjęcia (Photos) mają być włączone i zsynchronizowane, albo zrób kopię na komputerze. Skasowane zdjęcia leżą 30 dni w „Ostatnio usuniętych” i dalej zajmują miejsce.';
/* sesje po 10 minut: [klucz, ikona, nazwa, gdzie znaleźć, jak to zrobić] */
export const PH_SESSIONS = [
  ['zrzuty', '📸', 'Zrzuty ekranu', 'Zdjęcia › Kolekcje › Rodzaje multimediów › Zrzuty ekranu (Collections › Media Types › Screenshots).', 'Zaznaczaj kilka naraz, przesuwając palcem po miniaturach. Zostaw tylko te, które jeszcze do czegoś służą.'],
  ['duplikaty', '👯', 'Duplikaty', 'Zdjęcia › Kolekcje › Narzędzia › Duplikaty (Collections › Utilities › Duplicates). Album jest tylko wtedy, gdy telefon znalazł duplikaty.', 'Przycisk „Scal” (Merge) zostawia jedną, najlepszą kopię, a resztę przenosi do „Ostatnio usuniętych”.'],
  ['filmy', '🎬', 'Długie filmy', 'Ustawienia › Ogólne › Pamięć iPhone\'a (General › iPhone Storage): w poleceniach jest przegląd największych filmów. Wszystkie filmy: Zdjęcia › Kolekcje › Rodzaje multimediów › Wideo.', 'Zacznij od największych. Z długiego filmu możesz zostawić najlepszy fragment: Edycja › przytnij › Zachowaj jako nowe wideo.'],
  ['serie', '🎞️', 'Serie i podobne ujęcia', 'Zdjęcia › Kolekcje › Rodzaje multimediów › Serie (Bursts), jeśli ich używasz. Podobne ujęcia: Biblioteka, widok dni.', 'Z każdej serii zostaw jedno albo dwa najlepsze zdjęcia. Przy pięciu prawie takich samych ujęciach wybierz jedno.'],
  ['dokumenty', '🧾', 'Zdjęcia dokumentów', 'Zdjęcia › Kolekcje › Narzędzia › Dokumenty i Paragony (Utilities › Documents, Receipts).', 'Potrzebne zachowaj w Plikach jako PDF z dobrą nazwą (zakładka „Pliki” obok). Starych paragonów i zdjęć dokumentów nie trzymaj w galerii.'],
  ['usuniete', '🗑️', 'Ostatnio usunięte', 'Zdjęcia › Kolekcje › Narzędzia › Ostatnio usunięte (Utilities › Recently Deleted). Otwiera się Face ID.', 'Opróżnij dopiero po sprawdzeniu kopii. Dopiero wtedy telefon naprawdę odzyskuje miejsce.']
];
/* przegląd uprawnień raz na kwartał: [klucz, ikona, nazwa, gdzie kliknąć, co zwykle zostawić i wyłączyć] */
export const PH_PERMS = [
  ['lokalizacja', '📍', 'Lokalizacja', 'Ustawienia › Prywatność i ochrona › Usługi lokalizacji (Privacy & Security › Location Services).', 'Mapy i nawigacja: „Podczas używania”. Pogoda: wystarczy bez „Dokładnej lokalizacji”. Sklepy, gry i aplikacje, które nie potrzebują miejsca: „Nigdy”.'],
  ['zdjecia', '🖼️', 'Zdjęcia', 'Ustawienia › Prywatność i ochrona › Zdjęcia (Photos).', 'Komunikatory i aplikacje do zdjęć: „Ograniczony dostęp” do wybranych zdjęć wystarcza najczęściej. Pełny dostęp tylko tam, gdzie naprawdę potrzebny.'],
  ['mikrofon', '🎙️', 'Mikrofon', 'Ustawienia › Prywatność i ochrona › Mikrofon (Microphone).', 'Zostaw komunikatorom i aplikacjom do nagrywania. Wyłącz grom i sklepom.'],
  ['aparat', '📷', 'Aparat', 'Ustawienia › Prywatność i ochrona › Aparat (Camera).', 'Zostaw komunikatorom, bankowi (skan dokumentów) i aplikacjom do zdjęć. Reszcie wyłącz.'],
  ['kontakty', '👥', 'Kontakty', 'Ustawienia › Prywatność i ochrona › Kontakty (Contacts).', 'Pełny dostęp tylko komunikatorom, którym ufasz. Reszcie wyłącz albo daj ograniczony dostęp.'],
  ['sledzenie', '👁️', 'Śledzenie', 'Ustawienia › Prywatność i ochrona › Śledzenie (Tracking).', 'Zwykle wyłącz „Pozwalaj aplikacjom prosić o śledzenie”: aplikacje dostaną odpowiedź „Nie śledź”.'],
  ['raport', '📊', 'Raport prywatności', 'Ustawienia › Prywatność i ochrona › Raport prywatności aplikacji (App Privacy Report).', 'Zobacz, które aplikacje często sięgają po lokalizację, aparat czy mikrofon, i popraw ich uprawnienia.'],
  ['nieuzywane', '📦', 'Nieużywane aplikacje', 'Ustawienia › Ogólne › Pamięć iPhone\'a (General › iPhone Storage): przy każdej aplikacji jest data ostatniego użycia.', 'Usuń to, czego nie używasz od pół roku. „Odinstaluj aplikację” (Offload App) zostawia jej dane, gdyby była jeszcze potrzebna.'],
  ['subskrypcje', '💳', 'Subskrypcje', 'Ustawienia › Twoje imię › Subskrypcje (Subscriptions).', 'Anuluj to, z czego nie korzystasz. Sprawdź też okresy próbne, które zaraz zamienią się w płatne.']
];
/* przepis na Skrót w iPhonie: zmiana nazw plików według wzoru RRRR-MM-DD_typ_opis */
export const SHORTCUT_STEPS = [
  'Otwórz aplikację Skróty › ＋ › nazwij skrót „Nazwy plików”.',
  'Stuknij ⓘ (szczegóły) › włącz „Pokaż w arkuszu udostępniania” (Show in Share Sheet), typ: Pliki.',
  'Dodaj akcję „Powtórz z każdym” (Repeat with Each) dla „Danych wejściowych skrótu”.',
  'W środku: „Pobierz szczegóły plików” (Get Details of Files) › „Data utworzenia” (Creation Date).',
  '„Formatuj datę” (Format Date) › Własny format: yyyy-MM-dd.',
  '„Wybierz z menu” albo „Zapytaj o dane wejściowe” (Ask for Input): typ, np. faktura, paragon, umowa.',
  '„Zapytaj o dane wejściowe”: krótki opis, np. ikea.',
  '„Tekst”: Sformatowana data_Typ_Opis (bez rozszerzenia).',
  '„Zmień nazwę pliku” (Rename File) na ten tekst. Skrót zmienia nazwę samego pliku, więc jeśli chcesz zostawić oryginał, najpierw go skopiuj.',
  'Użycie: w Plikach zaznacz pliki › Udostępnij › „Nazwy plików”.'
];

/* ---------- Plany › Trasy: trasy startowe wokół Szczecina (etap 9) ----------
   Tylko to, co podają źródła: długość, czas przejścia (jeśli podany), przewyższenie, start i nawierzchnia (jeśli opisana).
   Czego źródło nie podaje, zostaje puste (null) do uzupełnienia po przejściu. Przebieg: tylko link do źródła, bez map w aplikacji.
   km: długość ze źródła; min: czas ze źródła (minuty) albo null; up: suma podejść (m). */
export const ROUTES_CHECKED = '2026-12-26';
export const ROUTES = [
  {key: 'gronski', mode: 'pieszo', name: 'Szlak im. Stanisława Grońskiego (niebieski)', km: 35, min: 597, up: 529, difficulty: null, surface: null,
    start: 'Szczecin Zdunowo (stacja kolejowa) → Szczecin Zdroje', access: 'Oba końce przy stacjach kolejowych: Szczecin Zdunowo i Szczecin Zdroje.', best: null,
    note: 'Przez Puszczę Bukową, m.in. Kołowo, Królewski Bruk i Dęby Krzywoustego. Szlak w jedną stronę.',
    source: 'mapa-turystyczna.pl', link: 'https://mapa-turystyczna.pl/trail/szlak-im-stanislawa-gronskiego-szlak-gorski-cy3'},
  {key: 'zdunowo', mode: 'pieszo', name: 'Szczecin Zdunowo – Szosa Stargardzka (odcinek szlaku niebieskiego)', km: 4.3, min: 70, up: null, difficulty: null, surface: null,
    start: 'Szczecin Zdunowo', access: 'Start przy stacji kolejowej Szczecin Zdunowo.', best: null,
    note: 'Pierwszy odcinek Szlaku im. Grońskiego. W jedną stronę.', source: 'mapa-turystyczna.pl', link: 'https://mapa-turystyczna.pl/trail/26139'},
  {key: 'arkonski', mode: 'pieszo', name: 'Szlak przez Las Arkoński i Wzgórza Warszewskie (zielony)', km: 14.3, min: 245, up: 242, difficulty: null, surface: null,
    start: 'Szczecin Skolwin → Las Arkoński', access: null, best: null,
    note: 'Przez Wielecką Górę, najwyższy punkt Wzgórz Warszewskich. W jedną stronę.', source: 'mapa-turystyczna.pl', link: 'https://mapa-turystyczna.pl/trail/szlak-przez-las-arkonski-i-wzgorza-warszewskie-c6t'},
  {key: 'wkrzanska', mode: 'pieszo', name: 'Szlak Puszczy Wkrzańskiej im. Stefana „Taty” Kaczmarka (czerwony)', km: 43.4, min: 678, up: null, difficulty: null, surface: null,
    start: 'Trzebież → Szczecin Głębokie', access: null, best: null,
    note: 'Przez całą Puszczę Wkrzańską z północy na południe. W jedną stronę; można przejść fragment.', source: 'mapa-turystyczna.pl', link: 'https://mapa-turystyczna.pl/trail/szlak-puszczy-wkrzanskiej-im-stefana-taty-kaczmarka-ci4'},
  {key: 'bukowa-petla', mode: 'rower', name: 'Pętla Szczecin Prawobrzeże – Kołbacz – Puszcza Bukowa', km: 40, min: null, up: 328, difficulty: 'średnia', surface: 'wydzielona droga rowerowa na dawnym nasypie kolejowym, w puszczy droga szutrowa',
    start: 'Szczecin Prawobrzeże (pętla)', access: null, best: null,
    note: 'Część po Trasie Pojezierzy Zachodnich. Pod koniec prawie cały czas z górki.', source: 'rowery.wzp.pl (Pomorze Zachodnie)', link: 'https://rowery.wzp.pl/8797-pomorze-zachodnie-petla-szczecin-prawobrzeze-kolbacz-puszcza-bukowa'},
  {key: 'plonia', mode: 'rower', name: 'Doliną Płoni przez Pojezierza Zachodnie', km: 45, min: null, up: null, difficulty: 'średnia', surface: null,
    start: 'Szczecin (pętla przez Kołbacz i Kobylankę)', access: null, best: null,
    note: 'Strona trasy podaje ok. 45 km; na innych stronach portalu widnieje 38,4 km. Sprawdź licznikiem.', source: 'rowery.wzp.pl (Pomorze Zachodnie)', link: 'https://rowery.wzp.pl/11618-pomorze-zachodnie-dolina-ploni-przez-pojezierza-zachodnie'},
  {key: 'hintersee', mode: 'rower', name: 'Przygraniczna pętla Szczecin – Hintersee', km: 58.8, min: null, up: 204, difficulty: null, surface: null,
    start: 'Szczecin (pętla)', access: 'Na stronie trasy jest opis dojazdu autobusem.', best: null,
    note: 'Pętla przez granicę z Niemcami. Weź dowód osobisty.', source: 'rowery.wzp.pl (Pomorze Zachodnie)', link: 'https://rowery.wzp.pl/12981-pomorze-zachodnie-przygraniczna-petla-szczecin-hintersee'},
  {key: 'trzebiez', mode: 'rower', name: 'Wokół Zalewu Szczecińskiego, etap VII: Trzebież – Szczecin', km: 37, min: null, up: null, difficulty: null, surface: 'wydzielone drogi rowerowe wzdłuż drogi wojewódzkiej',
    start: 'Trzebież → Szczecin', access: null, best: null,
    note: 'Przez Police i Puszczę Wkrzańską. W jedną stronę.', source: 'rowery.wzp.pl (Pomorze Zachodnie)', link: 'https://rowery.wzp.pl/4518-pomorze-zachodnie-wokol-zalewu-szczecinskiego-etap-vii-trzebiez-szczecin'}
];
/* szacunek czasu, gdy źródło go nie podaje (wyraźnie oznaczony w aplikacji jako „ok.”) */
export const PACE_KMH = {pieszo: 4, rower: 15};

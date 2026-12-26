# Szafa we dwoje

Domowa aplikacja dla dwóch osób z trzema pokojami: **Szafa** (dobieranie ubrań), **Dom** (sprzedaż rzeczy, pudła, zapasy, druk 3D, porządki w telefonie) i **Plany** (wyjazdy, imprezy, trasy, cele). Działa w telefonie, w przeglądarce albo w aplikacji Claude.

**Aplikacja:** https://claude.ai/artifact/8zRe2MZNgDGThE5nSYFtxg

## Ekran startowy

- Po otwarciu zawsze trzy kafelki: 👕 Szafa (z temperaturą, tylko gdy prognoza jest z dzisiaj albo pogoda wpisana na dziś), 🏠 Dom (liczba spraw na dziś), 🧭 Plany (najbliższy wyjazd lub impreza).
- Powitanie i rysunek Bailey i Ivo (z Budżetu M&W, plik `cats.js`). Rysunek zmienia się z porą roku i w urodziny kotków.
- W każdym pokoju przycisk „‹ Start”. Działa też przycisk wstecz. Link `…#pudlo-7` (z kodu QR na pudle) otwiera od razu pudło nr 7.
- ⚙️ w Domu i Planach: kto używa tego telefonu, kotki (dużo / mało / wyłączone), kto sprzedaje na którym portalu, kopia wszystkich danych do pliku JSON.
- Stuknięcie w kotki otwiera małą grę (przy wyłączonych kotkach przycisk „🐟 Gra z Bailey i Ivo”).

## Dom i Plany: co robią

- **🏠 Dom:** 🏷️ Sprzedaż (Vinted i OLX), 📦 Pudła w piwnicy z kodami QR, 🗓️ Zapasy, karma, terminy, kody i naprawy, 🖨️ Druk 3D, 📱 porządki w Telefonie.
- **☀️ Na dziś** (w Domu): co wysłać, przecenić albo odświeżyć, co się kończy, terminy dokumentów, gotowe wydruki, sesja porządków w telefonie, sprawy przed wyjazdem i imprezą, przegląd celów. Pogrupowane według działów; przy każdej sprawie przycisk akcji i „Przypomnij później”, na dole „Skopiuj listę”.
- **🔍 Szukaj** (w Domu): pudła, rzeczy, sprzedaż, zapasy, terminy, naprawy, poradnik, druk 3D, telefon, wyjazdy, imprezy, trasy, cele, plany treningów i ubrania w Szafie.
- **🧭 Plany:** ✈️ Wyjazdy (auto, pociąg czy samolot od drzwi do drzwi, karta wyjazdu), 🎉 Imprezy, 🥾 Trasy wokół Szczecina, 🎯 Cele na 2027 i treningi.
- AI tylko po stuknięciu przycisku. Wynik zawsze najpierw do poprawienia, niepewne rzeczy są zaznaczone. Bez AI przyciski znikają.

## Szafa: co robi

- **Szafa:** wgrywasz zdjęcia ubrań (kilkadziesiąt naraz). Claude rozpoznaje na nich rodzaj, kolory, ciepłotę (1–5), elegancję i styl. Wszystko można poprawić ręcznie.
- **Metki:** do każdego ubrania można dodać zdjęcie metki. AI odczyta markę, model, rozmiar, skład, instrukcję prania i kod produktu, a na podstawie składu poprawi ocenę ciepła i odporności na deszcz. Przyciski „Szukaj w Google” i „Szukaj w sklepach” otwierają wyszukiwanie po marce, modelu i kodzie.
- **Dziś:** codzienny strój dla jednej osoby albo dla obu naraz (tryb „Razem” dobiera pasujące do siebie zestawy), według wybranego stylu (na co dzień, praca, elegancko, sportowo, randka, impreza, spacer).
- **Pogoda:** prognoza dla Szczecina na 7 dni z MET Norway (api.met.no). Brana jest pod uwagę temperatura odczuwalna rano, w dzień i wieczorem, a także deszcz, śnieg i wiatr.
- **Ankieta:** osobne preferencje każdej osoby, np. zmarzluch albo ktoś, komu wiecznie gorąco, co komu marznie, warstwy, kolory, odwaga w kolorach, jak często mogą się powtarzać te same rzeczy.
- **„Zakładam to”** zapisuje strój i zostaje on na ekranie (przycisk „Zmień strój”, jeśli chcesz inny). Noszone rzeczy przez kilka dni nie są proponowane ponownie. Na przyszłe dni przycisk zmienia się w „Zaplanuj”.
- **Własne zmiany stroju:** dotknij zdjęcia, żeby wybrać inną rzecz (reszta dopasuje się do niej), usuń warstwę albo dodaj „+ Warstwa / + Okrycie / + Dodatek”. ↻ podmienia jedną rzecz.
- **Pora wyjścia:** cały dzień, rano, po południu albo wieczorem. Dobór liczy się na temperaturę w tym czasie.
- **Plan tygodnia:** widok „Tydzień” układa stroje na 7 dni bez powtórek i zapisuje je jednym przyciskiem.
- **Oceny 👍/👎 i ulubione ★:** aplikacja uczy się, które rzeczy i połączenia lubisz. Ulubione zestawy można założyć jednym przyciskiem.
- **Pranie i sezon:** rzecz można oznaczyć „w praniu” na 1–3 dni albo schować na inny sezon. Wtedy nie jest proponowana.
- **Historia:** kalendarz założonych i zaplanowanych strojów, statystyki, najczęściej noszone i dawno nienoszone rzeczy.
- **Wspólne rzeczy:** parasol, szalik czy czapka mogą należeć do was obojga. W trybie „Razem” ta sama wspólna rzecz nie trafi do obu strojów naraz.
- **Styl na każdy dzień:** w widoku „Tydzień” każdy dzień ma swój styl (przycisk „Pn–pt: Praca, weekend: Na co dzień”).
- **Godziny deszczu:** zamiast samego „deszcz 60%” aplikacja pokazuje, kiedy pada (np. „Rano sucho, pada od 15 do 18: parasol przyda się na powrót”) i bierze to pod uwagę przy wybranej porze wyjścia.
- **Wyjazd:** podajesz liczbę dni, temperatury, deszcz i style, a aplikacja układa listę do walizki (jak najmniej rzeczy na jak najwięcej strojów) z odhaczaniem i strojami na każdy dzień.
- **Usuwanie tła:** co noc zadanie w Claude Code wycina tło z nowych zdjęć (model IS-Net, ten sam co w bibliotece rembg) i podmienia je w aplikacji na zdjęcia z przezroczystym tłem. Pełne oryginały zostają. Wcześniej wgrane zdjęcia dodasz do kolejki przyciskiem w Szafie albo w edycji ubrania.
- **Kadrowanie zdjęć:** przy wgrywaniu AI wskazuje ubranie i aplikacja przycina tło. Oryginał zostaje, można go przywrócić. Wcześniej wgrane zdjęcia przytniesz przyciskiem w Szafie.
- **Przypomnienia o praniu:** po kilku założeniach (domyślnie np. koszulka po 1, jeansy po 6, można zmienić) aplikacja pyta „Pora wyprać?”.
- **Ceny:** cena każdej rzeczy (wpisana albo odczytana z metki cenowej), wartość szafy i koszt jednego założenia w Historii.
- **Zdjęcie z lustra:** do zapisanego stroju można dodać zdjęcie. Widać je na ekranie Dziś i w Historii.
- **Lista zakupów:** propozycje z zakładki Zakupy (także brakujące dodatki: czapka, szalik, rękawiczki, parasol) i własne wpisy.
- **Zakupy:** podpowiada, co warto dokupić. Aplikacja sprawdza setki zestawów na pogodę w Szczecinie (najbliższe 3 miesiące albo cały rok) i Twoje style, a potem wylicza, która nowa rzecz w jakim kolorze da najwięcej lepszych strojów z tym, co już masz. Pokazuje też, do których Twoich ubrań będzie pasować. Przycisk „Zapytaj AI o zakupy” daje dodatkowe, mniej oczywiste propozycje.
- **„Zapytaj stylistę AI”:** Claude układa strój z całej szafy i wyjaśnia, dlaczego taki.

AI korzysta z planu Claude osoby, która używa aplikacji. Nie jest potrzebny osobny klucz API.

## Pliki

Artefakt claude.ai z kilku plików (możliwości: baza `db`, zdjęcia `assets`, AI `sample`, `user`, zapisywanie plików `downloads`). Pliki z `app/` publikowane są pod tymi samymi nazwami.

- `app/index.html`: strona. Zawiera całą Szafę (kod bez zmian, poza przyciskami „Start” i „🏷️ Sprzedaj”, znaczkiem „na sprzedaż”, pominięciem w propozycjach ubrań wystawionych na sprzedaż lub ukrytych po sprzedaży i wejściem do pakowania z karty wyjazdu w Planach i otwieraniem karty ubrania z szukania w Domu), ekran startowy i mały skrypt przełączający pokoje.
- `app/nowe.css`: wygląd ekranu startowego, „Domu” i „Planów” (styl Budżetu M&W, klasy `dom-*` i `pl-*`).
- `app/start.js`: kafelki, powitanie, wczytywanie pokoi dopiero po wejściu, otwieranie gry po stuknięciu w kotki.
- `app/wspolne.js`: wspólne narzędzia: baza (jedna subskrypcja na kolekcję, zapisy pojedynczych pól, usuwanie z „Cofnij”), kwoty, daty, okienka, kotki, ustawienia, kopia danych.
- `app/dom.js`, `app/plany.js`: pokoje „Dom” i „Plany” (na początku każdego krótki opis danych).
- `app/dom-pudla.js`: zakładka 📦 Pudła (pudła, rzeczy, tryb pakowania, etykiety PDF z kodem QR).
- `app/dom-sprzedaz.js`: zakładka 🏷️ Sprzedaż (tablica, karta ogłoszenia, ceny i obniżki, odpowiedzi dla kupujących, wysyłka, zysk, rodzina, licznik podatkowy, zestawy, sesja i poprawa zdjęć, „Czy to się opłaca?”).
- `app/dom-szafa.js`: most Szafa ↔ Sprzedaż: „🏷️ Sprzedaj” i „🎁 Oddaj” z karty ubrania, pytanie o ukrycie po sprzedaży, przywracanie.
- `app/dom-znajdz.js`: Sprzedaż › Znajdź: dawno nienoszone, „Przejrzyj szafę”, obchód mieszkania, lista rzeczy, o których się zapomina, kreator „sprzedać, oddać czy wyrzucić”, wycena półki.
- `app/dom-ai.js`: funkcje AI (wbudowane `sample`, tylko po stuknięciu): opis ogłoszenia ze zdjęcia, ceny z sieci ze źródłami, odpowiedź do kupującego, wycena półki, słabe punkty pomysłu, kroki drobnej naprawy, nazwy plików, ceny transportu z sieci (ze źródłami i datą), pomysły na menu (bez imion gości). Wynik zawsze najpierw do poprawienia; bez AI przyciski znikają, a wszystko da się wpisać ręcznie.
- `app/dom-druk.js`: zakładka 🖨️ Druk 3D: kolejka i koszt wydruków (filament + prąd + zapas na nieudane), szpule ubywające po wydruku, „jaki filament do czego” ze źródłami, kocie gadżety z listą bezpieczeństwa, części zamienne, wydruki na sprzedaż (test popytu i przejście do Sprzedaży), moje modele 3D z kontrolą przed publikacją.
- `app/dom-telefon.js`: zakładka 📱 Telefon: sesje porządków w zdjęciach po 10 minut, Rok w 100 zdjęciach (pokaz i kolaż), kopie plików z nowymi nazwami i przepis na Skrót, kontakty z pliku .vcf (duplikaty, puste wpisy, +48; tylko w pamięci strony), przegląd uprawnień raz na kwartał.
- `app/dom-zapasy.js`: zakładka 🗓️ Zapasy: karma (kiedy się skończy, kiedy zamówić, ostrzeżenie przed zapasem starej karmy po zmianie), zapasy domowe z „kup więcej”, terminy dokumentów, kody i wyprzedaże, drobne naprawy.
- `app/dom-poradnik.js`: Zapasy › Poradnik: karty Siri i Skrótów (lampy MiLight), Wi-Fi dla gości z kodem QR, instrukcja dla opiekuna kotów (obraz, PDF z listą na każdy dzień, tekst).
- `app/dom-zasady.js`: jedyne miejsce z przepisami i liczbami z zewnątrz (zasada 6 miesięcy dla PIT, progi DAC7, gabaryty InPost i ORLEN Paczka; nazwy ekranów iPhone'a (iOS 27); druk 3D: moc K1 Max, odporność filamentów z kart Prusament, prowizje portali z modelami, działalność nierejestrowana; trasy startowe wokół Szczecina), każde ze źródłem i datą sprawdzenia.
- `app/pl-wyjazdy.js`: Plany › ✈️ Wyjazdy: auto, pociąg czy samolot (pełny koszt od drzwi do drzwi, razem i na osobę, czas, przesiadki, podpowiedź), karta wyjazdu z noclegami i sprawami przed wyjazdem; przyciski do pakowania w Szafie i do instrukcji dla opiekuna kotów (bez drugiej listy pakowania).
- `app/pl-imprezy.js`: Plany › 🎉 Imprezy: goście z potwierdzeniem, dietą i alergiami, menu i zakupy przeliczone na liczbę osób (kto co kupuje albo przynosi), zadania z terminem i osobą, plan godzinowy, koszty z rozliczeniem przy składce, szablony (domówka, urodziny, sylwester, grill, kolacja), zaproszenie i „kto co przynosi” jako tekst, notatka po imprezie.
- `app/pl-trasy.js`: Plany › 🥾 Trasy: trasy piesze i rowerowe (długość, czas, trudność, nawierzchnia, start, dojazd, najlepsza pora, link do przebiegu), filtry pieszo/rower, do ilu km, ile mam czasu, „Losuj na dziś”, pogoda (tylko aktualna prognoza), przejścia z datą, osobami, zdjęciem i oceną, kilometry w roku. 8 tras startowych z mapa-turystyczna.pl i rowery.wzp.pl (w `dom-zasady.js`, ze źródłem i datą).
- `app/pl-cele.js`: Plany › 🎯 Cele i treningi: cele na 2027 (moje, Werci, wspólne; mierzalny wynik, termin, małe kroki, postęp; najwyżej 5 aktywnych na osobę), przegląd co kwartał (idzie, zmienić, odpuścić), plany treningów, szybkie zapisywanie serii, ciężaru, dystansu i czasu z podpowiedzią poprzedniego wyniku, rekordy i wykres postępów.
- `app/pl-gra.js`: mała gra (stuknij w kotki na ekranie startowym): wybierz Bailey albo Ivo, 60 sekund łapania smakołyków i rybek, unikanie odkurzacza, sterowanie jednym palcem; rekordy Matiego i Werci obok siebie, dźwięk domyślnie wyłączony, pauza po wyjściu z ekranu, spokojna wersja przy ograniczonym ruchu. Kod wczytuje się dopiero po stuknięciu.
- `app/qr.js`: generator kodów QR (biblioteka qrcode-generator 1.4.4, Kazuhiko Arase, licencja MIT), wczytywany dopiero przy etykietach.
- `app/cats.js`: rysunki Bailey i Ivo, skopiowane bez zmian z repozytorium Budżetu M&W.
- `scripts/tlo.py`: usuwa tło ze zdjęć (onnxruntime, numpy, pillow). Używa go nocne zadanie: pobiera zdjęcia z `bgQueue: true`, wycina tło, wgrywa wyniki i podmienia `assetId` i `thumbId`. Ubrania z Szafy dostają przezroczyste tło (`.webp`), rzeczy do sprzedaży (`dom_items`) białe albo jasnoszare tło (`.jpg`), bo portale nie przyjmują przezroczystości. Oryginał zawsze zostaje (`origId`).
- `scripts/pogoda.py`: pobiera prognozę i tworzy dokument `weather/szczecin`. Zaplanowane zadanie w Claude Code uruchamia go codziennie o 4:47 (czasu polskiego) i zapisuje wynik do bazy aplikacji. Gdy prognozy brakuje, pogodę można wpisać ręcznie i widzą ją obie osoby.

## Dane w bazie

| Kolekcja | Zawartość |
|---|---|
| `items` | ubrania: `owner` (`a`/`b`), `name`, `slot` (top, mid, bottom, dress, outer, shoes, acc), `colors`, `warmth`, `formality`, `styles`, `rain`, `assetId`, `thumbId` (miniatura), `origId` (zdjęcie przed przycięciem), `tagAssetId` i `label` (metka), `needsReview`, `laundryUntil`, `stored`, `price`, `washEvery`, `washedAt`, `bgQueue` / `bgDone` / `bgFail` (usuwanie tła); `owner: "ab"` = wspólne. Dopisywane przez pokój Dom (opcjonalne): `forSale` (w Sprzedaży: znaczek, brak w propozycjach), `saleId`, `soldHidden` (sprzedane lub oddane i ukryte; nic nie jest usuwane) |
| `people` | ankieta osób `a` i `b` |
| `weather/szczecin` | prognoza na 7 dni, z godzinami opadów (`rainWindows`) |
| `manual` | pogoda wpisana ręcznie: `{data}` → `t`, `rain` |
| `worn` | historia: `{pid}_{data}` → lista założonych rzeczy, styl, ocena, zdjęcie (`photoId`) |
| `plan` | plany: `{pid}_{data}` → lista rzeczy |
| `feedback` | oceny 👍/👎 zestawów |
| `favorites` | ulubione zestawy |
| `wishlist` | lista zakupów |

## Dane w bazie: Dom i Plany

Zasady wspólne dla wszystkich nowych kolekcji:

- Każdy dokument ma `createdAt`, `updatedAt` (ISO), `by` (`a` Mati, `b` Wercia), `deleted` (`true` = usunięte, w aplikacji jest „Cofnij”) i `deletedAt`. Niczego nie kasujemy na stałe.
- **Kwoty zawsze w groszach** (liczby całkowite): 4500 = 45,00 zł. Uwaga: `items.price` w Szafie jest w złotych.
- Daty dni jako `RRRR-MM-DD` (czas lokalny).
- Osoby: `a` Mati, `b` Wercia, `ab` wspólne, `fam:<imię>` ktoś z rodziny.
- Zdjęcia: `{assetId, thumbId, sha}` (duża wersja do 1600 px i miniatura 360 px w `assets`, w bazie tylko identyfikatory). `sha` to skrót pliku: to samo zdjęcie dodane drugi raz nie jest wgrywane ponownie.
- Zmiany zapisywane są jako pojedyncze pola (`update`), żeby dwa telefony nie nadpisywały sobie danych. Karta zapisuje tylko pola zmienione od jej otwarcia, a listy z `id` (sprawy, noclegi, goście, menu, zadania, wydatki, kroki) łączy element po elemencie z tym, co jest w bazie: gdy dwie osoby dopiszą coś naraz, nic nie ginie. Jeśli obie zmienią to samo pole tego samego elementu, zostaje zapis późniejszy.
- Aplikacja działa na **jednym koncie Claude** dla obojga, więc wszystko, także `data/users/{id}`, widzą oboje. Pole `who` mówi, czyje to jest.
- Nie zapisujemy haseł w kodzie, numerów ani skanów dokumentów. Hasło do Wi-Fi dla gości żyje tylko w bazie.

| Kolekcja | Zawartość | Etap |
|---|---|---|
| `dom_settings` | dokument `main` (Druk 3D: `kwhPrice` grosze za kWh, `printerW`, `failPct`): `kotki` (`lots`/`few`/`off`), `sellers` (`{vinted, olx, allegro}` → `a`/`b`: kto ma konto sprzedawcy, domyślnie Vinted = Wercia, OLX i Allegro = Mati), `labelQr` (kod QR na etykietach, domyślnie tak), `walk` (obchód mieszkania: pokój → numer następnego pytania), `found` (lista „o tym łatwo zapomnieć”: klucz → `none`/`sale`), `reviewed` (przegląd szafy: id ubrania → data), `family` (imiona rodziny), opcjonalnie `appUrl` (adres w kodach QR); sprzedaż: `discDays` (14), `discPct` (10), `relistDays` (30), `startPct` (110), `minPct` (80), `famShare` (50), `myRate` (grosze/h), `eurRate` (zł za 1 €, wpisywany ręcznie). Kolejne ustawienia (obniżki, druk 3D, stawka za godzinę) dochodzą w następnych etapach. | 1–4 |
| `dom_items` | rzeczy: `name`, `photos` [`{assetId, thumbId, sha}`], `kind` (ubranie, buty, ksiazka, gra, zabawka, elektronika, kable, sport, dom, dekoracja, narzedzia, kot, kosmetyki, wydruk, inne), `brand`, `size`, `dims` `{l, w, h}` w cm, `weightG` w gramach, `condition` (nowy, jaknowy, dobry, slady, naprawa, czesci), `flaws`, `owner`, `boxId`, `boughtAt`, `buyPrice` (grosze), `note`; z Szafy także `fromItem` (id w `items`), `model`, `materials`, `colors`, `pattern`; usuwanie tła: `bgQueue`, `bgIdx` (które zdjęcie), `bgColor` (white/grey), `bgDone`, `bgFail`, a w zdjęciu po zmianie `origId`, `origThumb`, `origSha`, `bg` | 2, 4 |
| `dom_boxes` | pudła: `no` (numer, unikalny), `name`, `place`, `photo` `{assetId, thumbId, sha}`, `note`. Kod QR na etykiecie prowadzi do `…#pudlo-<no>` | 2 |
| `dom_sales` | ogłoszenia i sprzedaż: `itemIds` (rzeczy z `dom_items`; więcej niż jedna = zestaw), `title`, `desc`, `keywords`, `stage` (pomysl, zdjecia, gotowe, wystawione, wyslac, sprzedane, oddane, wyrzucone), `portal` (vinted, olx, allegro), `url`, `price`, `minPrice`, `comps` (ceny podobnych ofert), `likes`, `listedAt`, `refreshedAt`, `priceChangedAt`, `priceHistory` [`{d, price}`], `shots`, `fragile`, `soldAt`, `soldPrice`, `packCost`, `otherCost`, `seller` (a/b), `taxKind` (private, resale, print), `famShare` (% zysku dla rodziny), `settled`, `settledAt`, `setId`, `snoozeUntil`, `source` (szafa, mail), `fromItem`, `giveAway` (do oddania) | 3, 4 |
| `dom_ideas` | „Czy to się opłaca?”: `name`, `type` (usluga, produkt, plik, odsprzedaz), `price`, `cost`, `startCost`, `goal`, `hours`, `test` `{plan, success, until, result, resultAt, inquiries}`, `fromPrint` (test popytu wydruku) | 3 |
| `dom_stock` | karma Bailey i Ivo w dokumentach `karma-mokra` i `karma-sucha` (stałe id): `qty` (mokra w puszkach, sucha w gramach), `qtyAt` (data policzenia; dalej aplikacja odejmuje dzienne zużycie), `cats` (2), `meals` (3), `times`, `perMealG`, `perDayG`, `canG` (400), `containerG` (pojemnik 7500 g), `leadDays` (7), `switchDate` (2027-03-15: karma dla dorosłych po sterylizacji), `newFood`; zapasy domowe (`kind: 'item'`): `name`, `cat`, `qty`, `unit`, `min`, `usualPrice`, `seenPrice`, `seenAt`, `lastGoodPrice`, `lastGoodAt` (grosze), `perishable`, `shop` | 5 |
| `dom_docs` | terminy dokumentów: `who`, `type` (dowod, paszport, prawojazdy, probny, inne), `name`, `until`, `remindDays`. Bez numerów i skanów | 5 |
| `dom_coupons` | `type` (code, cashback, sale), `shop`, `code`, `what`, `until` (kod znika po terminie), `date` i `remindDays` (wyprzedaż) | 5 |
| `dom_repairs` | `title`, `area` (inne, prad, gaz, woda: przy trzech ostatnich karta mówi, kiedy wezwać fachowca), `steps`, `tools`, `parts`, `cost` (grosze), `before`, `after` (zdjęcia), `status` (todo, done), `doneAt` | 5 |
| `dom_cards` | poradnik: karty `type: 'scene'` (`icon`, `title`, `when`, `steps`, `siri`); `wifi` (`ssid`, `pass`, `enc`, `hidden`; hasło żyje tylko w bazie, kod QR rysuje telefon); `opiekun` (instrukcja dla opiekuna kotów: `from`, `to`, `food`, `litter`, `water`, `play`, `habits`, `avoid`, `keys`, `extra`, `phoneUs`, `vetName`, `phoneVet`, `clinic`, `alarm`, `withWifi`, `withAlarm`) | 5 |
| `dom_prints` | wydruki 3D: `title`, `kind` (zwykly, kot, czesc, sprzedaz), `status` (plan, queue, printing, done, failed), `file`, `link`, `filamentId`, `grams`, `minutes`, `qty`, `photo`, `startedAt`, `doneAt`, `failReason`, `usedG`, `deducted` (gramy już odjęte ze szpuli); kocie: `safe` `{small, edges, strings, stable, nochew}`; część: `device`, `dims`, `broken` (zdjęcie), `source`; na sprzedaż: `price`, `license`, `ideaId`, `saleId`, `itemId` | 6 |
| `dom_filaments` | szpule: `type` (PLA, PETG, ASA, TPU, ABS, inne), `brand`, `colorName`, `color`, `totalG`, `leftG` (maleje po wydruku), `price` (grosze za szpulę), `openedAt`, `empty` | 6 |
| `dom_models` | moje modele 3D (pliki): `name`, `status` (idea, design, tested, listed), `photos`, `version`, `filament`, `settings`, `portal`, `link`, `price`, `fee` (% prowizji po sprawdzeniu), `license`, `downloads`, `sales`, `revenue`, `checks` `{test, photos, desc, license, noip}` | 6 |
| `dom_phone` | porządki w telefonie, osobno Mati (`a`) i Wercia (`b`): `{who}-sesje` (`sessions` `[{date, type, freedMB, min}]`, `backupAt`, `snoozeUntil`), `{who}-uprawnienia` (`lastReview`, `done`), zdjęcia „Rok w 100” (`kind: 'year'`, `who`, `year`, `month`, `assetId`, `thumbId`, `sha`, `caption`, `order`). Kontakty i pliki do zmiany nazw NIE trafiają do bazy ani do AI | 7 |
| `pl_trips` | wyjazdy: `name`, `from`/`to` (miejsca), `start`/`end` (daty), `who` {a, b}, `others`, `transport`, `round`, `cmp` {car {km, l100, fuelPrice (grosze za litr), tolls, parking, overnight, hours}, train {ticket, toStation, toStationH, hours, transfers}, plane {ticket, baggage, toAirport, parking, toAirportH, beforeH, hours, transfers}}, `src` [{title, url}], `srcAt`, `stays` [{name, from, to, price, link}], `todo` [{text, due, done}], `note`, `snoozeUntil` | 8 |
| `pl_parties` | imprezy: `name`, `kind` (szablon), `date`, `time`, `place`, `hosts`, `budget`, `maybe`, `guests` [{name, rsvp, diet, allergy}], `menu` [{name, kind, perPerson, unit, who, done}], `tasks` [{text, due, who, done}], `timeline` [{time, text}], `costs` [{text, amount, paidBy}], `split`, `splitWho`, `after` {good, tooMuch}, `invite`, `snoozeUntil` | 8 |
| `pl_routes` | trasy wokół Szczecina: `name`, `mode` (pieszo, rower), `km`, `min` (czas ze źródła albo wpisany; pusty = szacunek „ok.” w widoku), `up`, `difficulty`, `surface`, `start`, `access`, `best`, `note`, `link` (tylko https), `source`, `checked` (data sprawdzenia), `starter` (trasa startowa, id `start-<klucz>`), `walks` [{date, with, km, rating, note, photo {assetId, thumbId, sha}}] | 9 |
| `pl_goals` | wspólne cele (`who: 'ab'`): `title`, `unit`, `start`, `target`, `current`, `deadline`, `steps` [{text, done}], `log` [{date, value}], `status` (active, done, dropped), `reviews` [{q, verdict, note, date}] | 9 |
| `pl_game` | gra z Bailey i Ivo, dokument na osobę (`a`, `b`): `who`, `best` {bailey, ivo}, `bestAt` {bailey, ivo}, `games`, `last` | 10 |
| `data/users/{id}` | prywatna część konta, każdy dokument z polem `who`: cele osobiste (`kind: 'goal'`, pola jak w `pl_goals`), plany treningów (`kind: 'tplan'`: `name`, `type`, `exercises` [{name, kind: sila, dystans, czas}]), treningi (`kind: 'tlog'`: `date`, `planId`, `items` [{name, kind, sets [{reps, kg}], km, min}], `note`). Bez kalorii | 9 |

Dokładne pola każdej kolekcji opisuję w tej tabeli i na początku `dom.js` / `plany.js` w etapie, w którym powstaje.

### Sprzedaż: jak liczy aplikacja

- Zysk = cena sprzedaży − opakowanie − inne koszty. Przy rzeczy rodziny część zysku (domyślnie 50%) jest dla nich, a przycisk „Rozliczone” to odhacza.
- Cena: mediana wpisanych cen podobnych ofert; start = 110% mediany, minimum = 80% (zaokrąglone do złotych, zmienisz w ⚙️).
- Obniżka: po 14 dniach bez zmian −10%, zaokrąglone w dół do złotych, nigdy poniżej ceny minimalnej. Rzeczy bez polubień po 30 dniach: „wystaw od nowa”.
- PIT: rzecz wolna od podatku od pierwszego dnia 7. miesiąca po miesiącu zakupu (zakup 10.01.2026 → 1.08.2026).
- Licznik DAC7: osobno dla każdej osoby, portalu i roku; liczy tylko rzeczy prywatne, odsprzedaż i wydruki pokazuje osobno. To informacja, nie porada podatkowa.
- Aplikacja nie loguje się na Vinted ani OLX: przyciski tylko otwierają ich wyszukiwarkę, ceny wpisujesz sam. Jeśli AI ma wyszukiwanie w sieci, „🔎 Poszukaj cen w sieci” pokazuje znalezione oferty z linkami; wpisują się tylko te, które zostawisz zaznaczone.
- AI dostaje tylko opis rzeczy i zdjęcia, bez imion i adresów. Nie zgaduje marki, składu ani rozmiaru: to, co widzi na zdjęciu, pokazuje jako podpowiedź do sprawdzenia.

# Szafa we dwoje

Aplikacja do dobierania ubrań dla dwóch osób. Działa w telefonie, w przeglądarce albo w aplikacji Claude.

**Aplikacja:** https://claude.ai/artifact/8zRe2MZNgDGThE5nSYFtxg

## Co robi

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

- `app/szafa.html`: cała aplikacja (artefakt claude.ai: baza `db`, zdjęcia `assets`, AI `sample`).
- `scripts/tlo.py`: usuwa tło ze zdjęć ubrań (onnxruntime, numpy, pillow). Używa go nocne zadanie: pobiera zdjęcia z `bgQueue: true`, wycina tło, wgrywa wyniki i podmienia `assetId` i `thumbId`.
- `scripts/pogoda.py`: pobiera prognozę i tworzy dokument `weather/szczecin`. Zaplanowane zadanie w Claude Code uruchamia go codziennie o 4:47 (czasu polskiego) i zapisuje wynik do bazy aplikacji. Gdy prognozy brakuje, pogodę można wpisać ręcznie i widzą ją obie osoby.

## Dane w bazie

| Kolekcja | Zawartość |
|---|---|
| `items` | ubrania: `owner` (`a`/`b`), `name`, `slot` (top, mid, bottom, dress, outer, shoes, acc), `colors`, `warmth`, `formality`, `styles`, `rain`, `assetId`, `thumbId` (miniatura), `origId` (zdjęcie przed przycięciem), `tagAssetId` i `label` (metka), `needsReview`, `laundryUntil`, `stored`, `price`, `washEvery`, `washedAt`, `bgQueue` / `bgDone` / `bgFail` (usuwanie tła); `owner: "ab"` = wspólne |
| `people` | ankieta osób `a` i `b` |
| `weather/szczecin` | prognoza na 7 dni, z godzinami opadów (`rainWindows`) |
| `manual` | pogoda wpisana ręcznie: `{data}` → `t`, `rain` |
| `worn` | historia: `{pid}_{data}` → lista założonych rzeczy, styl, ocena, zdjęcie (`photoId`) |
| `plan` | plany: `{pid}_{data}` → lista rzeczy |
| `feedback` | oceny 👍/👎 zestawów |
| `favorites` | ulubione zestawy |
| `wishlist` | lista zakupów |

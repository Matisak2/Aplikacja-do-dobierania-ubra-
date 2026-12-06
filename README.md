# Szafa we dwoje

Aplikacja do dobierania ubrań dla dwóch osób. Działa w telefonie, w przeglądarce albo w aplikacji Claude.

**Aplikacja:** https://claude.ai/artifact/8zRe2MZNgDGThE5nSYFtxg

## Co robi

- **Szafa:** wgrywasz zdjęcia ubrań (kilkadziesiąt naraz). Claude rozpoznaje na nich rodzaj, kolory, ciepłotę (1–5), elegancję i styl. Wszystko można poprawić ręcznie.
- **Metki:** do każdego ubrania można dodać zdjęcie metki. AI odczyta markę, model, rozmiar, skład, instrukcję prania i kod produktu, a na podstawie składu poprawi ocenę ciepła i odporności na deszcz. Przyciski „Szukaj w Google” i „Szukaj w sklepach” otwierają wyszukiwanie po marce, modelu i kodzie.
- **Dziś:** codzienny strój dla jednej osoby albo dla obu naraz (tryb „Razem” dobiera pasujące do siebie zestawy), według wybranego stylu (na co dzień, praca, elegancko, sportowo, randka, impreza, spacer).
- **Pogoda:** prognoza dla Szczecina na 7 dni z MET Norway (api.met.no). Brana jest pod uwagę temperatura odczuwalna rano, w dzień i wieczorem, a także deszcz, śnieg i wiatr.
- **Ankieta:** osobne preferencje każdej osoby, np. zmarzluch albo ktoś, komu wiecznie gorąco, co komu marznie, warstwy, kolory, odwaga w kolorach, jak często mogą się powtarzać te same rzeczy.
- **„Zakładam to”** zapisuje strój. Noszone rzeczy przez kilka dni nie są proponowane ponownie.
- **Zakupy:** podpowiada, co warto dokupić. Aplikacja sprawdza setki zestawów na pogodę w Szczecinie (najbliższe 3 miesiące albo cały rok) i Twoje style, a potem wylicza, która nowa rzecz w jakim kolorze da najwięcej lepszych strojów z tym, co już masz. Pokazuje też, do których Twoich ubrań będzie pasować. Przycisk „Zapytaj AI o zakupy” daje dodatkowe, mniej oczywiste propozycje.
- **„Zapytaj stylistę AI”:** Claude układa strój z całej szafy i wyjaśnia, dlaczego taki.

AI korzysta z planu Claude osoby, która używa aplikacji. Nie jest potrzebny osobny klucz API.

## Pliki

- `app/szafa.html`: cała aplikacja (artefakt claude.ai: baza `db`, zdjęcia `assets`, AI `sample`).
- `scripts/pogoda.py`: pobiera prognozę i tworzy dokument `weather/szczecin`. Codzienne zadanie zaplanowane w Claude Code może go uruchamiać rano i zapisywać wynik do bazy aplikacji (jeszcze nie jest ustawione).

## Dane w bazie

| Kolekcja | Zawartość |
|---|---|
| `items` | ubrania: `owner` (`a`/`b`), `name`, `slot` (top, mid, bottom, dress, outer, shoes, acc), `colors`, `warmth`, `formality`, `styles`, `rain`, `assetId`, `lastWorn` |
| `people` | ankieta osób `a` i `b` |
| `weather/szczecin` | prognoza na 7 dni |
| `worn` | historia: `{pid}_{data}` → lista założonych rzeczy |

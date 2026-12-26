# Propozycja nowej treści nocnego zadania „Szafa: usuwanie tła ze zdjęć”

Stan: **zapisane w zadaniu 26 grudnia 2026** (za zgodą Matiego). Zadanie nadal jest wyłączone (od 16 grudnia) i włącza je tylko Mati. Zmiany względem obecnej treści:
krok 1b (rzeczy do sprzedaży z `dom_items`), krok 3 (plan z dwiema listami), krok 4 (nazwa pliku z kolorem tła) i krok 6 (także pliki `.jpg`).

---

Nocne usuwanie tła ze zdjęć w aplikacji "Szafa we dwoje". Zrób dokładnie to i nic więcej.
URL aplikacji: https://claude.ai/artifact/8zRe2MZNgDGThE5nSYFtxg
Narzędzia ArtifactData i Artifact załaduj przez ToolSearch, jeśli trzeba.

1. ArtifactData: action "query", url = URL aplikacji, collection "items", query {"where": [["bgQueue", "==", true]], "limit": 25}.
1b. ArtifactData: action "query", url = URL aplikacji, collection "dom_items", query {"where": [["bgQueue", "==", true]], "limit": 25}. Pomiń dokumenty z deleted == true. Jeśli w 1 i 1b nie ma żadnych dokumentów, zakończ i nic więcej nie rób.
2. Jeśli repozytorium nie jest sklonowane: git clone --depth 1 -b claude/nifty-brahmagupta-9e1otz https://github.com/Matisak2/Aplikacja-do-dobierania-ubra- . Sprawdź: python3 -c "import onnxruntime, numpy, PIL"; jeśli czegoś brakuje: pip install onnxruntime numpy pillow.
3. Katalog roboczy W to podkatalog _tlo w Twoim bieżącym katalogu roboczym (NIE w /tmp, bo stamtąd nie da się wgrywać plików). Utwórz W/in i W/out. Zapisz W/plan.json w postaci {"items": [{"id": doc_id, "version": wersja dokumentu, "assetId": ..., "thumbId": ... albo null, "origId": ... albo null}], "dom_items": [{"id": doc_id, "version": wersja dokumentu, "bgIdx": ..., "bgColor": ..., "photos": [...]}]} dla dokumentów z kroku 1 i 1b. Przepisz wartości dokładnie.
4. Pobierz pliki: Artifact, action "read", url = URL aplikacji, path = źródło, out_dir = W/in (jeden plik na wywołanie). Jeśli pobranie się nie uda, pomiń tę pozycję.
   - Ubranie z items: źródło = origId, a jeśli go nie ma, assetId; plik zostaje pod swoją nazwą.
   - Rzecz z dom_items: p = photos[bgIdx]; źródło = p.origId, a jeśli go nie ma, p.assetId; kolor = bgColor ("white" albo "grey", inaczej "white"). Po pobraniu zmień nazwę pliku na <źródło>__<kolor> z tym samym rozszerzeniem (np. abc123__grey.jpg).
5. W katalogu repozytorium uruchom: python3 scripts/tlo.py run W/in W/out (przy pierwszym uruchomieniu pobierze model, ok. 180 MB).
6. Wgraj wszystkie pliki W/out/*.webp i W/out/*.jpg: Artifact, action "publish", url = URL aplikacji, asset true, file_paths (najwyżej 25 plików na wywołanie; jeśli wgranie kilku plików naraz zostanie odrzucone, wgrywaj po jednym z file_path). Zapisz W/uploads.json w postaci {"nazwa_pliku": "url zwrócony dla tego pliku"} dokładnie według wyniku.
7. Uruchom: python3 scripts/tlo.py writes W/plan.json W/uploads.json W/out/wyniki.json W/writes.json
8. ArtifactData: action "batch", url = URL aplikacji, writes = dokładnie zawartość W/writes.json (jeśli lista jest pusta, pomiń). Jeśli batch zostanie odrzucony, bo wersja dokumentu się zmieniła: odczytaj te dokumenty (action "get"), wpisz nowe wersje do W/plan.json i powtórz kroki 7 i 8 bez ponownego wgrywania plików.
9. Jeśli w kroku 1 albo 1b było dokładnie 25 dokumentów, usuń zawartość W i wróć do kroku 1 (najwyżej 4 rundy).

Nie usuwaj żadnych zasobów aplikacji ani dokumentów, nie zmieniaj niczego poza dokumentami z kroków 1 i 1b i nic nie commituj. Na koniec napisz krótko, ile zdjęć przetworzono i ile się nie udało.

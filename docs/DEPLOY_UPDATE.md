# Aktualizacja wdrożenia produkcyjnego S.O.K.

**Wersja dokumentacji:** 1.68.6

**Stan repozytorium:** 2026-12-06. Szczegóły architektury i ograniczeń znajdują
się w [DEPLOYMENT.md](DEPLOYMENT.md).

## Zakres

Instrukcja dotyczy istniejącego serwera Ubuntu/Debian z lokalnym PostgreSQL 18
i aplikacją w Docker Compose. Zwykła aktualizacja używa taga release przez
`scripts/deploy.mjs`. Nie używaj `install-linux-server.sh` do aktualizacji i nie
stosuj ręcznie `git pull`, `prisma db push` ani `docker compose down -v`.

## Przed aktualizacją

- Ustal dokładny, zatwierdzony tag wydania dostępny na `origin`.
- Zaplanuj okno serwisowe i powiadom użytkowników.
- Zaloguj się na serwer i przejdź do katalogu repozytorium.
- Upewnij się, że `.env` zawiera właściwe dane, a `git status` jest czysty.
- Sprawdź, że usługi `app` i `postgres` działają; skrypt potrzebuje kontenera
  aplikacji do wykonania oraz weryfikacji backupu głównej bazy.
- Potwierdź dostępność aktualnej kopii głównej bazy oraz osobnej kopii
  alokatora `sok_id_allocator`. Standardowy backup aplikacji nie obejmuje
  alokatora.

```bash
cd /ścieżka/do/Oferty_PV
git status --short --branch
docker compose ps
npm run deploy -- docker <zatwierdzony-tag> --dry-run
```

Obecny checkout wskazuje tag `v1.68.4`; to przykład odpowiadający tej wersji
repozytorium, a nie gwarancja, że jest to najnowszy tag opublikowany na
`origin`. W produkcyjnych komendach zawsze podaj tag, który administrator
sprawdził i zatwierdził.

## Wykonanie aktualizacji

Po sprawdzeniu dry-run uruchom tę samą komendę bez `--dry-run`:

```bash
npm run deploy -- docker <zatwierdzony-tag>
```

Skrypt wykonuje kolejno: kontrolę czystego checkoutu, gotowości PostgreSQL,
backup i weryfikację głównej bazy, pobranie oraz checkout taga, build obrazu,
zatrzymanie `app`, jednorazowe uruchomienie `db-migrate`, start `app`, kontrolę
readiness, `prices:verify` i smoke PDF. Nie uruchamia `db-bootstrap`, nie
resetuje wolumenów i nie importuje cenników do istniejącej bazy. Po zakończeniu
checkout pozostaje na wdrożonym tagu.

Po sukcesie sprawdź:

```bash
docker compose ps
curl -fsS http://127.0.0.1:3000/health/ready
curl -fsS http://127.0.0.1:3000/api/version
```

### Jednorazowe uzupełnienie cen Studni w Kartotece

Wersja z migracją `studnie_list_display_price` zapisuje cenę listy przy nowych
zapisach. Po aktualizacji istniejące oferty Studni wymagają jednorazowego,
bezpiecznego backfillu, aby korzystać z tej samej szybkiej ścieżki. Najpierw
uruchom raport bez zapisu, sprawdź liczbę rekordów kwalifikujących się i
pominiętych, a następnie zastosuj backfill:

```bash
docker compose exec -T app npm run backfill:studnie-list-display-price
docker compose exec -T app npm run backfill:studnie-list-display-price -- --apply
docker compose exec -T app npm run backfill:studnie-list-display-price
```

Ostatni raport powinien pokazać `Eligible: 0`. Oferty bez poprawnego
`wellsExport` pozostają bez wartości w nowej kolumnie i nadal korzystają z
dotychczasowego JSON fallbacku. Backfill można bezpiecznie wznowić: zapis
aktualizuje tylko rekordy, których JSON nie zmienił od odczytu i których
kolumna nadal jest pusta.

Zewnętrzny reverse proxy HTTPS pozostaje uruchomiony niezależnie od Compose.
Sprawdź też logowanie i podstawowy odczyt/zapis oferty z przeglądarki.

## Przerwanie i odzyskiwanie

- Błąd migracji przerywa deploy przed startem aplikacji.
- Błąd smoke po starcie zatrzymuje `app`; skrypt nie przywraca automatycznie
  backupu.
- `npm run rollback` jest fail-closed i obecnie zwraca `Rollback NO-GO`.
  Odwrócona projekcja danych relacyjnych do formatu poprzedniej wersji nie jest
  zaimplementowana.
- Nie cofaj samej wersji aplikacji ani nie odtwarzaj starej kopii bazy po
  zapisach wykonanych przez nową wersję. Najpierw zabezpiecz obecne dane,
  sprawdź migracje i logi oraz przygotuj naprawę do przodu. Restore może usunąć
  nowsze zapisy i wymaga osobnego, uzgodnionego planu.
- Przy odtworzeniu całego PostgreSQL zachowaj najnowszą kopię głównej bazy i
  alokatora. Po odtworzeniu uruchom `npm run id-pzk-allocator:verify` przed
  dopuszczeniem zapisów. Jeśli alokator jest cofnięty lub nieznany, pozostaw
  zapisy nowych pozycji zablokowane; nie odtwarzaj jego high-water z samego
  `MAX(ID_PZK)`.

Backup/restore, instalację i architekturę opisuje kanoniczny
[runbook produkcyjny](DEPLOYMENT.md). Ta procedura nie potwierdza wdrożenia na
konkretnym serwerze ani nie zastępuje walidacji kopii i procedury awaryjnej.

# API — dokumentacja endpointów

**Wersja:** 1.68.7<br>
**Ostatnia aktualizacja:** 2026-12-04

**Swagger/OpenAPI:** `/api/docs` (po uruchomieniu serwera), surowy JSON: `GET /api/docs.json`. Specyfikacja jest generowana z adnotacji `@openapi` w wybranych plikach; jej pokrycie jest częściowe i nie stanowi kompletnego źródła kontraktów.

> **Uwaga:** Poniższy katalog opisuje główne i znane endpointy, ale nie jest kompletnym zestawieniem każdej metody, walidatora, autoryzacji i odpowiedzi. `/api/docs` zawiera tylko operacje udokumentowane adnotacjami OpenAPI. Dla wiążącego zachowania sprawdź montaż tras, middleware, walidator, implementację i testy; niespójności zgłaszaj do uzupełnienia.

---

## Endpointy publiczne

### `GET /health`

Sprawdzenie statusu serwera. Docker `HEALTHCHECK` korzysta z `/health/ready`,
który dodatkowo sprawdza połączenie z bazą.

**Odpowiedź:**

```json
{
    "status": "ok",
    "timestamp": "2026-06-30T12:00:00.000Z"
}
```

> Pełna diagnostyka (`branch`, `buildDate`, `environment`, `dbVersion`, `uptime`, `memory`) **nie** jest publiczna — `GET /api/admin/system-info` wymaga admina. Numer wersji jest publiczny przez `/api/version`, a skrócony hash commita wymaga sesji przez `/api/version/commit`. I-011.

### `GET /api/version`

Publiczny numer wersji aplikacji.

**Odpowiedź:**

```json
{ "version": "1.68.7" }
```

### `GET /health/live`

Liveness — czy proces Express odpowiada (publiczny). Odpowiedź: `{status: "ok", timestamp}`.

### `GET /health/ready`

Readiness — czy baza gotowa (publiczny, `SELECT 1`). Odpowiedź `200 {status: "ready", db: "ok", timestamp}` lub `503 {status: "not_ready", db: "error", timestamp}` (bez klucza `error`).

### `GET /health/backup`

Świeżość ostatniego backupu (marker `.last-backup.json`, nie dotyka bazy). `200 {status: "ok", ageHours, maxAgeHours, lastBackupAt, file, timestamp}` lub `503 {status: "stale", ...}` przy braku/przestarzałej kopii.

### `GET /health/pdf`

Stan generowania PDF / Chromium (publiczny, minimalny — I-011). Tryb lekki nie launchuje przeglądarki. Odpowiedź `200 {status: "ok"}` lub `503 {status: "degraded"}` — bez diagnostyki (klasyczny objaw degraded: cache Puppeteera w `/root/.cache` niewidoczny dla `USER node`; szczegóły w logach serwera i `/api/admin/system-info` dla admina).

Z `?smoke=1` (wyłącznie sesja admina: 401 anon, 403 non-admin) renderuje jedną stronę testową end-to-end: `200 {status, smoke: {ok: true, bytes}}` lub generyczne `503 {status: "degraded", smoke: {ok: false}}` bez szczegółów błędu. Deploy dockerowy weryfikuje ten endpoint automatycznie (`npm run deploy:check:pdf`; smoke loguje się jako admin, bez hasła w env jest SKIPPED).

### `GET /metrics`

Metryki systemu (tylko admin: 401 anon / 403 non-admin) — P50/P95/P99 per endpoint, DB, loop-lag, PDF i ograniczone metryki AI.

- `endpoints.*.n` i `errors` to liczby żądań i odpowiedzi 5xx od startu procesu. `recent.n`, `recent.errors` oraz P50/P95 opisują do 512 ostatnich odpowiedzi danej trasy. Próbka ma stały limit liczby odpowiedzi i nie reprezentuje przedziału czasowego. Nierozpoznane trasy trafiają do wspólnego klucza danej metody HTTP.
- `storage.dbBytes` oznacza miejsce zajęte przez bieżącą bazę PostgreSQL w bajtach. Pomiar z [`pg_database_size`](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADMIN-DBSIZE) jest współdzielony i odświeżany najwyżej raz na minutę. Brak pomiaru daje `dbBytes: null` i `dbSizeStatus: "unavailable"`. `walBytes` pozostaje `null`.
- `storage.backups` i `storage.lastBackupAt` opisują lokalne pliki. Świeżość ostatniej zweryfikowanej kopii pochodzi z `/health/backup` (`200` świeża, `503` brak kopii lub przekroczenie `maxAgeHours`).
- `ai.inference`, `ai.predictions` i `ai.rewards` zachowują dotychczasową semantykę process-local i resetują się przy restarcie. Dodatkowe `ai.history` odtwarza z PostgreSQL zagregowaną historię z 30 dni: liczbę inferencji, histogram czasu `model.predict` oraz stałe kategorie wyników predykcji/feedbacku. Są to globalne agregaty operacyjne dla wszystkich wersji modelu, a nie metryki jakości konkretnego modelu; jakość per wersja pozostaje w historii runów/modeli. Kubełki czasu mają stałe granice do 5000 ms; P50/P95/P99 są górnymi granicami kubełków (przybliżenie), a `p*Overflow` sygnalizuje percentyl poza ostatnim kubełkiem. Zapis jest asynchroniczny, co najwyżej raz na minutę, bez operacji DB na ścieżce predykcji/feedbacku; nagła awaria może utracić nieutrwaloną część dnia. `history.status` ma wartość `ready` albo `unavailable`; brak historii przy `ready` oznacza zero zapisanych próbek, a `unavailable` nie jest zerem. `truncated` sygnalizuje ograniczenie odczytu do 10 000 kubełków, a sumy przyciętej historii są dolnymi granicami. Panel oznacza też zapis starszy niż pięć minut jako nieaktualny. Nie zapisujemy identyfikatorów użytkowników, studni, ofert ani payloadów.

### `GET /api/admin/system-info`

Diagnostyka systemowa (tylko admin). Zwraca `version`, `commitHash`, `branch`, `buildDate`, `environment`, `dbVersion`, `uptime`, `memory`.

```json
{
    "version": "1.68.7",
    "commitHash": "389dd6e",
    "branch": "main",
    "buildDate": "2026-08-09T00:00:00.000Z",
    "environment": "development",
    "dbVersion": "1.68.7",
    "uptime": 123.45,
    "memory": { ... }
}
```

### `POST /api/csp-report`

Publiczny endpoint raportów CSP (`Content-Type: application/csp-report`, odpowiedź `204` bez body, log warn przycięty do 2000 znaków).

## Wersja i specyfikacja

### `GET /api/version/commit`

Wymaga zalogowanej sesji. Zwraca skrócony, 12-znakowy hash commita, jeśli build
udostępnia prawidłowy hash SHA; w przeciwnym razie zwraca pusty obiekt `{}`.
Odpowiedź nie zawiera pozostałych danych diagnostycznych.

### `GET /api/docs.json`

Publiczny endpoint zwracający wygenerowaną specyfikację OpenAPI. Na bazowym
HEAD `afc4a83f` zawierała dziewięć operacji; jest to częściowa specyfikacja,
nie pełny katalog tras, walidatorów ani autoryzacji. Interfejs Swagger UI jest
dostępny pod `/api/docs`.

---

## Autoryzacja (`/api/auth`)

Wszystkie endpointy auth (oprócz login i logout) wymagają autoryzacji przez ciasteczko `authToken` (HttpOnly, jedyny mechanizm). Nagłówek `x-auth-token` jest wygaszony (sunset) — serwer go ignoruje; wywołania API muszą wysyłać cookie (`credentials: include`).

### `POST /api/auth/login`

Logowanie użytkownika. Zwraca wyłącznie dane użytkownika; sesja trafia do cookie `authToken` (HttpOnly, `SameSite=Lax`).

**Body:**

```json
{
    "username": "admin",
    "password": "********"
}
```

**Odpowiedź (200):**

```json
{
    "user": {
        "id": "usr_admin",
        "username": "admin",
        "role": "admin",
        "firstName": "System",
        "lastName": "Admin",
        "phone": null,
        "email": null,
        "symbol": null,
        "subUsers": []
    }
}
```

**Rate limit:** 60 prób na minutę na IP oraz 10 prób na minutę na IP i login; obowiązuje również ogólny limit API.

### `POST /api/auth/register`

Rejestracja nowego użytkownika (tylko administrator).

### `POST /api/auth/logout`

Wylogowanie — usunięcie sesji i wyczyszczenie ciasteczka. Bez `requireAuth`: anonimowe wywołanie zwraca 200 (idempotentne).

### `GET /api/auth/me`

Pobranie danych aktualnie zalogowanego użytkownika.

### `POST /api/auth/change-password`

Zmiana hasła przez zalogowanego użytkownika.

---

## Użytkownicy (`/api/users`)

| Metoda | Ścieżka                     | Auth  | Opis                                                                                                   |
| ------ | --------------------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| GET    | `/api/users`                | admin | Lista użytkowników                                                                                     |
| PUT    | `/api/users/:id`            | admin | Aktualizacja użytkownika (zmiana roli/hasła unieważnia jego sesje; zakres PZ `productionRangeFrom/To`) |
| DELETE | `/api/users/:id`            | admin | Usunięcie użytkownika (blokada 403 gdy ma dokumenty)                                                   |
| GET    | `/api/users/shareable`      | auth  | Użytkownicy do udostępniania (bez siebie)                                                              |
| GET    | `/api/users/for-assignment` | auth  | Użytkownicy do przypisania                                                                             |
| GET    | `/api/users/me/preferences` | auth  | Własne preferencje (`{preferences}`)                                                                   |
| PUT    | `/api/users/me/preferences` | auth  | Zapis własnej preferencji (`{key: "theme", value: "light"\|"dark"}` — Zod enum, inny klucz → 400)      |

### `GET /api/users-for-assignment`

Lista użytkowników do przypisania (wewnętrzny alias na `/api/users/for-assignment`).

---

## Udostępnianie dokumentów (`/api/shares`)

Wymaga autoryzacji. Typy dokumentów: `offer`, `offer_studnie`, `order_rury`, `order_studnie`.
Odbiorca widzi udostępniony dokument na listach (`/api/offers/search`,
`GET /studnie`, listy zamówień), w detalu, w eksporcie PDF/DOCX i może go
skopiować jako własną kopię (duplikat rur). Share oferty obejmuje też odczyt
jej zamówień (dziedziczenie read-only; zapis i PZ bez zmian) — niezależny
share samego zamówienia (`order_rury` / `order_studnie`) działa bez oferty.

| Metoda | Ścieżka              | Opis                                                                             |
| ------ | -------------------- | -------------------------------------------------------------------------------- |
| GET    | `/api/shares`        | Lista udostępnień dokumentu (`documentType` + `documentId` w query)              |
| POST   | `/api/shares`        | Udostępnij dokument (limit 50 odbiorców, `WRITE_LIMITER`)                        |
| POST   | `/api/shares/revoke` | Cofnij udostępnienia wsadowo (`documentType` + `documentId` + `userIds`, max 50) |
| DELETE | `/api/shares/:id`    | Cofnij pojedyncze udostępnienie (`WRITE_LIMITER`)                                |

---

## Blokady edycji (`/api/locks`)

Wymaga autoryzacji. Twarda blokada 1 dokument = 1 użytkownik (TTL 180 s, heartbeat 60 s).
Typy dokumentów: `offer`, `offer_studnie`, `order_rury`, `order_studnie`.
Świeża cudza blokada przy zapisie = `423 DOC_LOCKED` + `holder`; brak wiersza = brak blokady.

| Metoda | Ścieżka                      | Opis                                                            |
| ------ | ---------------------------- | --------------------------------------------------------------- |
| POST   | `/api/locks/acquire`         | Przejmij/odśwież blokadę (`docType` + `docId`, `WRITE_LIMITER`) |
| POST   | `/api/locks/heartbeat`       | Odśwież własną blokadę (`WRITE_LIMITER`)                        |
| POST   | `/api/locks/release`         | Zwolnij własną/wygasłą blokadę (`WRITE_LIMITER`)                |
| POST   | `/api/locks/force`           | Wymuś przejęcie (tylko admin, `WRITE_LIMITER`)                  |
| GET    | `/api/locks/:docType/:docId` | Status blokady (`locked` + `lock` albo `locked: false`)         |

---

## Cennik i wersjonowanie (architektura bez tabel LIVE)

Jedyne źródło prawdy o cenach w systemie to wersje (`PricelistVersion` + `PricelistItem*`).
Dawne tabele LIVE (`ProductsRury`, `ProductsStudnie`, `Preco*`) oraz tabele `*_Default` zostały trwale usunięte.

- `PUT /api/products`, `PUT /api/products-studnie`, `PUT /api/preco-pricing` —
  zapis zawsze do wersji (szkic DRAFT; `X-Pricelist-Version-Id` = jawna edycja wersji).
- Ścieżki `PATCH /:id` i `DELETE /:id` nie istnieją (404; cała edycja pozycji odbywa się przez wersje).
- `?source=active` (ekrany ofert) czyta **wyłącznie** wersję ACTIVE. Brak ACTIVE
  → `409 NO_ACTIVE_VERSION` (brak cen do oferty).
- Zapis nowej oferty bez ACTIVE → `409 NO_ACTIVE_VERSION`; błąd odczytu cennika
  → `503 PRICELIST_UNAVAILABLE`.
- W eksportach `?source=default` to cennik fabryczny z `data/seed_*.json`;
  `?source=live` nie istnieje (`422 INVALID_SOURCE`).
- Brak jakiejkolwiek wersji w bazie: widok edytora startuje z cennika fabrycznego
  (`data/seed_*.json`); pierwszy zapis tworzy szkic DRAFT.

Cennik nie ma już snapshotu `data/price_defaults.json` ani tabel `*_Default`.
Wersję bazową na świeżej instalacji tworzy bootstrap (`ensureBaselineVersionsAtStartup` / `scripts/backfill-pricelist-v1.ts`).
`npm run prices:verify` sprawdza spójność seeda i ACTIVE (brak ACTIVE = SKIP; `--strict` = błąd).
`npm run pricelist:health` sprawdza regułę „dokładnie 1 aktywna wersja na typ".

---

## Produkty — Rury (`/api/products`)

| Metoda | Ścieżka                       | Auth  | Opis                                             |
| ------ | ----------------------------- | ----- | ------------------------------------------------ |
| GET    | `/api/products`               | auth  | Cennik edytora (DRAFT → ACTIVE → seed)           |
| GET    | `/api/products?source=active` | auth  | Obowiązujący cennik ACTIVE dla kalkulatora ofert |
| PUT    | `/api/products`               | admin | Zapis cennika do szkicu lub wersji               |
| GET    | `/api/products/export.xlsx`   | auth  | Eksport XLSX (`?source=active\|draft\|default`)  |
| GET    | `/api/products/default`       | auth  | Domyślny cennik fabryczny rur                    |

Cennik fabryczny jest serwowany z pliku `data/seed_rury.json`.

---

## Produkty — Studnie (`/api/products-studnie`)

| Metoda | Ścieżka                               | Auth  | Opis                                                    |
| ------ | ------------------------------------- | ----- | ------------------------------------------------------- |
| GET    | `/api/products-studnie`               | auth  | Cennik edytora (DRAFT → ACTIVE → seed)                  |
| GET    | `/api/products-studnie?source=active` | auth  | Obowiązujący cennik ACTIVE dla kalkulatora ofert        |
| PUT    | `/api/products-studnie`               | admin | Zapis cennika do szkicu lub wersji                      |
| GET    | `/api/products-studnie/export.xlsx`   | auth  | Eksport XLSX + PRECO (`?source=active\|draft\|default`) |
| GET    | `/api/products-studnie/default`       | auth  | Domyślny cennik fabryczny studni                        |

Cennik fabryczny jest serwowany z pliku `data/seed_studnie.json`.

---

## Wyszukiwanie ofert (`/api/offers/search`)

Wymaga autoryzacji. Wyszukiwanie łączne (UNION rury + studnie) z kursorem (`nextCursor`/`nextCursorId`, limit max 100).

| Metoda | Ścieżka                                            | Opis                              |
| ------ | -------------------------------------------------- | --------------------------------- |
| GET    | `/api/offers/search?q=&dateFrom=&dateTo=&...`      | Wyszukiwanie ofert (rury+studnie) |
| GET    | `/api/offers/search/orders?id=&type=rury\|studnie` | Wyszukiwanie zamówień (max 50)    |

`dateFrom`/`dateTo` przyjmują datę `YYYY-MM-DD` albo datę z czasem w formacie
`YYYY-MM-DDTHH:mm:ss[.ffffff][Z]`. Wartość niepasująca do formatu jest pomijana;
wartość pasująca do formatu, ale niepoprawna kalendarzowo, daje puste wyniki.
Nie jest zwracany błąd walidacji HTTP.

---

## Oferty — Rury (`/api/offers-rury`)

Wymaga autoryzacji.

| Metoda | Ścieżka                            | Opis                         |
| ------ | ---------------------------------- | ---------------------------- |
| GET    | `/api/offers-rury`                 | Lista ofert rur              |
| GET    | `/api/offers-rury/:id`             | Szczegóły oferty             |
| POST   | `/api/offers-rury`                 | Utworzenie nowej oferty rur  |
| PUT    | `/api/offers-rury`                 | Aktualizacja oferty (całość) |
| DELETE | `/api/offers-rury/:id`             | Usunięcie oferty             |
| POST   | `/api/offers-rury/:id/duplicate`   | Duplikowanie oferty          |
| GET    | `/api/offers-rury/:id/export-pdf`  | Eksport oferty do PDF        |
| GET    | `/api/offers-rury/:id/export-docx` | Eksport oferty do DOCX       |

---

## Oferty — Studnie (`/api/offers-studnie`)

Wymaga autoryzacji. Te same handlery są obecnie dostępne pod prefiksem
`/api/offers-rury/studnie`; mount `/api/offers-studnie` przepisuje ścieżkę na
wewnętrzne `/studnie`. Kod potwierdza oba adresy, ale nie rozstrzyga, czy
ścieżka pod `/api/offers-rury` jest stabilnym kontraktem dla zewnętrznych
klientów.

| Metoda | Ścieżka                               | Opis                                               |
| ------ | ------------------------------------- | -------------------------------------------------- |
| GET    | `/api/offers-studnie`                 | Lista ofert studni                                 |
| GET    | `/api/offers-studnie/:id`             | Szczegóły oferty studni                            |
| POST   | `/api/offers-studnie`                 | Utworzenie nowej oferty studni                     |
| PUT    | `/api/offers-studnie`                 | Aktualizacja oferty studni (bez `:id` — id w body) |
| DELETE | `/api/offers-studnie/:id`             | Usunięcie oferty studni                            |
| GET    | `/api/offers-studnie/:id/export-pdf`  | Eksport do PDF                                     |
| GET    | `/api/offers-studnie/:id/export-docx` | Eksport do DOCX                                    |

**Limit payloadu:** body JSON do **128 MB** dla ofert (`JSON_BODY_LIMITS.offers`
w `src/mountRoutes.ts`; dotyczy `/api/offers-rury` i `/api/offers-studnie`).
Pozostałe trasy: 50 MB (zamówienia, cenniki), 320 KB (parser draftów),
1 MB (większość pozostałych). Serwis draftów dodatkowo ogranicza sam payload
do 256 KB. Przekroczenie limitu parsera → `413`:

```json
{
    "error": "Zbyt duży payload żądania (przekroczony limit rozmiaru)",
    "code": "PAYLOAD_TOO_LARGE",
    "bytes": 134250496,
    "limit": 134217728,
    "requestId": "…"
}
```

Limit obowiązuje **po inflacji** ciała — `Content-Encoding: gzip` nie podnosi sufitu,
zmniejsza tylko transfer.

Frontend mierzy payload przed wysłaniem (`measureOfferSavePayload` w
`public/js/studnie/offerSave.js`) i blokuje zapis na 90% limitu z jawnym komunikatem
(rozmiar + liczba studni) — zamiast suchego 413 po długim uploadzie.

---

## Zamówienia — Rury (`/api/orders-rury`)

Wymaga autoryzacji.

Listowanie zwraca `{ data: [...] }`; `GET /:id` zwraca `{ data: { ...zamówienie } }`.
Parametr `ids` listy filtruje po identyfikatorach ofert (`offerId`), nie po ID
zamówień; endpoint uwzględnia maksymalnie 200 wartości. Pełny model nagłówka,
pozycji `items[]`, tabel i kluczy mapowania opisuje
[`ORDER_DATA_MODEL.md`](ORDER_DATA_MODEL.md).

| Metoda | Ścieżka                                      | Opis                               |
| ------ | -------------------------------------------- | ---------------------------------- |
| GET    | `/api/orders-rury`                           | Lista zamówień rur                 |
| GET    | `/api/orders-rury/:id`                       | Szczegóły zamówienia               |
| PUT    | `/api/orders-rury`                           | Utworzenie/aktualizacja zamówienia |
| PATCH  | `/api/orders-rury/:id`                       | Częściowa aktualizacja             |
| DELETE | `/api/orders-rury/:id`                       | Anulowanie zamówienia              |
| POST   | `/api/orders-rury/claim-rury-number/:userId` | Przypisanie numeru zamówienia      |
| GET    | `/api/orders-rury/:id/export-pdf`            | Eksport zamówienia do PDF          |
| GET    | `/api/orders-rury/:id/export-docx`           | Eksport zamówienia do DOCX         |
| GET    | `/api/orders-rury/:id/export-karta-pdf`      | Eksport karty budowy do PDF        |
| GET    | `/api/orders-rury/:id/export-karta-docx`     | Eksport karty budowy do DOCX       |

## Zamówienia — Studnie (`/api/orders-studnie`)

Wymaga autoryzacji.

Listowanie zwraca `{ data: [...] }`; `GET /:id` zwraca `{ data: { ...zamówienie } }`.
Parametr `ids` listy filtruje po identyfikatorach ofert (`offerStudnieId`), nie po
ID zamówień; endpoint uwzględnia maksymalnie 200 wartości. Pełny model `wells[]`,
podpozycji `config[]`/`przejscia[]`, tabel i kluczy mapowania opisuje
[`ORDER_DATA_MODEL.md`](ORDER_DATA_MODEL.md).

| Metoda | Ścieżka                                     | Opis                               |
| ------ | ------------------------------------------- | ---------------------------------- |
| GET    | `/api/orders-studnie`                       | Lista zamówień studni              |
| GET    | `/api/orders-studnie/:id`                   | Szczegóły zamówienia               |
| PUT    | `/api/orders-studnie`                       | Utworzenie/aktualizacja zamówienia |
| PATCH  | `/api/orders-studnie/:id`                   | Częściowa aktualizacja             |
| DELETE | `/api/orders-studnie/:id`                   | Anulowanie zamówienia              |
| GET    | `/api/orders-studnie/:id/export-pdf`        | Eksport zamówienia do PDF          |
| GET    | `/api/orders-studnie/:id/export-docx`       | Eksport zamówienia do DOCX         |
| GET    | `/api/orders-studnie/:id/export-karta-pdf`  | Eksport karty budowy do PDF        |
| GET    | `/api/orders-studnie/:id/export-karta-docx` | Eksport karty budowy do DOCX       |

### Tożsamość pozycji zamówień — `ID_PZK`

Odpowiedzi API zawierają numeryczne `ID_PZK` w relacyjnie odwzorowanych
pozycjach `items[]` (rury) i `wells[]` (studnie). Numer pochodzi z tabeli
`order_positions`, a nie z JSON nagłówka. Historyczna pozycja bez pasującego
wiersza relacyjnego może być zwrócona bez `ID_PZK`. Backend ignoruje `ID_PZK`
przesłany przez klienta lub plik importu. Przy aktualizacji istniejącego nagłówka zachowuje numery pozycji
dopasowanych po `uid` albo `well.id`; nowym pozycjom nadaje nowe numery.
Niepewne lub niejednoznaczne dopasowanie przerywa zapis błędem. Nowy nagłówek,
w tym importowany jako nowy dokument, otrzymuje lokalne numery dla swoich
pozycji.

Identyfikator nagłówka `id` jest kluczem głównym osobnej tabeli dla każdego
modułu. System zewnętrzny powinien więc zapisywać typ dokumentu razem z `id`
(`rury` lub `studnie`). Szczegółowy model i ograniczenia danych opisuje
[`ORDER_DATA_MODEL.md`](ORDER_DATA_MODEL.md).

`ID_PZK` jest wspólne dla rur i studni, unikalne w całej tabeli pozycji i
ograniczone do `Number.MAX_SAFE_INTEGER` dla bezpiecznej serializacji JSON. Jest
to indywidualny identyfikator głównej pozycji (`items[]` lub `wells[]`), a nie
identyfikator zamówienia ani podpozycji `config[]`/`przejscia[]`.
Nowe numery są przydzielane batchowo z osobnej lokalnej bazy PostgreSQL.
Niedostępność alokatora blokuje zapis nowych pozycji i może zwrócić `503`.

## Zlecenia produkcyjne (`/api/orders-studnie/production`)

Wymaga autoryzacji.

| Metoda | Ścieżka                                            | Opis                                     |
| ------ | -------------------------------------------------- | ---------------------------------------- |
| GET    | `/api/orders-studnie/production`                   | Lista zleceń produkcyjnych (PZ)          |
| POST   | `/api/orders-studnie/production`                   | Utworzenie zlecenia produkcyjnego        |
| PUT    | `/api/orders-studnie/production`                   | Aktualizacja zlecenia produkcyjnego      |
| GET    | `/api/orders-studnie/production/index`             | Indeks zleceń                            |
| GET    | `/api/orders-studnie/production/:id`               | Szczegóły zlecenia                       |
| DELETE | `/api/orders-studnie/production/:id`               | Usunięcie zlecenia                       |
| POST   | `/api/orders-studnie/production/batch-delete`      | Masowe usunięcie (chunkowane po 200 ids) |
| POST   | `/api/orders-studnie/production/recycle-numbers`   | Zwrot numerów do puli                    |
| POST   | `/api/orders-studnie/production/print-count-batch` | Hurtowe liczniki wydruków                |
| POST   | `/api/orders-studnie/production/:id/print-count`   | Inkrementacja licznika wydruków          |

Zlecenie produkcyjne ma własne `id` i własny numer `productionNumber`.
Opcjonalne `ID_PZK` w odpowiedzi jest referencją do pozycji studni zamówienia,
z którego utworzono PZ; nie jest nowym numerem zlecenia. Przy zapisie serwer
ustala tę referencję na podstawie powiązania zamówienia i studni i ignoruje
wartość `ID_PZK` z payloadu.

> **Uwaga (P2 audytu 2026-10-19):** `GET /api/orders-studnie/production` ciągnie pełną kolumnę
> `data` (blob na wiersz) — przy dużych tabelach to MB zamiast KB. Do list/scrolla używaj
> `GET .../production/index` albo `GET .../production/search`, które zwracają lekką projekcję.
> Zewnętrzni konsumenci listy: brak zidentyfikowanych w repo; kontrakt bez zmian.

## Wyszukiwanie produkcji (`/api/orders-studnie/production/search`)

Wymaga autoryzacji. Wyszukiwanie z kursorem (infinite scroll), paginacja po znormalizowanym `createdAt`.

| Metoda | Ścieżka                                 | Opis                   |
| ------ | --------------------------------------- | ---------------------- |
| GET    | `/api/orders-studnie/production/search` | Wyszukiwanie zleceń PZ |

## Numeracja (`/api/orders-studnie`)

Wymaga autoryzacji. Montowana przed trasami `/:id` (barrel `orders/index.ts`).

| Metoda | Ścieżka                                                | Opis                                                                                  |
| ------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| GET    | `/api/orders-studnie/next-number/:userId`              | Podgląd następnego numeru zamówienia `ZS/00001/RRRR` (bez rezerwacji, pula globalna)  |
| POST   | `/api/orders-studnie/claim-number/:userId`             | Rezerwacja numeru zamówienia `ZS/00001/RRRR` (pula globalna per rok)                  |
| POST   | `/api/orders-studnie/claim-production-number/:userId`  | Rezerwacja numeru PZ z zakresu opiekuna (`SYM/LIT/NNNNN/RR`)                          |
| POST   | `/api/orders-studnie/claim-production-numbers/:userId` | Hurtowa rezerwacja numerów PZ (`{count: 1..200}`, max 200, format `SYM/LIT/NNNNN/RR`) |
| GET    | `/api/orders-studnie/recycled`                         | Recykling numerów                                                                     |

Numery zleceń produkcyjnych (PZ) pochodzą z **stałego zakresu `productionRangeFrom`–`productionRangeTo`
przypisanego do opiekuna** zamówienia/oferty (`users`); zmienia się tylko litera roku. Claim bierze
najniższe wolne numery z zakresu w danym roku, a zwrócone numery wracają do obiegu automatycznie.
Zakresy różnych użytkowników nie mogą się nakładać (`PUT /api/users/:id` → 400 `RANGE_OVERLAP`).

| Kod                                                    | Status | Znaczenie                                                          |
| ------------------------------------------------------ | ------ | ------------------------------------------------------------------ |
| `PRODUCTION_RANGE_MISSING`                             | 409    | Opiekun nie ma ustawionego zakresu — claim zablokowany             |
| `PRODUCTION_RANGE_EXHAUSTED`                           | 409    | Wszystkie numery z zakresu wykorzystane w danym roku               |
| `RANGE_INCOMPLETE` / `RANGE_INVALID` / `RANGE_OVERLAP` | 400    | Niepełny, odwrócony lub kolidujący zakres przy zapisie użytkownika |

## Klienci (`/api/clients`)

Wymaga autoryzacji.

| Metoda | Ścieżka        | Opis                                                                                                         |
| ------ | -------------- | ------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/clients` | Lista klientów (wspólna baza, wszyscy widzą wszystkich)                                                      |
| PUT    | `/api/clients` | Synchronizacja klientów (`{data: [...]}`, upsert; pusta tablica = czyszczenie tylko dla admina, inaczej 403) |

---

## Audyt (`/api/audit`)

Wymaga autoryzacji (bez wymogu administratora).

| Metoda | Ścieżka                                           | Opis                                                            |
| ------ | ------------------------------------------------- | --------------------------------------------------------------- |
| GET    | `/api/audit/:entityType/:entityId`                | Logi dla konkretnego zasobu                                     |
| GET    | `/api/audit/rebuild/:entityType/:entityId/:logId` | Rekonstrukcja stanu zasobu na moment wpisu (404 gdy brak wpisu) |

---

## Ustawienia (`/api/settings`)

| Metoda | Ścieżka                       | Auth  | Opis                                                     |
| ------ | ----------------------------- | ----- | -------------------------------------------------------- |
| GET    | `/api/settings/year-letter`   | auth  | Litera roku (`{letter, year}`, klucz `year_letter_YYYY`) |
| PUT    | `/api/settings/year-letter`   | admin | Ustawienie litery roku (uppercase, `{ok, letter, year}`) |
| GET    | `/api/settings/magazyn-codes` | auth  | Kody magazynów                                           |
| PUT    | `/api/settings/magazyn-codes` | admin | Ustawienie kodów magazynów                               |
| GET    | `/api/settings/:key`          | auth  | Pobranie konkretnego ustawienia (allowlista kluczy)      |

---

## Preco Pricing (`/api/preco-pricing`)

| Metoda | Ścieżka                            | Auth  | Opis                                             |
| ------ | ---------------------------------- | ----- | ------------------------------------------------ |
| GET    | `/api/preco-pricing`               | auth  | Cennik edytora Preco (DRAFT → ACTIVE → seed)     |
| GET    | `/api/preco-pricing?source=active` | auth  | Obowiązujący cennik ACTIVE dla kalkulatora ofert |
| PUT    | `/api/preco-pricing`               | admin | Zapis struktury PRECO do szkicu lub wersji       |
| GET    | `/api/preco-pricing/default`       | auth  | Domyślny cennik fabryczny Preco                  |
| GET    | `/api/preco-pricing/export.xlsx`   | auth  | Eksport XLSX (`?source=active\|draft\|default`)  |

Walidacja zakresów PRECO (`spadekKineta`, `spadekMufa`, `uniesienie`, `redukcja`): `max`
musi być `> 0` i `>= min`. Zakres `max < min` nigdy się nie dopasowuje w kalkulacji
i dawał cenę `0 zł` bez sygnału — dlatego zapis kończy się `400` (`preco-pricing`,
`InvalidPriceError`) i `422` przy zapisie wersji (zod `precoZakresyRowSchema`).

## Wersje cenników (`/api/pricelist-versions`)

Wymaga autoryzacji (administrator, oprócz etykiet).

| Metoda | Ścieżka                                       | Auth  | Opis                                                                                                                                                    |
| ------ | --------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/pricelist-versions`                     | admin | Lista wersji                                                                                                                                            |
| GET    | `/api/pricelist-versions/labels`              | auth  | Etykiety wersji                                                                                                                                         |
| GET    | `/api/pricelist-versions/summary`             | admin | Stan osi per typ (`rury`, `studnie`, `preco`): `active`, `nextScheduled`, `draft`, `draftCount`, `approvedCount`, `archivedCount`, `collisionCount`     |
| GET    | `/api/pricelist-versions/:id/preview`         | admin | Podgląd zawartości wersji (`max 5000` wierszy/arkusz, `truncated`; `413 VERSION_TOO_LARGE` >20 000)                                                     |
| GET    | `/api/pricelist-versions/:id/rows`            | auth  | Wiersze wersji w kształcie LIVE do odtworzenia cennika oferty (tylko `APPROVED` i `effectiveFrom <= now`, inaczej `409 VERSION_NOT_EFFECTIVE`)          |
| POST   | `/api/pricelist-versions/:type/drafts`        | admin | Nowy szkic wersji (`201` przy utworzeniu)                                                                                                               |
| PUT    | `/api/pricelist-versions/:id`                 | admin | Edycja wersji                                                                                                                                           |
| PATCH  | `/api/pricelist-versions/:id/label`           | admin | Ręczna korekta etykiety (`label`: tekst ≤64 znaki albo `null` = etykieta pochodna)                                                                      |
| DELETE | `/api/pricelist-versions/:id`                 | admin | Usunięcie wersji (PRECO: `409 USED_BY_STUDNIE`, gdy wskazuje ją wersja studni; obowiązująca/historyczna → `409 NOT_DELETABLE`, używana → `409 USED_BY`) |
| POST   | `/api/pricelist-versions/:id/approve`         | admin | **Kanoniczna publikacja**: DRAFT → APPROVED (stan wyliczany z `effectiveFrom`)                                                                          |
| POST   | `/api/pricelist-versions/:id/cancel-schedule` | admin | Anulowanie przyszłego wdrożenia zatwierdzonej wersji; powrót `APPROVED` → `DRAFT`                                                                       |
| POST   | `/api/pricelist-versions/:id/active`          | admin | Ustawienie wersji jako obowiązującej dla nowych ofert                                                                                                   |
| POST   | `/api/pricelist-versions/active/reset`        | admin | Usunięcie ręcznego override wyboru aktywnej wersji (`body.type`: `rury`, `studnie` lub `preco`; `422 INVALID_TYPE` dla błędnej wartości)                |
| POST   | `/api/pricelist-versions/:id/publish`         | admin | ⚠️ Deprecated alias `approve` (`Deprecation: true`, `Sunset: Wed, 31 Mar 2027 23:59:59 GMT`)                                                            |
| POST   | `/api/pricelist-versions/:id/activate`        | admin | ⚠️ Deprecated alias `approve` (te same nagłówki)                                                                                                        |
| POST   | `/api/pricelist-versions/:id/backdate`        | admin | ⚠️ Deprecated alias `approve` z wymaganą notą (te same nagłówki)                                                                                        |
| POST   | `/api/pricelist-versions/:id/clone-draft`     | admin | Klonowanie szkicu                                                                                                                                       |
| POST   | `/api/pricelist-versions/activate-due`        | admin | `410 Gone` (`code: GONE`) — automatyczna aktywacja usunięta                                                                                             |
| GET    | `/api/pricelist-versions/:id/checks`          | admin | Kontrola przed publikacją (read-only, doradcza)                                                                                                         |
| GET    | `/api/pricelist-versions/:id/diff`            | admin | Różnice wersji                                                                                                                                          |
| GET    | `/api/pricelist-versions/:id/export`          | admin | Eksport zamrożonej wersji                                                                                                                               |

DELETE wersji PRECO (poza wersjami obowiązującą/historyczną, które blokuje wcześniej
`409 NOT_DELETABLE`) jest blokowane, gdy dowolna wersja studni (dowolny status)
wybiera tę PRECO resolverem eksportu: `409 USED_BY_STUDNIE` z liczbą i max 3
labelkami. Referencje są re-checkowane w transakcji pod lockami `preco → studnie`
(stała kolejność, bez cyklu z tworzeniem szkicu studni). Ograniczenie: operacja
zmieniająca referencję bez locka `studnie` nie jest objęta gwarancją.

### Ręczna korekta etykiety — `PATCH /api/pricelist-versions/:id/label`

Etykieta wersji jest pochodna: `{R|S|P}v{seq}-{RRRRMMDD}` z `effectiveFrom` (UTC),
unikalna w obrębie typu. Endpoint pozwala adminowi poprawić **sam napis** etykiety
(np. myląca data po imporcie) bez ruszania osi czasu.

- `label: "..."` — zapis ręcznej etykiety (override); dozwolone litery (także PL),
  cyfry, spacja oraz `. _ - /`, max 64 znaki (`422 INVALID_LABEL` / `422 LABEL_TOO_LONG`).
- `label: null` albo pusty string — powrót do etykiety pochodnej.
- Wartość równa etykiecie pochodnej nie jest zapisywana jako override.
- Kolizja z etykietą innej wersji tego samego typu → `409 LABEL_COLLISION`.
- `version` (etykieta pochodna), `seq`, `effectiveFrom`, ceny i pieczątki ofert
  (`pricelistVersionId`) pozostają nietknięte; zmiana trafia do audytu (`UPDATE`, old/new).
- `GET /` i `GET /labels` zwracają dodatkowo `label` = etykieta efektywna
  (override albo pochodna).

### Publikacja wersji — `POST /api/pricelist-versions/:id/approve`

Kanoniczny endpoint publikacji. Zapisane statusy to tylko `DRAFT` i `APPROVED`; stany
`SCHEDULED` / `ACTIVE` / `ARCHIVED` są **wyliczane** z `effectiveFrom` (UTC) i nigdy nie są zapisywane.

| Pole body         | Typ   | Opis                                                                                           |
| ----------------- | ----- | ---------------------------------------------------------------------------------------------- |
| `effectiveFrom`   | ISO   | Data wejścia w życie (domyślnie data z wersji)                                                 |
| `note`            | tekst | Notatka; **min. 10 znaków wymagane przy `effectiveFrom` z przeszłości** (`400 NOTE_TOO_SHORT`) |
| `checksCheckedAt` | ISO   | Znacznik czasu kontroli z `GET /:id/checks` → odpowiedź może mieć `checksStale: true`          |

Odpowiedź: `{ version, checksStale }`. `checksStale: true` to **ostrzeżenie** (HTTP 200, nie błąd) —
kontrola była wykonana przed ostatnią edycją wersji; publikacja i tak waliduje warunki krytyczne
w transakcji.

Błędy: `409 APPROVE_NOT_DRAFT` (zatwierdzać można tylko szkic), `409 EFFECTIVE_COLLISION`
(dwie zatwierdzone wersje tej samej osi o tej samej dacie), `400 NOTE_TOO_SHORT`,
`422 INVALID_DATE` / `INVALID_BODY`, `503 LOCK_BUSY`.

Aliasy `publish`, `activate` i `backdate` są **deprecated**: zwracają nagłówki
`Deprecation: true` i `Sunset: Wed, 31 Mar 2027 23:59:59 GMT` i wygasają z dniem wskazanym
w nagłówku. `POST /api/pricelist-versions/activate-due` (ręczny trigger crona) zwraca stale
`410 Gone` (`code: GONE`) — automatycznej aktywacji nie ma, bo stan wynika z daty.

`GET /api/pricelist-versions/:id/checks` jest **read-only i doradcze** (admin): zwraca
`usage`, `collision`, `comparisonToCurrentApproved` oraz `baseVersion.status`
(zawsze `UNVERIFIABLE` — w schemacie nie ma zapisanego id wersji bazowej).
Etap 2 usunął `liveDiff` — nie ma tabeli LIVE, do której można porównywać.

## Domyślne cenniki (usunięte w etapie 2)

Endpointy `/api/price-overrides` zostały usunięte razem z tabelami `*_Default`
i snapshotem JSON. „Przywróć domyślne" w panelu cennika czyta
`GET /api/products/default`, `/api/products-studnie/default`,
`/api/preco-pricing/default` — serwowane z `data/seed_*.json`.

## Eksport XLSX cenników

Wymaga autoryzacji. Jeden kształt pliku dla warstw ACTIVE / DRAFT / DEFAULT
(arkusze i kolumny 1:1; plik studni może zawierać też arkusze PRECO zgodnie
z wersją kwalifikującą się do danego eksportu).

| Metoda | Ścieżka                                                           | Opis                                                                   |
| ------ | ----------------------------------------------------------------- | ---------------------------------------------------------------------- |
| GET    | `/api/products/export.xlsx?source=default\|active\|draft`         | Cennik rur (`Cennik_Rury_Export.xlsx`)                                 |
| GET    | `/api/products-studnie/export.xlsx?source=default\|active\|draft` | Cennik studni + PRECO (`Cennik_Studni_Export.xlsx`)                    |
| GET    | `/api/preco-pricing/export.xlsx?source=default\|active\|draft`    | Samo PRECO (`Cennik_Preco_Export.xlsx`)                                |
| GET    | `/api/pricelist-versions/:id/export` (administrator)              | Zamrożona wersja (`Cennik_{Rury,Studnie,Preco}_{version}_Export.xlsx`) |

`source=default` zwraca cennik fabryczny (bazowy pod Reset), `source=active`
zamrożoną wersję ACTIVE (nazwa pliku z etykietą wersji; `409 NO_ACTIVE_VERSION`
gdy brak), a `source=draft` — bieżący szkic (`409 NO_DRAFT_VERSION` gdy brak).
`source=live` jest nieobsługiwany i zwraca `422 INVALID_SOURCE`; dawnych tabel LIVE
nie ma. Sprawdzają to `tests/pricelistExportLive.test.ts` i
`tests/pricelistWriteTargetRoutes.test.ts`. Diff wersji (`GET /:id/diff`) zwraca też
`changes` (top zmian cen: sekcja, pozycja, przed/po, Δ%) i flagę `truncated`.

Dla studni eksport wersji (`GET /:id/export`) i `source=active` dokleja PRECO
obowiązującą w dacie wersji studni: tylko zatwierdzone (`APPROVED`) z
`effectiveFrom <=` (fallback `seq <=` wyłącznie dla wersji studni bez
`effectiveFrom`, legacy). Brak kwalifikującej się PRECO nie jest błędem: plik
zawiera same studnie, a `GET /:id/export` ustawia wtedy nagłówek
`X-Preco-Included: 0`.

## Łączny eksport (`/api/export-combined`)

Wymaga autoryzacji. Łączy oferty rur i studni w jeden dokument.

| Metoda | Ścieżka                     | Opis                             |
| ------ | --------------------------- | -------------------------------- |
| POST   | `/api/export-combined/pdf`  | Eksport do PDF (EXPORT_LIMITER)  |
| POST   | `/api/export-combined/docx` | Eksport do DOCX (EXPORT_LIMITER) |

---

## Telemetria (`/api/telemetry`)

Wymaga autoryzacji.

| Metoda | Ścieżka                        | Auth  | Opis                                                                                              |
| ------ | ------------------------------ | ----- | ------------------------------------------------------------------------------------------------- |
| POST   | `/api/telemetry/override`      | auth  | Nadpisanie ręczne telemetrii                                                                      |
| POST   | `/api/telemetry/draft-failure` | auth  | Zapis kodu przyczyny nieudanego zapisu draftu, bez treści dokumentu (`reason` z zamkniętej listy) |
| GET    | `/api/telemetry/logs`          | admin | Ostatnie logi telemetrii                                                                          |

## Telemetria AI (`/api/telemetry/ai`)

Wymaga autoryzacji. Telemetria jest **pasywna** — solver JS pozostaje źródłem prawdy **reguł** doboru komponentów studni. AI (dual-ranking) może wybrać innego kandydata spośród kandydatów solvera — wtedy `solverSource: 'AI_SUGGEST'`.

| Metoda | Ścieżka                             | Opis                                                                                           |
| ------ | ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| POST   | `/api/telemetry/ai/config`          | Zapis pełnej konfiguracji studni z kontekstem                                                  |
| POST   | `/api/telemetry/ai/event`           | Pojedyncze zdarzenie (user_change, accept, itp.)                                               |
| POST   | `/api/telemetry/ai/version`         | Rejestracja nowej wersji solvera/reguł/AI                                                      |
| POST   | `/api/telemetry/ai/acceptance-full` | Rozszerzony acceptance (oferta + akceptacja + snapshot; idempotentny — powtórka nie duplikuje) |
| GET    | `/api/telemetry/ai/offer-status`    | Status przygotowania danych AI dla wskazanej oferty i jej studni                               |

`GET /api/telemetry/ai/offer-status` wymaga zalogowanej sesji, uprawnienia do
odczytu oferty i dostępu do zbioru treningowego. Parametry `offerId` oraz
`wellId` są wymagane; `wellId` może wystąpić wielokrotnie, maksymalnie 100
razy. Błędne parametry zwracają `400`, brak oferty `404`, brak uprawnień `403`,
a historia przekraczająca limit bezpiecznego podsumowania `503`. `READY`
oznacza próbkę dopuszczoną do zbioru, nie dowód użycia przez model.

Odpowiedź `200` zawiera status każdej przekazanej studni i liczniki:

```json
{
    "wells": [{ "wellId": "well-1", "status": "READY" }],
    "counts": {
        "ready": 1,
        "waiting": 0,
        "collecting": 0,
        "excluded": 0,
        "noData": 0
    }
}
```

Możliwe statusy: `READY`, `WAITING_FEEDBACK`, `COLLECTING`, `EXCLUDED`,
`NO_DATA`.

### `POST /api/telemetry/ai/config` — deduplikacja AUTO_JS

Konfiguracje pochodzące ze źródła `AUTO_JS` są **deduplikowane**: jeżeli dla tej samej studni najnowszy rekord AUTO_JS ma identyczny kanoniczny `featureSnapshot` oraz ten sam zbiór `allComponentIds`, **nie powstaje nowy rekord** — aktualizowany jest istniejący (zwiększenie `usageCount`, odświeżenie `lastUsedAt`, opcjonalnie aktualizacja `offerId`/`clientId`/`projectId`/`warehouse`). Porównanie jest deterministyczne (stabilna kolejność kluczy JSON, posortowana lista komponentów). Źródła `MANUAL`/`AI_SUGGEST` zawsze tworzą nowe rekordy (sygnały decyzji użytkownika).

Odpowiedź (200):

```json
{
    "success": true,
    "telemetryId": "uuid-rekordu",
    "configHistoryId": "uuid-historii (gdy wellId znany)",
    "transitionsCreated": 3
}
```

W przypadku duplikatu AUTO_JS: `telemetryId` = id istniejącego rekordu, `configHistoryId` = `undefined`, `transitionsCreated` = `0`.

## Dashboard AI — Learning Engine / Knowledge Base (`/api/telemetry/ai`)

Wymaga autoryzacji (administrator).

| Metoda | Ścieżka                                | Opis                                                   |
| ------ | -------------------------------------- | ------------------------------------------------------ |
| POST   | `/api/telemetry/ai/learning/run`       | Wymuszenie pełnego cyklu uczenia (analiza historyczna) |
| GET    | `/api/telemetry/ai/knowledge/patterns` | Lista wzorców w bazie wiedzy per DN                    |
| GET    | `/api/telemetry/ai/knowledge/stats`    | Statystyki bazy wiedzy                                 |

### `GET /api/telemetry/ai/knowledge/patterns`

Parametry: `?dn=all_dn` (domyślnie) oraz `?minConfidence=0.3` (domyślnie).

Pola odpowiedzi (oprócz listy `items`):

| Pole              | Opis                                                      |
| ----------------- | --------------------------------------------------------- |
| `telemetryCount`  | Całkowita liczba rekordów telemetry (`ai_telemetry_logs`) |
| `patternsTotal`   | Całkowita liczba wzorców w bazie wiedzy (wszystkie DN)    |
| `patternsOtherDn` | Wzorce dla innych średnic (różnica względem `all_dn`)     |
| `lastRunAt`       | Czas ostatniego cyklu Learning Engine (ISO) lub `null`    |

## ML Pipeline (`/api/telemetry/ai`)

Wymaga autoryzacji.

| Metoda | Ścieżka                                              | Auth  | Opis                                                           |
| ------ | ---------------------------------------------------- | ----- | -------------------------------------------------------------- |
| POST   | `/api/telemetry/ai/predict/batch`                    | auth  | Predykcja batch dla kandydujących konfiguracji                 |
| POST   | `/api/telemetry/ai/reward`                           | auth  | Zapis nagrody (reward) za akcję                                |
| POST   | `/api/telemetry/ai/reward-batch`                     | auth  | Hurtowy zapis nagród                                           |
| GET    | `/api/telemetry/ai/settings`                         | auth  | Poziom wpływu AI (`wells_ai_influence`)                        |
| POST   | `/api/telemetry/ai/settings`                         | admin | Ustawienie wpływu AI 0–100                                     |
| GET    | `/api/telemetry/ai/ml-summary`                       | auth  | Stan wykonywania ML, model i skonfigurowany wpływ AI           |
| GET    | `/api/telemetry/ai/ml-status`                        | admin | Diagnostyka modelu, treningu, cache i retencji                 |
| GET    | `/api/telemetry/ai/health`                           | admin | Health ML + metryki jakości danych                             |
| GET    | `/api/telemetry/ai/well-selections`                  | admin | Wybory studni AI                                               |
| GET    | `/api/telemetry/ai/models`                           | admin | Lista modeli                                                   |
| GET    | `/api/telemetry/ai/models/:id`                       | admin | Szczegóły modelu                                               |
| DELETE | `/api/telemetry/ai/models/:id`                       | admin | Usunięcie modelu                                               |
| POST   | `/api/telemetry/ai/models/:id/activate`              | admin | Aktywacja modelu                                               |
| POST   | `/api/telemetry/ai/models/:id/promote`               | admin | Promocja modelu                                                |
| POST   | `/api/telemetry/ai/models/:id/approve`               | admin | Zatwierdzenie modelu                                           |
| POST   | `/api/telemetry/ai/train`                            | admin | Wymuszenie trenowania modelu                                   |
| GET    | `/api/telemetry/ai/feature-schema`                   | auth  | Wersja i nazwy cech ML                                         |
| GET    | `/api/telemetry/ai/feature-importance`               | admin | Ważność cech                                                   |
| GET    | `/api/telemetry/ai/drift`                            | admin | Detekcja dryfu                                                 |
| GET    | `/api/telemetry/ai/training-users`                   | admin | Użytkownicy treningowi                                         |
| PUT    | `/api/telemetry/ai/training-users`                   | admin | Ustawienie użytkowników treningowych                           |
| GET    | `/api/telemetry/ai/training/runs`                    | admin | Historia uruchomień treningu                                   |
| GET    | `/api/telemetry/ai/training/runs/:id`                | admin | Szczegóły uruchomienia treningu                                |
| GET    | `/api/telemetry/ai/predictions/stats`                | admin | Statystyki predykcji                                           |
| GET    | `/api/telemetry/ai/technology-groups/training-stats` | admin | Telemetria i diagnostyka treningu według grup technologicznych |
| POST   | `/api/telemetry/ai/rollback`                         | admin | Rollback do poprzedniego modelu                                |

`GET /api/telemetry/ai/health` zawiera `dataFreshness.lastTelemetryAt` i
`dataFreshness.lastFeatureAt` (czas ostatniego rekordu z PostgreSQL lub `null`)
oraz `fallbacks24h` z liczbą zgłoszonych przez klienta fallbacków i kategoriami
`timeout`, `http_error`, `empty_response`, `partial_response`, `network_error`
i `unspecified`. Outcome fallback jest zapisywany bez identyfikatora użytkownika,
studni ani rekordu telemetry; starsze eventy bez kategorii trafiają do
`unspecified`. Kategorie są wskaźnikiem operacyjnym, nie serwerowym dowodem błędu.
`compatibility24h` agreguje wyniki `TRANSFER_DRY_RUN` z audytu, zwracając wyłącznie
statusy kompatybilności; `truncated: true` oznacza limit 500 najnowszych wpisów.
P95/P99 całego HTTP API predykcji i błędy HTTP 5xx endpointów reward pochodzą
z `/metrics` (próbki procesu, do 512 na endpoint, reset po restarcie). Oddzielne
`/metrics.ai.inference` mierzy czyste `model.predict`, a outcome predictions/rewards
mają stałe kategorie; te liczniki są procesowe i nie są trwałą historią.

`mlOnline` oznacza obecność aktywnego modelu. `modelTrained` informuje, czy zapisano dla niego dodatnią liczbę próbek treningowych. `aiMlEnabled` określa stan przełącznika wykonywania AI. W `/ml-status` `baselineAccuracy`, `lastTrainingRun` i `lastDatasetFingerprint` dotyczą udanego lokalnego treningu aktywnego modelu. Mogą być `null`, np. dla modelu startowego lub importowanego.

Karty jakości w dashboardzie podają pochodzenie metryk: ROC-AUC, PR-AUC, F1, LogLoss i ECE są liczone na zbiorze walidacyjnym, `testRocAuc` na niezależnym zbiorze testowym, a baseline accuracy na zbiorze treningowym. Liczebności i wersja są prezentowane tylko dla snapshotu przypisanego do aktywnego modelu. Feature importance zwraca `503 {error: "model_untrained"}` dla modelu startowego, aby zerowe wagi nie wyglądały jak wynik wytrenowanego modelu.

`lastTrainingSnapshot.groupOverlapDiagnostics` jest opcjonalną, zagregowaną diagnostyką powtórzenia tych samych `wellId` i `offerId` między zbiorami train/validation/test. Nie zmienia chronologicznego podziału, metryk ani decyzji o wdrożeniu. `groupsAcrossSplits` z wartością `0` oznacza brak wykrytych przecięć; status `partial` oznacza brak części powiązań, a `unavailable` — brak telemetrii lub nieudany odczyt. Pole zawiera wyłącznie liczniki, nigdy identyfikatory. Jest zachowywane w opcjonalnej części lineage pakietu `.sokml`; starsze pakiety bez tego pola pozostają poprawne.

Raport `/ai/drift` porównuje bieżące cechy i etykiety wyłącznie dla aktywnego modelu, zgodnego fingerprintu listy treningowej i rekordów utworzonych po zakończeniu tego treningu. Shadow AUC porównuje produkcję i kandydata na wspólnym zakresie użytkowników oraz próbkach zapisanych po zakończeniu obu treningów; bez potwierdzonego lineage nie zwraca AUC. Prediction drift oraz próbki score w `/ai/predictions/stats` obejmują wyłącznie feedback z jednorazowym dowodem wydanym i zweryfikowanym przez serwer. Dowód jest rezerwowany na czas transakcji zapisu: po sukcesie zostaje zużyty, a przy błędzie zapisu rezerwacja jest zwalniana, by poprawny retry zachował pochodzenie. Dowód, score i wersja modelu są zapisywane jako zarezerwowane metadane serwerowe w `aiRewardLog.configSnapshot`, związane z serwerowo wygenerowanym ID wpisu; dane klienta nie mogą ustawić wiarygodnego dowodu ani przenieść go między wpisami. PSI liczy się tylko dla jednej wersji aktywnego modelu. Starsze rekordy bez metadanych, błędne proofy, brak aktywnego modelu lub mniej niż 20 zweryfikowanych próbek zwracają `prediction.psi: null` i `reliability: "UNAVAILABLE"` z przyczyną. `/ai/predictions/stats` zwraca `scoreModelVersion` i próbki jednej najnowszej wersji; brak próbek jest pustą listą, nie zerowym score.

Ręczny `POST /api/telemetry/ai/learning/run` wymaga administratora i włączonego AI. Limit to jedno żądanie na minutę na proces. Odpowiedź `429` zawiera `Retry-After`.

### Statystyki grup technologicznych — `GET /api/telemetry/ai/technology-groups/training-stats`

Endpoint wymaga sesji administratora. Przyjmuje opcjonalne parametry:

| Parametr       | Walidacja i zakres                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `from`, `to`   | Daty ISO z offsetem; `from` nie może być późniejsze od `to`. Telemetria domyślnie obejmuje ostatnie 90 dni, a maksymalny okres to 366 dni.        |
| `modelVersion` | Tekst 1–100 znaków po trimowaniu; filtruje przebiegi treningu według wersji kandydata. Nie filtruje telemetrii, która nie zapisuje wersji modelu. |

Odpowiedź ma postać `{ truncated, telemetryStats, runs }`. `runs` zawiera do 100
najnowszych przebiegów (`truncated: true`, jeśli istnieje ich więcej), z liczebnością
train/validation/test oraz `groups` z diagnostyki zapisanej w lineage danego przebiegu.
Starsze runy bez tej diagnostyki zwracają `groups: null`.

`telemetryStats` agreguje zapisane logi `ai_telemetry_logs` i powiązane zdarzenia
`ai_telemetry_events` w okresie. Zawiera liczbę logów, unikalnych studni/ofert,
snapshotów konfiguracji, logów `AI_SUGGEST`, zapisanych flag accept/reject/modify,
strukturalnie kwalifikowalnych logów, brakujących pól oraz powiązanych zdarzeń.
Zdarzenia bez powiązanego logu są raportowane osobno. To nie jest liczba wszystkich
wywołań solvera ani liczba próbek dopuszczonych do treningu. Unikalne oferty mogą
występować w więcej niż jednej grupie i nie należy ich sumować jako liczby globalnej.

Grupy są wyznaczane z zapisanej średnicy nominalnej i typu studni: średnice DN są
dynamiczne, studnie styczne i „psia buda” są odrębne, a brakujące lub niepoprawne
dane trafiają do jawnych grup danych. Diagnostyka runu raportuje rozkład próbek,
klas, wag oraz unikalnych studni/ofert dla splitów. Metryki jakości liczone są na
niezależnym zbiorze testowym; gdy brakuje próbek, jednej z klas lub kompletnych
score, wartości metryk i macierzy pomyłek są `null`, a status to
`insufficient_data`.

Są to obserwacyjne statystyki wspólnego modelu. Nie tworzą modeli per DN, nie
zmieniają predykcji ani promocji modelu i nie stanowią baseline’u driftu dla grup.
Pełny opis pól i ograniczeń: [Statystyki AI/ML według grup](AI_ML_TECHNOLOGY_GROUPS.md).

## Transfer Center P7 (`/api/telemetry/ai/transfer`)

Wymaga `requireAuth` + `requireAdmin` + `requireAiMlEnabled` (AI OFF → `503 {error: "disabled"}`).
Upload binarny przez `express.raw` (`application/octet-stream`, limit `SOKML_LIMITS`).
Przepływ: export → dry-run (binding `dryRunId` + `userId`, TTL) → import (zawsze `CANDIDATE`).
Podgląd, export, dry-run i import współdzielą limit jednej aktywnej operacji transferu
na proces; równoległe żądanie otrzymuje `429 TRANSFER_BUSY`. Dry-run jest przechowywany
wyłącznie w pamięci procesu, więc po restarcie import wymaga ponownego dry-run.
SHA-256/checksum i fingerprint potwierdzają spójność bajtów/danych, nie tożsamość
wydawcy pakietu; podpisy wydawcy nie są częścią kontraktu.

| Metoda | Ścieżka                                              | Opis                                                                                                                                  |
| ------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/telemetry/ai/transfer/preview-export?modelId=` | Podgląd zawartości pakietu (co opuszcza komputer)                                                                                     |
| POST   | `/api/telemetry/ai/transfer/export`                  | Generowanie `.sokml` (`{modelId, dataset?, knowledge?, telemetry?}`; złe body → `400 INVALID_BODY`)                                   |
| POST   | `/api/telemetry/ai/transfer/dry-run`                 | Analiza pakietu bez zapisu (`{dryRunId, status, checks, preview}`)                                                                    |
| POST   | `/api/telemetry/ai/transfer/import?dryRunId=`        | Import ze świeżego dry-run (`DRY_RUN_USER_MISMATCH` → 403, `DRY_RUN_PACKAGE_MISMATCH` → 409, duplikat wersji → 409 `MODEL_DUPLICATE`) |
| GET    | `/api/telemetry/ai/transfer/history`                 | Historia transferów (`{data}`, max 100, malejąco)                                                                                     |
| GET    | `/api/telemetry/ai/transfer/:transferId`             | Detal transferu (404 gdy brak)                                                                                                        |

Sonda CSP dashboardu Operacje czyta `Content-Security-Policy` z `/api/telemetry/ai/ml-status`
(za Helmet). `/api/version` i `/api/admin/system-info` są przed Helmet i nie niosą CSP.

## Feature Flags (`/api/feature-flags`)

| Metoda | Ścieżka                            | Auth  | Opis                                                                                        |
| ------ | ---------------------------------- | ----- | ------------------------------------------------------------------------------------------- |
| GET    | `/api/feature-flags`               | auth  | Lista flag (`ai_ml_enabled` fail-closed: błąd DB → `503 FLAGS_UNAVAILABLE`, nigdy jawne ON) |
| PUT    | `/api/feature-flags/import-export` | admin | Włączenie/wyłączenie import-eksport (`{enabled}`, audyt)                                    |
| PUT    | `/api/feature-flags/ai-ml`         | admin | Włączenie/wyłączenie AI/ML (`{enabled: boolean}`, 400 gdy nie-boolean)                      |
| POST   | `/api/feature-flags/audit`         | admin | Ręczny wpis audytu (`entityType`, `entityId`, `action`, 400 bez pól)                        |

---

## Opieka (`/api/care`)

Kontrakt opisuje `docs/OPIEKA.md` i poniższe wpisy API; `/api/docs` pokazuje wyłącznie operacje pokryte adnotacjami OpenAPI.
`GET /queue`, `GET /panel`, `GET /notifications` zwracają dodatkowo
`investName/investAddress/contactPerson/phone/email` wyprowadzone z payloadu
`offers_*.data`; wartość wynosi `null`, jeśli jej nie ma. Szczegóły pól:
`docs/OPIEKA.md §Payload`.
Obiekt `sync` w odpowiedziach panelu/skrzynki: `{inserted, resolved, deleted}` plus
`skipped: 'rep-preview'` (podgląd cudzej skrzynki) lub `'throttled'` (sync <60 s temu, P0.3).

---

## Drafty robocze (`/api/drafts`)

Serwerowa kopia draftu cross-device (L2). Draft jest **prywatny per user** — klucz
`(userId, kind, docId)` w tabeli, więc cudzy wiersz jest nieosiągalny na poziomie
zapytania (404, bez ujawniania istnienia). Draft nigdy nie mutuje dokumentu.

| Metoda | Ścieżka                    | Auth | Opis                                                    |
| ------ | -------------------------- | ---- | ------------------------------------------------------- |
| GET    | `/api/drafts`              | auth | Metadane własnych draftów (bez `payload`), max 50       |
| GET    | `/api/drafts/:kind/:docId` | auth | Pełny draft + `ETag: "<version>"` (404 gdy brak/wygasł) |
| PUT    | `/api/drafts/:kind/:docId` | auth | Zapis z `If-Match: "<version>"` (wymagany dla update)   |
| DELETE | `/api/drafts/:kind/:docId` | auth | Jawne odrzucenie draftu (204, idempotentny)             |

`kind`: `offer_rury` \| `order_rury` \| `offer_studnie` \| `order_studnie`.
`docId`: 1–128 znaków `[A-Za-z0-9_-]`. Body: `{ payload: object, baseVersion?: int|null }`.

Kody błędów:

| Status | `code`                        | Kiedy                                                        |
| ------ | ----------------------------- | ------------------------------------------------------------ |
| 400    | `INVALID_IF_MATCH`            | `If-Match` obecny, ale niepoprawny (nie ciche pominięcie)    |
| 400    | `DRAFT_INVALID_PAYLOAD`       | `payload` nie jest obiektem / nieserializowalny              |
| 404    | `DRAFT_NOT_FOUND`             | `If-Match` na nieistniejący draft                            |
| 409    | `DRAFT_CONFLICT`              | `If-Match` nieaktualny → `serverVersion`, `serverUpdatedAt`  |
| 409    | `DRAFT_LIMIT`                 | 50 draftów osiągnięte → `count`, `limit` (nic nie kasowane)  |
| 428    | `DRAFT_PRECONDITION_REQUIRED` | draft istnieje, brak `If-Match` → `serverVersion` (RFC 6585) |
| 413    | `DRAFT_TOO_LARGE`             | payload > 256 KB → `bytes`, `limit` (poprzedni nietknięty)   |

Limity: payload 256 KB (bajty UTF-8 `JSON.stringify`, liczone serwerowo), 50 draftów
na użytkownika, TTL 30 dni (leniwe przy odczycie + sweep w housekeepingu).
Parser: dedykowany `express.json({ limit: '320kb' })` tylko dla tej ścieżki.
Klient: `public/js/shared/draftSync.js` (offline-first; lokalny zapis nigdy nie
zależy od sieci, konflikt = trzy jawne wybory, bez auto-merge). Po 409/428 klient
może dogonić `meta` bez udziału użytkownika wyłącznie wtedy, gdy serwer zwraca
identyczny payload (porównanie kanoniczne) i tę samą tożsamość `kind`/`docId`;
różna treść zawsze kończy się modalem.

---

## Endpointy dopełniające (weryfikacja 2026-10-24)

Sekcje powyżej opisują główne powierzchnie; poniżej pełne listy tras, które istnieją
w kodzie, a wcześniej nie miały wpisu w tym dokumencie.

### Opieka i follow-upy ofert

| Metoda | Ścieżka                                      | Auth | Opis                                                                                                                                                 |
| ------ | -------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/offers-rury/:kind/:id/followups`       | auth | Dodaj wpis kontaktu                                                                                                                                  |
| GET    | `/api/offers-rury/:kind/:id/followups`       | auth | Historia kontaktów oferty                                                                                                                            |
| PUT    | `/api/offers-rury/:kind/:id/followups/:fuId` | auth | Edycja notatki wpisu                                                                                                                                 |
| DELETE | `/api/offers-rury/:kind/:id/followups/:fuId` | auth | Usuń wpis kontaktu                                                                                                                                   |
| GET    | `/api/offers-rury/followups/stats`           | auth | Statystyki follow-upów                                                                                                                               |
| PUT    | `/api/offers-rury/:kind/:id/client-contact`  | auth | Przypisz osobę kontaktową                                                                                                                            |
| GET    | `/api/care/summary`                          | auth | Podsumowanie kolejki opieki                                                                                                                          |
| GET    | `/api/care/queue`                            | auth | Strona kolejki; `scope`, `cursor`, `limit` (1–100), `hidePaused`, `from`, `to`, `repId`; odpowiedź zawiera `items`, `nextCursor`, `totalCount`       |
| GET    | `/api/care/panel`                            | auth | Zbiorczy panel: podsumowanie, kolejka, nieprzeczytane powiadomienia i SLA; obsługuje `ETag`/`304`                                                    |
| GET    | `/api/care/notifications`                    | auth | Lista powiadomień; `scope`, `unreadOnly`, `limit` (1–100), `repId`; odpowiedź zawiera `items`, `unreadCount`, `hasOverflow`, `sync`, `mailboxUserId` |
| GET    | `/api/care/sla`                              | auth | Odczyt progów SLA                                                                                                                                    |
| PUT    | `/api/care/sla`                              | auth | Zapis progów SLA                                                                                                                                     |
| POST   | `/api/care/:kind/:id/snooze`                 | auth | Odłóż pilnowanie oferty                                                                                                                              |
| POST   | `/api/care/:kind/:id/done`                   | auth | Zamknij pilnowanie                                                                                                                                   |
| POST   | `/api/care/:kind/:id/reopen`                 | auth | Wznów pilnowanie                                                                                                                                     |
| POST   | `/api/care/notifications/read`               | auth | Oznacz wszystkie jako przeczytane                                                                                                                    |
| POST   | `/api/care/notifications/:id/read`           | auth | Oznacz jedno jako przeczytane                                                                                                                        |
| POST   | `/api/care/notifications/:id/unread`         | auth | Oznacz jedno jako nieprzeczytane                                                                                                                     |

### Klienci — osoby kontaktowe

| Metoda | Ścieżka                                | Auth | Opis                        |
| ------ | -------------------------------------- | ---- | --------------------------- |
| GET    | `/api/clients/:clientId/contacts`      | auth | Lista osób kontaktowych     |
| PUT    | `/api/clients/:clientId/contacts/sync` | auth | Synchronizacja listy (diff) |

### Zamówienia — eksport oferty źródłowej

| Metoda | Ścieżka                                     | Auth | Opis                                        |
| ------ | ------------------------------------------- | ---- | ------------------------------------------- |
| POST   | `/api/orders-rury/:id/export-offer-pdf`     | auth | PDF z oferty źródłowej                      |
| POST   | `/api/orders-rury/:id/export-offer-docx`    | auth | DOCX z oferty źródłowej                     |
| POST   | `/api/orders-studnie/:id/export-offer-pdf`  | auth | PDF oferty z przekazanego stanu zamówienia  |
| POST   | `/api/orders-studnie/:id/export-offer-docx` | auth | DOCX oferty z przekazanego stanu zamówienia |

Endpointy studni przyjmują JSON z niepustą tablicą `items`. Każda pozycja
wymaga `productName`, dodatniego `quantity` oraz nieujemnego `price`. Walidator
normalizuje `quantity: null` lub `""` do `1`, a `price: null` lub `""` do `0`;
pominięcie tych pól nie jest tym samym co `null`. Pola transportowe są opcjonalne:

- `items[].transportCost` — udział transportu dla studni;
- `items[].transportFrozen` — `true` oznacza zachowany udział zamrożony;
- `transportSeparate` — `true` pokazuje transport osobno, `false` wlicza go w ceny pozycji;
- `transportTotal` — nieujemna, skończona łączna kwota transportu, uwzględniana przy rozdziale groszy, gdy jest zgodna z pozycjami;
- `transportKm` i `transportRate` — nieujemne wartości odległości i stawki.

Pominięcie `transportSeparate` zachowuje wcześniejszy sposób obsługi eksportu.
Oba endpointy wymagają dostępu do zamówienia; błędne dane zwracają `400`,
a brak zasobu lub dostępu `404`.

### Telemetria AI — zapis wsadowy

| Metoda | Ścieżka                              | Auth | Opis                      |
| ------ | ------------------------------------ | ---- | ------------------------- |
| POST   | `/api/telemetry/ai/config-batch`     | auth | Batch konfiguracji        |
| POST   | `/api/telemetry/ai/acceptance-batch` | auth | Batch akceptacji/rejekcji |

> Uwaga (znany dług, nie kontrakt): router studni jest montowany przed routerem rur,
> więc część ścieżek `GET /api/orders-studnie/rury/*` wpada w `GET /:id` studni
> i zwraca 404. Powierzchnia `/api/orders-rury/*` jest jedyną wspieraną.

---

## Rate Limiting

Odpowiedź po przekroczeniu: `429` + nagłówek `Retry-After`.

| Limiter                 | Okno   | Max prób | Endpointy                                                                                                           |
| ----------------------- | ------ | -------- | ------------------------------------------------------------------------------------------------------------------- |
| login per IP            | 1 min  | 60       | `/api/auth/login` (kubełek per IP)                                                                                  |
| LOGIN_LIMITER           | 1 min  | 10       | `/api/auth/login` (kubełek per IP + login)                                                                          |
| API_LIMITER             | 15 min | 1200     | Większość endpointów `/api/*` (zapis ofert/zamówień ma własne limitery)                                             |
| WRITE_LIMITER           | 1 min  | 60       | Zapis danych (POST/PUT/DELETE, w tym zlecenia produkcyjne)                                                          |
| PRICELIST_WRITE_LIMITER | 1 min  | 30       | Cenniki rury i studnie (`/api/products*`, `/api/products-studnie*`) oraz wszystkie zapisy `/api/pricelist-versions` |
| PRECO_PRICING_LIMITER   | 1 min  | 20       | Cennik PRECO (`PUT/PATCH /api/preco-pricing`)                                                                       |
| EXPORT_LIMITER          | 1 min  | 20       | Eksport PDF/DOCX (`/api/export-combined/*`, `/:id/export-*`)                                                        |
| TELEMETRY_WRITE_LIMITER | 1 min  | 1200     | Zapis telemetrii (`POST /api/telemetry/ai/config                                                                    | event | version | acceptance-full | predict/batch | reward*`) |
| READ_LIMITER            | 1 min  | 600      | Odczyty telemetrii (dashboard, wiedza, modele, treningi — polling)                                                  |
| CHANGE_PASSWORD_LIMITER | 15 min | 5        | `/api/auth/change-password` oraz `/api/auth/register` (admin)                                                       |
| ADMIN_USERS_LIMITER     | 1 min  | 30       | `/api/users/*` (admin)                                                                                              |

---

## Statusy HTTP

| Status | Znaczenie w API                                                                                                                                                    |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 200    | Sukces (GET/PUT/PATCH/DELETE zwracają JSON, eksporty — plik)                                                                                                       |
| 201    | Utworzono wersję cennika: `POST /api/pricelist-versions/:type/drafts` oraz `clone-draft` (approve/publish/activate/backdate = 200)                                 |
| 204    | Raport CSP przyjęty (`POST /api/csp-report`, bez body)                                                                                                             |
| 400    | Błąd walidacji (Zod przez `validateData`, zły format, invalid numeric input — patrz niżej)                                                                         |
| 401    | Brak/nieprawidłowa sesja (brak cookie `authToken`, wygasła lub unieważniona; kody `SESSION_IDLE_EXPIRED` po 1h bezczynności / `SESSION_EXPIRED` po 7d absolute)    |
| 403    | Brak uprawnień (rola, ownership, full-wipe klientów dla nie-admina, revoke share)                                                                                  |
| 404    | Brak zasobu (404 zamiast 403 także przy odmowie dostępu do eksportu — anti-oracle)                                                                                 |
| 409    | Konflikt (zajęty login, `VERSION_CONFLICT` przy ślepym zapisie, `USED_BY_STUDNIE` przy DELETE PRECO, duplikat transferu)                                           |
| 422    | Błąd semantyczny: nieznany typ wersji, `NON_FINITE_SCORE` w AI batch                                                                                               |
| 429    | Rate limit (`Retry-After`); także zapis w toku (lock)                                                                                                              |
| 500    | Wewnętrzny błąd serwera (generyczny, bez wycieku szczegółów)                                                                                                       |
| 503    | Niedostępne: chwilowa awaria weryfikacji sesji (`AUTH_UNAVAILABLE`), DB niegotowa (`/health/ready`), Chromium (`/health/pdf`), AI OFF, flagi lub alokator `ID_PZK` |

`requireAuth` zwraca `401` dla braku, wygaśnięcia lub unieważnienia sesji. Jeśli PostgreSQL chwilowo nie pozwala potwierdzić sesji albo użytkownika, zwraca generyczne `503 { error: "Uwierzytelnienie chwilowo niedostępne", code: "AUTH_UNAVAILABLE" }`. Szczegóły bazy pozostają wyłącznie w logach. Klient powinien zachować stan logowania i umożliwić ponowienie; nie może traktować `503` jak `401`.

---

## Walidacja liczb (finite numbers)

Pola cenowe, ilości i wymiary nie przyjmują cichych zer. Endpointy `PUT /api/products`, `PUT /api/products-studnie` oraz `PUT/PATCH /api/preco-pricing` odrzucają wartości `null`, `undefined`, pusty string, stringi nienumeryczne, `NaN`, `Infinity`, `-Infinity` oraz liczby ujemne — odpowiedzią jest **HTTP 400 i brak jakiegokolwiek zapisu do DB**. Poprawne liczby oraz numeryczne stringi (np. `"13"`) przechodzą (200). Schematy Zod dla ofert i snapshotów wymagają dodatkowo `.finite()` na polach cen/wymiarów (nie-skończone wartości odrzucane na wejściu). Import XLSX PRECO normalizuje komórki tekstowe po stronie FE (`precoNum` w `pricelistXlsx.js`: trim, spacje precz, `,` → `.`, puste/placeholder → `null` → jawny 422 zamiast cichego 0); BE pozostaje SSoT.

---

## Administracja (`/api/admin`)

Wymaga autoryzacji (administrator). FTS to dane pochodne — status i rebuild wyłącznie dla admina.

| Metoda | Ścieżka                       | Opis                                                                                                             |
| ------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/admin/fts-status`       | Szybka kontrola spójności FTS (tylko odczyty)                                                                    |
| POST   | `/api/admin/fts-rebuild`      | Pełna przebudowa FTS z tabel biznesowych (tylko na żądanie, `{ok, rows, lastProgress}`)                          |
| GET    | `/api/admin/sessions`         | Aktywne sesje per użytkownik (`{ok, data:[{userId, sessionCount, lastActivityAt}], summary}`; bez tokenów/hashy) |
| DELETE | `/api/admin/sessions/:userId` | Wymuszone wylogowanie wszystkich sesji użytkownika (`{ok, revoked}`; idempotentne, własna sesja → 400)           |

---

## Uwagi

- Wszystkie endpointy (oprócz publicznych: `/health*`, `/api/auth/login`, `/api/auth/logout`, `/api/version`, `/api/docs*`, `/api/csp-report`) zwracają `401` przy braku autoryzacji. `POST /api/auth/logout` jest dostępny bez sesji i idempotentnie czyści cookie; jeśli cookie sesyjne istnieje, usuwa powiązaną sesję.
- Token: wyłącznie ciasteczko `authToken` (HttpOnly); nagłówek `x-auth-token` jest ignorowany.
- W produkcji ciasteczko `authToken` ma flagę `Secure` (wymaga HTTPS).
- Zmiana roli/hasła użytkownika przez admina (`PUT /api/users/:id`) natychmiast unieważnia jego sesje (stara cookie → `401`).
- Wymuszone wylogowanie (`DELETE /api/admin/sessions/:userId`) kasuje sesje wskazanego użytkownika; jego następne żądanie kończy się `401`. Operacja jest idempotentna (`revoked: 0` = brak sesji), a własna sesja admina jest chroniona (`400 SELF_REVOKE_BLOCKED`).
- Operacje pokryte adnotacjami OpenAPI wraz ze schematami i przykładami są dostępne pod `/api/docs`; specyfikacja ma częściowe pokrycie i nie zastępuje kontroli tras, middleware, walidatorów i testów.

# S.O.K. — architektura i przepływy danych

- **Snapshot zweryfikowany:** 2026-12-04
- **Kod funkcjonalny:** `afc4a83f71215e8c887dcf293fc70374ad748da1`
- **Aktualność:** przepływy i wskazane źródła sprawdzono na tym kodzie. Wersja z markera release nie jest znacznikiem weryfikacji.
- **Zakres:** diagramy na poziomie warstw i potwierdzonych przepływów. Nie są specyfikacją payloadów ani zamiennikiem implementacji.
- **Legenda:** stan przepływu potwierdzony przez podane źródła; rozgałęzienia i szczegóły per feature należy czytać w kodzie.

## 1. Architektura ogólna

```mermaid
flowchart LR
    User[Użytkownik]
    Browser[Przeglądarka: app.html / Vanilla JS]
    Shell[SPA shell i iframe modułu]
    Express[Express: statyczne pliki / middleware / API]
    Route[Router i walidacja]
    Service[Usługi domenowe]
    Prisma[Prisma Client + adapter-pg]
    PG[(PostgreSQL 18)]

    User --> Browser
    Browser --> Shell
    Shell -->|same-origin HTTP| Express
    Express --> Route --> Service --> Prisma --> PG
    Express -->|public/| Browser
```

Źródła: [router SPA](../../public/js/spa/router.js), [Express app](../../src/app.ts), [montowanie tras](../../src/mountRoutes.ts), [Prisma client](../../src/prismaClient.ts), [schema](../../prisma/schema.prisma).

## 2. Zapis oferty

```mermaid
sequenceDiagram
    actor User as Użytkownik
    participant UI as Moduł Rury/Studnie
    participant API as Express API
    participant CRUD as Offer CRUD route
    participant DB as Prisma/PostgreSQL

    User->>UI: Zapisuje ofertę
    UI->>API: Żądanie API oferty
    API->>CRUD: Sesja, walidacja i reguły domenowe
    CRUD->>DB: Transakcja: dokument + pieczątka cennika + wersja
    DB-->>CRUD: Zapisany dokument
    CRUD-->>API: Wynik zapisu / błąd walidacji lub konfliktu
    API-->>UI: Odpowiedź HTTP
```

Dotyczy wyłącznie przebiegu zapisu potwierdzonego przez trasy CRUD: [Rury](../../src/routes/offers/ruryCrud.ts), [Studnie](../../src/routes/offers/studnieCrud.ts). Inwarianty: [snapshot ceny i wersjonowanie](../SYSTEM_INVARIANTS.md#L7-L14), [optimistic locking](../SYSTEM_INVARIANTS.md#L92-L100), [źródło cen](../SYSTEM_INVARIANTS.md#L161-L179). Konkretne kształty payloadów są w walidatorach i [API](../API.md).

## 3. Odczyt ofert w kartotece

```mermaid
sequenceDiagram
    actor User as Użytkownik
    participant UI as Kartoteka
    participant API as GET /api/offers/search
    participant Search as Search route/service
    participant DB as Prisma/PostgreSQL

    User->>UI: Ustawia filtry i wyszukuje
    UI->>API: Query parameters, cursor i limit
    API->>Search: Parsowanie / walidacja / search
    Search->>DB: Odczyt dopasowanej strony wyników
    DB-->>Search: Wyniki
    Search-->>API: Wyniki i metadane paginacji
    API-->>UI: Odpowiedź HTTP z wynikami
    UI-->>User: Render listy ofert
```

Źródła: [UI wyszukiwania kartoteki](../../public/js/kartoteka/kartotekaSearch.js), [search route](../../src/routes/offers/search.ts), [wyszukiwanie API](../API.md#L243-L255). Wartości sortowania, filtry i paginacja zależą od walidacji route.

## 4. Wybór i import aktywnych cenników

```mermaid
flowchart TD
    Bundle[data/pricelists/active-pricelists.json]
    Verify[Walidacja schematu, liczników i SHA-256]
    Migrate[Prisma migrate deploy]
    Seed[Seed systemowy]
    Import[Import zatwierdzonych wersji Rury, Studnie i PRECO]
    Prices[prices:verify]
    Ready[Uruchomienie aplikacji / readiness]

    Bundle --> Verify
    Migrate --> Seed --> Import
    Verify --> Import
    Import --> Prices --> Ready
```

Źródła kolejności instalacji: [pakiet cenników](../cutover/active-pricelists.md), [importer](../../scripts/import-active-pricelists.ts), [instalator Linux](../../install-linux-server.sh), [README](../../README.md). Pakiet świeżej instalacji zawiera jedną aktywną wersję każdego typu; nie odtwarza historycznych wersji, ofert ani klientów.

## 5. Synchronizacja draftu

```mermaid
sequenceDiagram
    participant UI as Frontend draftSync
    participant API as /api/drafts
    participant Service as draftService
    participant DB as Prisma/PostgreSQL

    UI->>API: GET własnego draftu
    API->>Service: Odczyt per user/kind/docId
    Service->>DB: Odczyt wersji i payloadu
    DB-->>Service: Draft + wersja
    Service-->>API: Draft
    API-->>UI: Draft + ETag
    UI->>API: PUT z If-Match
    API->>Service: Waliduj precondition i payload
    Service->>DB: Compare-and-swap wersji
    alt wersja nadal aktualna
        DB-->>Service: Zapis potwierdzony
        Service-->>API: Nowa wersja
        API-->>UI: Potwierdzenie + nowy ETag
    else wersja konfliktowa lub brak precondition
        Service-->>API: Konflikt lub brak precondition
        API-->>UI: 409 conflict lub 428 precondition required
    end
```

Źródła: [draft service](../../src/services/drafts/draftService.ts), [draft routes](../../src/routes/drafts.ts), [frontend](../../public/js/shared/draftSync.js), [inwariant I-013](../SYSTEM_INVARIANTS.md#L134-L158). W konfliktowym scenariuszu lokalny draft nie może być po cichu utracony.

## 6. Uwierzytelnienie i żądanie chronione

```mermaid
sequenceDiagram
    actor User as Użytkownik
    participant UI as Browser
    participant Auth as Express /api/auth
    participant API as Chroniony route

    User->>UI: Logowanie
    UI->>Auth: Login request
    Auth-->>UI: Sesyjne cookie authToken
    UI->>Auth: GET /api/auth/me
    Auth-->>UI: Potwierdzona sesja
    UI->>API: Same-origin żądanie API z cookie
    API->>API: AuthZ, walidacja i CSRF dla mutacji
```

Źródła: [frontend auth](../../public/js/shared/auth.js), [backend auth middleware](../../src/middleware/auth.ts), [CSRF](../../src/middleware/csrf.ts), [API registration](../../src/mountRoutes.ts). Szczegółowe role należą do konkretnego endpointu: [security](../SECURITY.md) i [macierz uprawnień](../security/permission-matrix.md).

## 7. Instalacja / wdrożenie i readiness

```mermaid
flowchart LR
    Release[Repo / obraz aplikacji]
    Env[Jawne sekrety i URL PostgreSQL]
    DB[PostgreSQL 18]
    Bootstrap[Migracje i role przez bootstrap/migrator]
    Price[Seed oraz import aktywnych cenników]
    App[Start Express]
    Health[GET /health/ready]

    Release --> Env
    Env --> DB
    DB --> Bootstrap --> Price --> App --> Health
```

Źródła: [Compose](../../docker-compose.yml), [Dockerfile](../../Dockerfile), [bootstrap migracji](../../scripts/docker-db-bootstrap.sh), [wdrożenie](../DEPLOYMENT.md), [instalacja Linux](../../install-linux-server.sh). **UNKNOWN:** istnienie workflow skryptu nie potwierdza czystej instalacji na docelowym Linux ani produkcyjnego cutoveru.

## 8. Statystyki AI/ML według grup technologicznych

```mermaid
flowchart LR
    Admin[Administrator: filtry okresu i wersji, wybór runu/grupy]
    UI[Dashboard AI/ML]
    API[GET /api/telemetry/ai/technology-groups/training-stats]
    Guard[Sesja + requireAdmin + walidacja filtrów]
    Logs[PostgreSQL: logi i powiązane zdarzenia telemetrii]
    Runs[PostgreSQL: runy i lineageSnapshot]
    Classify[Dynamiczna klasyfikacja DN / typu studni]
    Result[telemetryStats + diagnostyka grup zapisana dla runu]

    Admin --> UI --> API --> Guard
    Guard --> Logs --> Classify --> Result
    Guard --> Runs --> Result --> UI
```

Okres filtruje oba źródła; `modelVersion` filtruje wyłącznie runy, ponieważ logi
telemetrii nie mają przypisanej wersji modelu. Metryki grupowe pochodzą z testowego
holduotu konkretnego runu i nie są baseline’em driftu. Źródła: [route](../../src/routes/telemetryAiMl.ts), [agregacja telemetrii](../../src/services/ml/technologyGroupTelemetry.ts), [diagnostyka runu](../../src/services/ml/technologyGroupDiagnostics.ts), [dashboard](../../public/js/admin/mlPanels.js), [kontrakt API](../API.md#statystyki-grup-technologicznych--get-apitelemetryaitechnology-groupstraining-stats).

## 9. Zapis i odczyt pozycji zamówień

```mermaid
sequenceDiagram
    participant UI as Moduł Rury/Studnie
    participant API as PUT /api/orders-rury lub /api/orders-studnie
    participant Id as orderPositionIds
    participant Allocator as Osobna baza alokatora PostgreSQL
    participant HighWater as Zewnętrzny magazyn S3-compatible
    participant DB as PostgreSQL aplikacji

    UI->>API: Zamówienie z items[] albo wells[]
    API->>Id: Dopasuj pozycje do istniejącego nagłówka
    Id->>DB: Zachowaj ID_PZK dopasowanych pozycji
    Id->>Allocator: Zarezerwuj numer dla nowej pozycji
    Allocator->>HighWater: Zapisz monotoniczny high-water warunkowo
    Id->>DB: Zapisz wspólną tożsamość i właściwy szczegół
    DB->>DB: Zapisz config[]/przejscia[] studni z ordinalem
    DB-->>API: Scal JSON z relacyjną projekcją pozycji
    API-->>UI: Zamówienie z ID_PZK
```

`ID_PZK` jest przydzielany tylko po stronie serwera. Edycja zachowuje numer
pozycji dopasowanej po `uid`/`well.id`; dodanie nowej pozycji rezerwuje nowy
numer. `config[]` i `przejscia[]` są podpozycjami studni bez własnych `ID_PZK`.
Jeśli allocator lub zewnętrzny high-water jest niedostępny, nadanie nowego
numeru i zapis pozycji kończą się błędem. Rzeczywista konfiguracja S3, pełny
produkcyjny restore drill i rollback zapisów po cutoverze nie zostały
potwierdzone tym snapshotem. Źródła: [model danych](../ORDER_DATA_MODEL.md),
[usługa tożsamości](../../src/services/orderPositionIds.ts),
[alokator i high-water](../../src/services/idPzkAllocator.ts),
[runbook](../cutover/order-position-ids.md).

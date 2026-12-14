# Architektura — S.O.K. — System Ofert i Kalkulacji

**Wersja:** 1.68.7

Aktualny kontrakt pozycji zamówień, w tym relacyjny zapis `ID_PZK`, podpozycji
studni i powiązania zleceń produkcyjnych, opisuje
[`ORDER_DATA_MODEL.md`](ORDER_DATA_MODEL.md). Bieżące diagramy przepływu dla
tego modelu są w [`architecture/data-flows.md`](architecture/data-flows.md).
**Ostatnia weryfikacja kodu:** 2026-11-29 · HEAD `4f35a2b4`<br>
**Stack:** Express + Prisma 7 + PostgreSQL 18 + VanillaJS SPA + ML Pipeline

> **Zakres snapshotu:** kod, konfigurację i wybrane przepływy zweryfikowano na funkcjonalnym HEAD `4f35a2b4` (2026-11-29). Wersja aplikacji w nagłówku jest automatycznie propagowanym markerem, nie datą weryfikacji. Historyczne wyniki PostgreSQL 18.6 nie dowodzą stanu produkcji ani czystej instalacji Linux. Ograniczenia przeglądu opisuje [`documentation-audit.md`](documentation-audit.md).

---

## Przegląd architektury

Aplikacja S.O.K. — System Ofert i Kalkulacji to pojedyncza aplikacja webowa (monolit) złożona z:

- **Backend API** — Express.js (TypeScript) obsługujący logikę biznesową i dane
- **Frontend SPA** — Vanilla JavaScript z osobnymi widokami HTML (bez frameworka)
- **Baza danych** — PostgreSQL 18 przez Prisma ORM; jedyny provider runtime i aktywnych testów
- **Serwer** — Express jako jedyny serwer (dev i prod), serwuje API i `public/`
- **Model procesu** — single-node, jednodprocesowy: stan ulotny w `Map` w pamięci
  (`predictionCache`, `dryRunStore`, flaga `trainingRunning`) znika przy restarcie.
  Decyzja świadoma (brak wymagania multi-instance; P7.9 cross-instance otwarte).
  Migracja bindingów do DB dopiero z realnym wymaganiem skalowania.

```
┌──────────────────────────────────────────────────────┐
│                   Klient (przeglądarka)                │
│  ┌──────────────────────────────────────────────────┐ │
│  │          SPA — Vanilla JS                        │ │
│  │  index.html  │  rury.html  │  studnie.html        │ │
│  │  app.html    │  kartoteka.html │ zlecenia.html    │ │
│  └───────────────┬──────────────────────────────────┘ │
└──────────────────┼───────────────────────────────────┘
                   │  HTTP (JSON)
                   ▼
┌──────────────────────────────────────────────────────┐
│           Express.js Backend (TypeScript)             │
│  ┌──────────────────────────────────────────────────┐ │
│  │  Middleware:  Helmet │ Auth │ RateLimiter │ │
│  ├──────────────────────────────────────────────────┤ │
│  │  Routes:  /api/auth  │  /api/products  │  ...    │ │
│  ├──────────────────────────────────────────────────┤ │
│  │  Services:  Audit │ Pricelist │ PDF/DOCX │ Exports│ │
│  ├──────────────────────────────────────────────────┤ │
│  │  Validators:  Zod schemas                        │ │
│  └──────────────────────────────────────────────────┘ │
└──────────────────────┬───────────────────────────────┘
                       │  Prisma ORM
                       ▼
┌──────────────────────────────────────────────────────┐
│              PostgreSQL 18                            │
│  ┌──────────────────────────────────────────────────┐ │
│  │  Tables: offers_rel │ offers_studnie_rel │ users  │ │
│  │  products_rury │ products_studnie │ clients      │ │
│  │  orders_rury_rel │ orders_studnie_rel │ sessions │ │
│  └──────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────┘
```

---

## Diagram przepływu danych

```
┌──────────┐     ┌─────────────┐     ┌──────────┐     ┌─────────────┐
│Użytkownik│────▶│  Wprowadza  │────▶│ API      │────▶│  Walidacja  │
│          │     │  dane       │     │ Express  │     │  (Zod)      │
└──────────┘     └─────────────┘     └──────────┘     └──────┬──────┘
                                                              │
                                                              ▼
┌──────────┐     ┌─────────────┐     ┌──────────┐     ┌─────────────┐
│Generacja │◀────│  Serwis     │◀────│  Prisma   │◀────│  Logika     │
│PDF/DOCX  │     │  biznesowy  │     │  ORM      │     │  biznesowa  │
└──────────┘     └─────────────┘     └──────────┘     └─────────────┘
                                                │
                                                ▼
                                        ┌─────────────┐
                                        │ PostgreSQL   │
                                        │ (DB server)  │
                                        └─────────────┘
```

---

## Backend — szczegóły

### Stack

| Technologia | Wersja   | Rola                          |
| ----------- | -------- | ----------------------------- |
| Node.js     | >= 22.13 | Środowisko uruchomieniowe     |
| TypeScript  | ^6.0.2   | Język programowania           |
| Express.js  | ^4.22.3  | Framework webowy              |
| Prisma      | 7.10.1   | ORM + `@prisma/adapter-pg`    |
| Zod         | ^4.3     | Walidacja danych wejściowych  |
| bcryptjs    | ^3.0     | Haszowanie haseł              |
| Helmet      | ^8.3     | Nagłówki bezpieczeństwa HTTP  |
| Sentry      | ^10.59   | Monitoring błędów             |
| docx        | ^9.6     | Generowanie dokumentów DOCX   |
| Puppeteer   | ^25.16   | Generowanie PDF               |
| ts-node-dev | ^2.0     | Hot-reload w dev              |
| Jest        | 30.4.2   | Framework testowy (pin exact) |
| Swagger     | 6.x      | Dokumentacja API              |

### Warstwy

1. **Middleware** (`src/middleware/`)
    - `auth.ts` — autoryzacja (session token, HttpOnly cookie, rola admin/user)
    - `security.ts` — nagłówki bezpieczeństwa, HTTPS redirect
    - `rateLimiter.ts` / `rateLimiters.ts` — limitowanie żądań per IP (in-memory)
    - `errorHandler.ts` — globalna obsługa błędów
    - `requestLogger.ts` — logowanie żądań HTTP
    - `csrf.ts` — same-origin dla mutacji (I-010)
    - `aiMlGuard.ts` — bramka AI/ML (fail-closed przy wyłączonej fladze)
    - `writeLock.ts` — modułowy lock zapisu (`createModuleLock()` → `{ acquireLock, runWithLock }`, per-klucz, timeout 30 s, mutual exclusion) — DRY dla tras zapisu cenników

2. **Routes** (`src/routes/`)
    - `auth.ts` — logowanie, rejestracja, wylogowanie, zmiana hasła
    - `users.ts` — zarządzanie użytkownikami
    - `productsV2.ts` — CRUD produktów (rury)
    - `productsStudnieV2.ts` — CRUD produktów (studnie)
    - `offers/` — oferty: rury (`ruryCrud.ts`), studnie (`studnieCrud.ts`), dispatcher (`crud.ts`), eksport (`exports.ts`), wyszukiwanie (`search.ts`)
    - `orders/` — zamówienia, numeracja, produkcja, wyszukiwanie produkcji
        - `index.ts`, `numbering.ts`, `production.ts`, `productionSearch.ts`
        - `ruryOrders.ts`, `ruryOrders.crud.ts`, `ruryOrders.export.ts`
        - `studnieOrders.ts`, `studnieOrders.crud.ts`, `studnieOrders.export.ts`
    - `clients/` — CRUD klientów (`index.ts`) i osoby kontaktowe (`contacts.ts`)
    - `audit.ts` — logi audytowe
    - `settings.ts` — ustawienia systemowe
    - `telemetry.ts` — telemetria AI
    - `telemetryAi.ts` — endpointy AI (predykcje, rekomendacje)
    - `telemetryAiMl.ts` — pipeline ML (trenowanie, ewaluacja)
    - `telemetryAiDashboard.ts` — dashboard telemetrii
    - `featureFlags.ts` — zarządzanie flagami funkcjonalnymi
    - `exportCombined.ts` — łączny eksport (PDF/DOCX)
    - `pricelistVersions.ts` — wersjonowanie cenników (draft/approve/publish/backdate/diff/export)
    - `precoPricingV2.ts` — cenniki Preco
    - `care.ts` — opieka nad ofertą (kolejka, SLA, powiadomienia)
    - `locks.ts` — blokady edycji dokumentów (`doc_locks`, heartbeat, 423)
    - `aiTransfer.ts` — eksport/import pakietów modeli AI
    - `userPreferences.ts` — preferencje użytkownika (theme)
    - `healthPdf.ts` — diagnostyka PDF (`/health/pdf`)
    - `clients/contacts.ts` — osoby kontaktowe klienta
    - `offers/followUps.ts`, `offers/followUpStats.ts`, `offers/clientContact.ts` — follow-upy i kontakt przy ofercie

3. **Services** (`src/services/`)
    - `auditService.ts` — logowanie zmian w bazie (+ retencja 180 dni, I-012)
    - `auditPayload.ts` — budowa/merge payloadu audytu
    - `careService.ts` — kolejka opieki, SLA, powiadomienia (throttle 60 s)
    - `pricelistVersionService.ts` — wersje cenników (snapshot, diff, usage)
    - `precoPricing.ts` — zapis/flatten cenników PRECO
    - `ruryTransport.ts` — koszt transportu rur
    - `sessionAdmin.ts` — wymuszone wylogowanie sesji
    - `pdfGenerator.ts` — generowanie PDF (Puppeteer)
    - `docx/` — generowanie dokumentów DOCX (rury i studnie)
        - `rury/` — builder, content, sections, tables, kartaBudowy
        - `studnie/` — builder, content, sections, tables, kartaBudowy
        - `helpers.ts`, `headerFooter.ts`, `constants.ts`, `colors.ts`, `index.ts`
    - `pdf/` — generowanie kart budowy i dokumentów PDF
        - `pdfEngine.ts`, `kartaBudowy.ts`, `offerUsers.ts`, `ruryHtml.ts`, `studnieHtml.ts`
        - `context.ts`, `helpers.ts`, `types.ts`
    - `telemetry/` — telemetria AI i learning engine
        - `telemetryService.ts`, `telemetryTypes.ts`
        - `learning/` — silnik uczący: LearningEngine, KnowledgeBase, RecommendationEngine, RankingEngine, PreferenceEngine, PatternDetector, FeedbackProcessor, ConfidenceCalculator
    - `ml/` — pipeline ML dla konfiguratora studni
        - `TrainingPipeline.ts`, `FeatureExtractor.ts`, `AcceptanceModel.ts`
        - `ModelRegistry.ts`, `SelfEvaluation.ts`, `RewardCalculator.ts`
        - `parseFeatureSnapshot.ts`, `trainingConfig.ts`, `index.ts`

4. **Validators** (`src/validators/`)
    - `authSchema.ts` — schematy dla auth (login, register, changePassword)
    - `offerSchemas.ts` — schematy dla ofert i klientów
    - `orderSchemas.ts` — schematy dla zamówień
    - `productSchemas.ts` — schematy dla produktów
    - `telemetrySchemas.ts` — schematy dla telemetrii AI
    - `finiteNumbers.ts` — odrzucanie `NaN`/`Infinity`/ujemnych w polach cenowych
    - `lockSchemas.ts` — schematy blokad edycji
    - `priceDefaultsSchemas.ts` — schematy snapshotów cen domyślnych

5. **Utils** (`src/utils/` — lista poniżej jest wybiórcza)
    - `brandHtml.ts` — brandowanie nagłówka w generowanych dokumentach
    - `cronService.ts` — serwis cron (setInterval)
    - `dbQueryCounter.ts` — licznik zapytań DB (diagnostyka N+1)
    - `postgresOfferSearchIndexes.ts` — diagnostyka indeksów GIN wyszukiwania ofert z katalogów systemowych PostgreSQL
    - `logger.ts` — logger aplikacji
    - `ownership.ts` — weryfikacja własności zasobów (`canReadDoc`/`canWriteDoc`; legacy rekord bez właściciela = brak prawa zapisu dla nie-admina)
    - `paths.ts` — ścieżki plików i katalogów
    - `productionSearchUtils.ts` — narzędzia wyszukiwania produkcji
    - `productionOrderGuard.ts` — guard PZ (blokada usuwania ofert/zamówień/elementów z przypisanymi zleceniami produkcyjnymi)
    - `roleFilter.ts` — filtrowanie po roli użytkownika
    - `searchCache.ts` — cache wyszukiwania (max 100, TTL 30 s; klucze per-user:
      `production` z `_userId`, offers z namespace `user.id`; mutacje ofert/zamówień
      invalidują (`invalidateAll` / `invalidateNamespace('production')`), mutacje
      shares też (`invalidateAll` — grant/revoke zmienia role-where, F-003b))
    - `searchUtils.ts` — narzędzia wyszukiwania

6. **Constants / wersja**
    - `constants/appMeta.ts` — `APP_NAME` z env (domyślnie `S.O.K.`) — SSoT nazwy aplikacji
    - `version.ts` — `getVersion()` czyta `VERSION` (root) — SSoT numeru wersji

### Telemetria AI i ML — kluczowe mechanizmy

- **Dual-ranking AI** (`public/js/studnie/mlDualRanking.js`): `rankCandidates` może zmienić
  zwycięzcę spośród kandydatów solvera, gdy AI realnie je oceniło (co najmniej jeden
  `aiScore >= 0`) i `aiInfluencePct > 0` — studnia dostaje `configSource: 'AUTO_AI'`
  (`solverAutoSelect.js`), przy awarii AI fallback do rankingu technicznego.
- **Domyślny model eksperymentalny studni** (`expert_rules_v1`) wykorzystuje istniejące
  reguły `scoreLayout` i wynik `technicalScore`; nie jest trenowany na danych i nie dodaje
  własnych wag. Przy wpływie ML równym 0 nie odpytuje endpointów predykcji. Ranking wybiera
  wyłącznie kandydatów solvera, więc nie zmienia walidacji konfiguracji ani etykiety `AUTO_AI`.
- **Mapowanie AUTO_AI → AI_SUGGEST**: `telemetryBridge.normalizeSolverSource()` mapuje
  wewnętrzny `configSource` (`AUTO_AI`, `AUTO`, `MANUAL_SWAP`, ...) do backendowego enum
  `solverSource` (`AUTO_JS`/`MANUAL`/`AI_SUGGEST`) — `AUTO_AI` → `AI_SUGGEST`.
- **Deduplikacja telemetrii AUTO_JS** (`src/services/telemetry/telemetryService.ts`):
  `recordConfig` dla źródła `AUTO_JS` porównuje kanoniczny `featureSnapshot` (rekurencyjny
  deterministyczny serializator `_canonicalize`) + posortowaną listę `allComponentIds`
  (`_dedupKey`). Identyczna konfiguracja nie tworzy nowego rekordu — robi `update`
  `lastUsedAt`/`usageCount`/`offerId`/`clientId`/`projectId`/`warehouse` na ostatnim
  rekordzie AUTO_JS studni (zapytanie `_findLatestAutoJs`). Duplikaty zawyżały
  hitCount/confidence wzorców i mnożyły próbki treningowe ML. `MANUAL`/`AI_SUGGEST`
  zawsze są zapisywane (sygnały decyzji użytkownika).
- **Deduplikacja po stronie frontendu**: `public/js/studnie/telemetryBridge.js` — sesyjny
  `autoJsDedupMap` (wellId → hash) z `wellContentFingerprint` (treść studni) +
  `pricingFingerprint` (cena/waga — totalPrice jest cechą treningową ML) + `shouldSendAutoJs`;
  `public/js/studnie/offerSave.js` — przy zapisie istniejącej oferty wysyła tylko zmienione
  studnie (`_filterChangedWells` + `_wellSnapshot` + `_wellPricingStats`).
- **Indeksy dedup telemetrii**: kanoniczna migracja PostgreSQL tworzy indeksy zdefiniowane
  w schemacie. Runtime nie powinien wykonywać DDL ani samonaprawiać schematu.
- **Wyszukiwanie pełnotekstowe**: PostgreSQL GIN indeksuje treść ofert; indeks utrzymuje
  PostgreSQL. Start aplikacji nie tworzy wirtualnych tabel ani nie wykonuje backfill.
- **TrainingPipeline** (`src/services/ml/TrainingPipeline.ts`): sliding window treningowy
  (`orderBy createdAt desc` + `take TRAINING_BATCH_SIZE` + `reverse()`), znacznik
  `lastTrainedAt` (zamiast `lastFeatureCount`), bramka nowych danych
  `newCount = count(createdAt > lastTrainedAt)`.
- **Paradygmat uczenia** (`src/services/ml/SelfEvaluation.ts`, `RewardCalculator.ts`):
  feedback-based learning — model uczy się z decyzji użytkownika (accept/reject/modify)
  i samooceny AUC; nie jest to reinforcement learning (brak state/action/policy/update rule).
  Sliding AUC z bieżących predykcji jest wyłącznie diagnostyczne: przy wyniku poniżej
  progu loguje ostrzeżenie (maksymalnie raz na 5 minut dla wersji modelu) i nie zmienia
  aktywnego modelu. Ręczny rollback pozostaje dostępny, a zaplanowane `runDaily` nadal
  ocenia modele po treningu i zachowuje dotychczasową obsługę najlepszego modelu.
- **Retencja rejestru modeli ML** (`src/services/ml/ModelRegistry.ts` — `pruneOldModels`):
  po każdym `saveModel` oraz przy starcie serwera rejestr `AiModel` jest przycinany do
  polityki `ML_CONFIG.retention` (`src/services/ml/trainingConfig.ts`, domyślnie
  `keepLast: 10`, `keepBest: 3`). Zawsze zostają: wszystkie modele aktywne, top-`keepBest`
  wg `rocAUC` oraz ostatnie `keepLast` wg `createdAt` (oba zbiory liczone tylko dla bieżącej
  `FEATURE_VERSION`); reszta jest usuwana `deleteMany` partiami po 500 z guardem
  `active: false`. Metoda nigdy nie rzuca (błąd logowany, start serwera nie jest blokowany).
  Limit widoczny w dashboardzie: `GET /api/telemetry/ai/ml-status` → `retention`
  (statCard "Liczba modeli" pokazuje `modelCount / (keepLast+keepBest)`).
- **LearningEngine** (`src/services/telemetry/learning/LearningEngine.ts`): `getStatus` jest
  async i czyta `lastRunAt` z bazy (`settings.learning_last_run` przez `loadLastRun`), aby
  przetrwać restart serwera. Usunięte martwe pola feedback/ranker. `KnowledgeBase`
  ma `countPatterns()` (licznik aktywnych wzorców), usunięto `archivePattern`.
- **Diagnostyka „brak wzorców”**: `src/routes/telemetryAiDashboard.ts` — endpoint
  `/ai/knowledge/patterns` zwraca `telemetryCount`, `patternsTotal`, `patternsOtherDn`,
  `lastRunAt`, `minConfidence`; `public/js/admin/aiDashboard.js` renderuje komunikat
  diagnostyczny `patternsEmptyHtml` (brak danych / brak cyklu / inne DN / niski próg).
- **Statystyki grup technologicznych**: `src/services/ml/technologyGroup.ts`
  klasyfikuje DN i typ studni; `technologyGroupTelemetry.ts` agreguje logi oraz
  powiązane decyzje; `technologyGroupDiagnostics.ts` liczy split/metryki testowe
  dla danych danego treningu. `TrainingPipeline.ts` zapisuje tę diagnostykę w
  lineage, a administrator pobiera ją wraz z telemetrią przez
  `GET /api/telemetry/ai/technology-groups/training-stats`. Dashboard renderuje
  widok w `public/js/admin/mlPanels.js`. To obserwacja wspólnego modelu: telemetria
  nie ma wersji modelu, starsze runy mogą nie mieć diagnostyki, a drift grupowy
  nie ma osobnego baseline’u. Szczegóły: [`AI_ML_TECHNOLOGY_GROUPS.md`](AI_ML_TECHNOLOGY_GROUPS.md).

### Konfiguracja

| Plik                     | Opis                                                              |
| ------------------------ | ----------------------------------------------------------------- |
| `server.ts`              | Główny plik aplikacji — inicjalizacja Express, middleware, routes |
| `tsconfig.json`          | Konfiguracja TypeScript dla backendu                              |
| `tsconfig.frontend.json` | Konfiguracja TypeScript dla frontendu                             |
| `jest.config.ts`         | Konfiguracja Jest                                                 |

---

## Frontend — szczegóły

Modularyzacja frontendu opisana jest w [ADR-008](adr/ADR-008-frontend-modularyzacja.md):
monolityczne pliki JS rozbito na małe moduły delegujące (np. `wellActions.js` → `actions*.js`,
`excelTableManager.js` → `excel*.js`), router SPA działa w `public/js/spa/router.js`
(adresy `app.html#/<moduł>`), nagłówek i logo współdzielone przez `public/js/shared/headerUser.js`
oraz `public/images/logo-sok.svg`.

Moduły shella (rejestr `MODULES` w `router.js`, każdy w iframe per
[ADR-014](adr/ADR-014-iframe-boundary.md)): `rury`, `studnie`, `kartoteka`, `zlecenia`,
`cennik` oraz `pulpit`. Pulpit to `index.html?host=pulpit`: serwer dokłada do `<html>`
`data-embedded="pulpit"`, CSS chowa chrome strony wejścia, a `public/js/shared/dashboard.js`
obsługuje tryb osadzony (brak formularza logowania, nawigacja trasami shella, wyjście do
logowania w oknie najwyższym). Zmiana trasy shella i wylogowanie z osadzonego pulpitu idą
przez kontrakt `__sok*` w `public/js/shared/sokDirty.js` (`__sokNavigateShell`, `__sokGoLogin`).

Zdarzenia DOM bez inline handlerów (CSP-E, 2026-09-30): zero atrybutów `on*`
w HTML/partialach/szablonach — jeden dyspozytor `public/js/shared/cspActions.js`
(`data-csp` + `data-csp-on` + `data-csp-args` JSON, warianty `-2..-6`, kompozyty
`$*`); CSP enforce `script-src 'self' + nonce` (szczegóły: `docs/SECURITY.md`).

### Stack

| Technologia             | Rola                               |
| ----------------------- | ---------------------------------- |
| Vanilla JavaScript      | Logika frontendu (brak frameworka) |
| HTML                    | Widoki (8 plików .html)            |
| CSS                     | Style (w public/css/)              |
| IndexedDB (opcjonalnie) | Pamięć lokalna dla trybu offline   |

### Widoki

| Plik                | Opis                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------- |
| `index.html`        | Logowanie + dashboard (także iframe `?host=pulpit`)                                    |
| `app.html`          | Shell SPA (`#/rury`, `#/studnie`, `#/kartoteka`, `#/zlecenia`, `#/cennik`, `#/pulpit`) |
| `rury.html`         | Zarządzanie ofertami rur                                                               |
| `studnie.html`      | Zarządzanie ofertami studni                                                            |
| `kartoteka.html`    | Kartoteka klientów                                                                     |
| `zlecenia.html`     | Widok zamówień                                                                         |
| `cennik.html`       | Edycja cenników (osadzone moduły)                                                      |
| `benchmark-tm.html` | Narzędzie benchmarku (dev)                                                             |

### Frontend — struktura JS

| Katalog                    | Liczba plików | Opis                                                                     |
| -------------------------- | ------------- | ------------------------------------------------------------------------ |
| `public/js/rury/`          | 30            | Logika modułu rur (oferty, cenniki, zamówienia)                          |
| `public/js/studnie/`       | 150           | Logika modułu studni (konfigurator, oferty, cenniki, excel, zamówienia)  |
| `public/js/shared/`        | 45            | Wspólne helpery (auth, ui, headerUser, toast, modalCore, StorageService) |
| `public/js/kartoteka/`     | 9             | Kartoteka ofert i zamówień (kartotekaActions, kartotekaUi, ...)          |
| `public/js/import-export/` | 12            | Import/eksport XLSX + JSON 1:1 (toolbar.js + rury/studnie/shared)        |
| `public/js/spa/`           | 4             | Router SPA (router.js)                                                   |
| `public/js/admin/`         | 7             | Panel admina (AI dashboard, telemetria)                                  |
| `public/js/care/`          | 1             | Widok opieki nad ofertą                                                  |
| `public/js/cennik/`        | 1             | Podgląd aktywnych cenników (read-only)                                   |
| `public/js/` (root)        | 4             | Skrypty startowe/globalne                                                |

Suma plików `.js` i komendy pomiarowe: `docs/agents/metrics.md`.

Główne pliki rdzeniowe w `public/js/studnie/` po podziale:

- `wellActions.js` → aktywny moduł domenowy (m.in. odświeżanie modala zleceń / stanu),
  używany przez wiele modułów domeny studni; deleguje część logiki do modułów `actions*.js` (13 plików)
- `wellManager.js` → deleguje do `actionsWellPainting.js` i pozostałych `actions*.js`
- `wellPopups.js` → deleguje do 6 modułów `popups*.js`
- `wellTransitions.js` → deleguje do 6 modułów `wellTransitions*.js`
- `pricelistManager.js` → deleguje do 10 modułów `pricelist*.js`
- `offerRendering.js` → deleguje do 24 modułów `offer*.js`
- `orderZlecenia.js` → deleguje do 6 modułów `orderZlecenia*.js`
- `excelTableManager.js` → deleguje do 28 modułów `excel*.js`

### Frontend — struktura CSS

| Plik                              | Rola                                                                 |
| --------------------------------- | -------------------------------------------------------------------- |
| `public/css/style.base.css`       | **Tokeny `:root` + base layout + komponenty wspólne** (SSoT tokenów) |
| `public/css/style.cards.css`      | Karty ofert + status-badge                                           |
| `public/css/style.responsive.css` | Responsive + modale + toasty + wizard                                |
| `public/css/style.utilities.css`  | Utility classes (zastępują inline style)                             |
| `public/css/inter.css`            | Font Inter (importowany przez `style.base.css`)                      |
| `public/css/printModal.css`       | Style podglądu wydruku (UPM)                                         |
| `public/css/pricelist-panel.css`  | Rail „Zarządzanie cennikami" (lewy panel cenników)                   |
| `public/css/index.css`            | Style Pulpitu (dashboard)                                            |
| `public/css/rury.css`             | Style modułu rur                                                     |
| `public/css/studnie.css`          | Style modułu studni (kreator, diagram, Excel)                        |
| `public/css/zlecenia.css`         | Style zleceń produkcyjnych                                           |
| `public/css/spa.css`              | Style shella SPA (`app.html`)                                        |
| `public/css/studnie/modal.css`    | Style modali modułu studni                                           |
| `public/css/studnie/offer.css`    | Style oferty studni                                                  |

> `public/css/min/` jest artefaktem builda (`npm run minify:css`, uruchamiany w `prestart`) i nie jest edytowany ręcznie.

> Wszystkie wejściówki (`app.html`, `index.html`, `rury.html`, `studnie.html`, `kartoteka.html`, `zlecenia.html`) ładują wspólne arkusze: `style.base.css` → `style.cards.css` → `style.responsive.css` → `style.utilities.css` (kolejność ma znaczenie dla kaskady) + arkusz modułowy (`index.css`/`rury.css`/`studnie.css`/`zlecenia.css`/`spa.css`). Legacy `public/css/style.css` **nie istnieje** — został usunięty (tokenizacja, 2026-08-03). Pełne wytyczne: `docs/UI_GUIDELINES.md`.

---

## Baza danych

### Provider: PostgreSQL 18

- Jedyny docelowy silnik danych; runtime wymaga jawnego `DATABASE_URL` PostgreSQL.
- Kanoniczne migracje są w `prisma/migrations-postgresql/` i powstają od pustej bazy.
- Aplikacja nie powinna wykonywać DDL przy starcie; schemat zmienia się przez `prisma migrate deploy`.
- Backup/restore używa `pg_dump`/`pg_restore` w formacie custom archive; nie kopiuje pliku bazy.
- PostgreSQL 18 jest jedynym silnikiem używanym przez runtime, narzędzia wdrożeniowe, CI i instalatory. Świeże instalacje pobierają aktywne cenniki z wersjonowanego pakietu `data/pricelists/active-pricelists.json`. Dawny eksporter i migracje pozostają wyłącznie w historii Git, poza bieżącym repozytorium. Zasady produkcyjnego rollout’u opisuje `docs/DEPLOYMENT.md`.

### Modele (47 modeli Prisma)

- **users** — użytkownicy systemu
- **user_preferences** — preferencje użytkownika (m.in. motyw)
- **sessions** — sesje logowania (token-based)
- **clients_rel** / **client_contacts_rel** — baza klientów + osoby kontaktowe
- **offers_rel** — oferty rur
- **offers_studnie_rel** — oferty studni
- **orders_rury_rel** — zamówienia rur
- **orders_studnie_rel** — zamówienia studni
- **offer_items_rel** / **offer_studnie_items_rel** — pozycje ofert
- **offer_follow_ups** / **latest_followup** — follow-upy ofert + widok ostatniego follow-upu
- **audit_logs** — logi audytowe
- **settings** — ustawienia (klucz-wartość)
- **order_global_counters** — globalna pula numerów zamówień (per moduł `ZS`/`ZK` i rok)
- **order_counters** / **order_counters_rury** — legacy liczniki per użytkownik (nieużywane w numeracji)
- **users.productionRangeFrom / productionRangeTo** — stały zakres numerów zleceń produkcyjnych opiekuna
- **production_global_number_claims** — zajęte numery PZ per rok (PK `year`+`seqNumber`, globalna unikalność)
- **production_orders_rel** / **production_order_counters** / **recycled_production_numbers** — produkcja
- **PricelistVersion** — wersje cenników (draft/approved/published, backdate; jedyne źródło cen)
- **PricelistItemRury** / **PricelistItemStudnie** — pozycje wersji cennika (rury/studnie)
- **PricelistItemPrecoKonfig** / **PricelistItemPrecoKinety** / **PricelistItemPrecoZakresy** — pozycje wersji cennika Preco
- **drafts** — synchronizacja szkiców ofert / cennika
- **ai_telemetry_logs** / **ai_telemetry_events** — telemetria AI (logi + zdarzenia)
- **ai_config_history** — historia wersji konfiguracji
- **ai_telemetry_versions** — wersje solvera/reguł/AI
- **ai_knowledge_base** — baza wiedzy AI (wzorce i rekomendacje)
- **ai_recommendations** — rekomendacje AI
- **ai_transition_snapshots** — przejścia szczelne (cechy geometryczne)
- **AiFeature** — feature store ML (wektory cech)
- **AiModel** — model registry ML (wagi modeli)
- **AiTrainingRun** — audyt uruchomień treningu ML (kręgosłup audytu, od `20260816000000_ai_training_run`)
- **AiEvaluation** — dzienne metryki ewaluacji ML
- **AiTransfer** — pakiety eksportu/importu modeli AI
- **aiRewardLog** — logi nagród ML (unique `(wellId, action)` — dedup rewardów)
- **care_states** / **care_sla_config** / **care_sla_scopes** / **care_notifications** — kolejka opieki nad ofertą, SLA, powiadomienia
- **document_shares** — udostępnianie dokumentów (oferty/zamówienia) między użytkownikami (`GET/POST /api/shares`, batch `POST /api/shares/revoke`, `DELETE /api/shares/:id`)
- **idempotency_keys** — klucze idempotentności API (`@@id(userId, endpoint, key)`, `idx_idempotency_expires`)
- **doc_locks** — twarda blokada edycji 1 dokument = 1 użytkownik (TTL 180 s + heartbeat 60 s, `POST/GET /api/locks`, 423 przy cudzej świeżej blokadzie)

- **Indeksy telemetrii**: `idx_logs_well` (wellId) i `idx_logs_source_well` (solverSource, wellId)
  na `ai_telemetry_logs` — tworzone przez kanoniczne migracje PostgreSQL, nie przez startup.

Szczegóły: [DATABASE.md](DATABASE.md). Mapa modułów SPA i zarejestrowanych grup API: [`architecture/runtime-and-module-map.md`](architecture/runtime-and-module-map.md). Potwierdzone przepływy danych: [`architecture/data-flows.md`](architecture/data-flows.md).

---

## Bezpieczeństwo

- **Helmet** — zabezpiecza nagłówki HTTP (CSP, HSTS, XSS)
- **Auth** — session token (32-bajtowy hex, HttpOnly cookie, 7 dni ważności)
- **Rate limiting** — ograniczenie liczby żądań per IP (in-memory)
- **Bcrypt** — haszowanie haseł (10 rund)
- **Zod** — walidacja wszystkich danych wejściowych
- **HTTPS redirect** — w produkcji
- **Sentry** — monitoring błędów (opcjonalny)

Szczegóły: [SECURITY.md](SECURITY.md)

---

## Struktura katalogów (szczegółowa)

```
Oferty_PV/
├── server.ts                        # Główny plik aplikacji
├── package.json                     # Zależności i skrypty
├── tsconfig.json                    # TypeScript backend
├── jest.config.ts                   # Jest config
├── commitlint.config.js             # Conventional commits
│
├── src/                             # Backend
│   ├── app.ts                      # Konfiguracja Express
│   ├── initDatabase.ts             # Helper backfill bez wykonywania DDL
│   ├── prismaClient.ts             # Klient Prisma (singleton)
│   ├── helpers.ts                  # Pomocnicze funkcje
│   ├── version.ts                  # Wersja aplikacji
│   ├── swagger.ts                  # Konfiguracja Swagger/OpenAPI
│   ├── db.ts                       # Re-eksporty db (kompatybilność)
│   ├── config/                     # Konfiguracja
│   │   └── mlConstants.ts          # Stałe ML
│   ├── middleware/
│   │   ├── auth.ts                 # Autoryzacja + sesje
│   │   ├── security.ts             # Nagłówki bezpieczeństwa
│   │   ├── rateLimiter.ts          # Rate limiting
│   │   ├── rateLimiters.ts         # Konfiguracja limiterów (API/LOGIN/WRITE/PRICELIST/EXPORT/TELEMETRY_WRITE/READ)
│   │   ├── writeLock.ts            # Modułowy lock zapisu (createModuleLock, per-klucz, 30 s)
│   │   ├── csrf.ts                 # Same-origin dla mutacji (I-010)
│   │   ├── aiMlGuard.ts            # Bramka AI/ML (fail-closed)
│   │   ├── errorHandler.ts         # Globalna obsługa błędów
│   │   └── requestLogger.ts        # Logowanie żądań HTTP
│   ├── routes/
│   │   ├── auth.ts                 # Endpointy auth
│   │   ├── users.ts                # Zarządzanie użytkownikami
│   │   ├── productsV2.ts           # Produkty rury
│   │   ├── productsStudnieV2.ts    # Produkty studnie
│   │   ├── clients/                # Klienci (index.ts, contacts.ts)
│   │   ├── offers/
│   │   │   ├── index.ts            # Router główny ofert
│   │   │   ├── crud.ts             # CRUD (dispatcher)
│   │   │   ├── ruryCrud.ts         # Oferty rur
│   │   │   ├── studnieCrud.ts      # Oferty studni
│   │   │   ├── exports.ts          # Eksport PDF/DOCX
│   │   │   └── search.ts           # Wyszukiwanie ofert
│   │   ├── orders/
│   │   │   ├── index.ts            # Router główny zamówień
│   │   │   ├── ruryOrders.ts       # Zamówienia rur
│   │   │   ├── ruryOrders.crud.ts  # CRUD zamówień rur
│   │   │   ├── ruryOrders.export.ts# Eksport zamówień rur
│   │   │   ├── studnieOrders.ts    # Zamówienia studni
│   │   │   ├── studnieOrders.crud.ts# CRUD zamówień studni
│   │   │   ├── studnieOrders.export.ts# Eksport zamówień studni
│   │   │   ├── numbering.ts        # Numeracja zamówień
│   │   │   ├── production.ts       # Zamówienia produkcyjne
│   │   │   └── productionSearch.ts # Wyszukiwanie produkcji
│   │   ├── audit.ts                # Logi audytowe
│   │   ├── settings.ts             # Ustawienia
│   │   ├── exportCombined.ts       # Łączny eksport PDF/DOCX
│   │   ├── telemetry.ts            # Telemetria AI
│   │   ├── telemetryAi.ts          # Endpointy AI
│   │   ├── telemetryAiMl.ts        # Pipeline ML
│   │   ├── telemetryAiDashboard.ts # Dashboard AI
│   │   ├── featureFlags.ts         # Feature flags
│   │   ├── precoPricingV2.ts       # Cenniki Preco
│   │   ├── pricelistVersions.ts    # Wersje cenników (admin, lock per typ)
│   │   ├── care.ts                 # Opieka nad ofertą (SLA, przypomnienia)
│   │   ├── drafts.ts               # Szkice dokumentów (If-Match)
│   │   ├── locks.ts                # Blokady dokumentów
│   │   ├── healthPdf.ts            # Diagnostyka PDF (Chromium)
│   │   ├── aiTransfer.ts           # Import/eksport modeli AI
│   │   ├── userPreferences.ts      # Preferencje użytkownika
│   │   ├── shares.ts               # Udostępnianie dokumentów (GET/POST/revoke/DELETE)
│   │   └── admin.ts                # Panel admina (FTS status/rebuild, /api/admin, admin only)
│   ├── services/
│   │   ├── auditService.ts         # Usługa audytu
│   │   ├── auditPayload.ts         # Budowa payloadu audytu
│   │   ├── careService.ts          # Opieka nad ofertą (SLA, kolejka)
│   │   ├── combinedExport.ts       # Łączny eksport (PDF/DOCX)
│   │   ├── pdfGenerator.ts         # Generowanie PDF (legacy wrapper)
│   │   ├── precoPricing.ts         # Cenniki Preco
│   │   ├── pricelistVersionService.ts # Wersje cennika (lifecycle, publikacja)
│   │   ├── ruryTransport.ts        # Transport rur
│   │   ├── seedExporter.ts         # Eksport cenników do seed JSON
│   │   ├── sessionAdmin.ts         # Sesje administracyjne
│   │   ├── docx/                   # Generowanie DOCX (rury/studnie + helpers)
│   │   ├── drafts/                 # Szkice dokumentów
│   │   ├── orders/                 # Logika zamówień
│   │   ├── pdf/                    # Karty budowy PDF (pdfEngine, kartaBudowy, ruryHtml, studnieHtml)
│   │   ├── pricelist/              # Cenniki: bootstrap, lifecycle, liveProjection, validation
│   │   ├── telemetry/              # Telemetria AI (telemetryService + learning/*)
│   │   └── ml/                     # Pipeline ML (TrainingPipeline, FeatureExtractor, AcceptanceModel, ModelRegistry)
│   ├── utils/
│   │   ├── cronService.ts          # Serwis cron
│   │   ├── postgresOfferSearchIndexes.ts # Diagnostyka indeksów GIN PostgreSQL
│   │   ├── logger.ts               # Logger
│   │   ├── ownership.ts            # Weryfikacja własności (canReadDoc/canWriteDoc)
│   │   ├── productionOrderGuard.ts # Guard PZ (blokada usuwania z przypisanymi zleceniami)
│   │   ├── productionSearchUtils.ts# Narzędzia wyszukiwania produkcji
│   │   ├── roleFilter.ts           # Filtr roli
│   │   ├── searchCache.ts          # Cache wyszukiwania
│   │   └── searchUtils.ts          # Narzędzia wyszukiwania PostgreSQL + cache
│   ├── validators/
│   │   ├── authSchema.ts           # Walidacja auth
│   │   ├── offerSchemas.ts         # Walidacja ofert
│   │   ├── orderSchemas.ts         # Walidacja zamówień
│   │   ├── productSchemas.ts       # Walidacja produktów
│   │   └── telemetrySchemas.ts     # Walidacja telemetrii
│   └── types/                      # Typy TypeScript
│
├── public/                          # Frontend (Vanilla JS)
│   ├── index.html                   # Dashboard (Pulpit)
│   ├── app.html                     # Shell SPA (router hash #/moduł, osadza iframe)
│   ├── rury.html                    # Moduł rur (iframe)
│   ├── studnie.html                 # Moduł studni (iframe, Excel modal)
│   ├── kartoteka.html               # Kartoteka ofert i zamówień
│   ├── zlecenia.html                # Zlecenia produkcyjne (PZ)
│   ├── favicon.ico                  # Ikona
│   ├── js/                          # Skrypty JS
│   ├── css/                         # 15 arkuszy źródłowych (style.base/cards/responsive/utilities + index/rury/studnie/zlecenia/spa/inter/printModal/cennik/pricelist-panel + studnie/modal, studnie/offer); public/css/min/ to build
│   ├── images/                      # logo-sok.svg, letterhead-*.png, b-mark.png, ce-mark.png
│   ├── licenses/                    # Teksty licencji zasobów vendored (Apache-2.0, OFL, Lucide)
│   ├── partials/                    # Partiale HTML (header, rury/*, studnie/*) — partialLoader
│   └── templates/                   # 5 szablonów: ofertaRury/Studnie, kartaBudowy, zlecenie, etykieta
│
├── prisma/                          # Prisma
│   ├── schema.prisma                # Definicja schematu
│   ├── seed.ts                      # Seed danych początkowych (admin, modele AI, ustawienia)
│   └── migrations-postgresql/       # Kanoniczna historia migracji PostgreSQL
│
├── data/                            # Pliki aplikacji; PostgreSQL działa jako osobny serwer
│   ├── backups/                     # Archiwa PostgreSQL pg_dump custom
│   ├── seed_rury.json               # Seed produktów (rury)
│   ├── seed_studnie.json            # Seed produktów (studnie)
│   └── seed_preco.json              # Seed cenników Preco
│
├── scripts/                         # Skrypty narzędziowe
│   ├── backup.ts                    # Backup PostgreSQL przez pg_dump
│   ├── restore-db.js                # Restore przez pg_restore do jawnego celu
│   ├── check-db.js                  # Weryfikacja połączenia i katalogu PostgreSQL
│   ├── check-version.mjs            # Spójność wersji (VERSION ↔ package.json ↔ CHANGELOG ↔ *.bat ↔ HTML ?v= ↔ docs)
│   ├── check-appname.cjs            # Nazwa aplikacji (pre-push, APP_NAME SSoT)
│   ├── check-global-collisions.mjs  # Kolizje globali window.*
│   ├── check-pricelist-health.ts    # Dzienny check "dokładnie 1 aktywna wersja na typ"
│   ├── prices-verify.ts             # Bramka integralności seeda i wersji ACTIVE
│   ├── backfill-pricelist-v1.ts     # Awaryjny/ręczny bootstrap v1 APPROVED z seeda
│   ├── auto-cache-bust.mjs          # Cache-bust ?v= w HTML przy release
│   ├── auto-docs-version.mjs        # Wersje w README/docs przy release
│   ├── auto-bat-version.mjs         # Wersje w *.bat przy release
│   ├── bump-version.mjs             # Podbicie wersji (patch/minor/major)
│   ├── bundle-scripts.mjs           # Bundling JS studnie/rury (esbuild)
│   ├── minify-css.mjs               # Minifikacja CSS (prestart)
│   ├── copy-prisma-client.mjs       # Kopiowanie generated/prisma-postgres → dist/generated
│   ├── encoding-integrity.js        # Kodowanie UTF-8 + mojibake (staged/pre-push/CI)
│   ├── skill-cli.mjs                # CLI skilli (build-cost, stats, capabilities)
│   ├── export-settings-to-seed.mjs  # Eksport cenników z wersji DB do data/seed_*.json
│   ├── deploy-core.cjs              # Rdzeń deploy (testowalny, kroki per target)
│   ├── deploy.mjs / rollback.mjs    # Deploy/rollback produkcji (backup + migracje + smoke check)
│   ├── post-deploy-check.mjs        # Smoke check /health po deploy
│   ├── generate-licenses.mjs        # Generowanie THIRD-PARTY-NOTICES.md
│   ├── benchmark.mjs                # Benchmark
│   └── excel-validator.py           # Walidacja Excel (pre-commit, wymaga Python 3.10+)
│
├── tests/                           # Testy (Jest + Playwright)
│   ├── auth.test.ts
│   ├── offers.crud.test.ts
│   ├── products.test.ts
│   ├── sales/                       # Testy kartoteki (filtry, batch, search)
│   ├── ml/                          # Testy pipeline'u ML
│   ├── studnie/                     # Testy modułu studni (w tym Excel)
│   ├── playwright/                  # Testy Playwright (regresyjne)
│   └── ...
│
├── docs/                            # Dokumentacja
│   ├── ARCHITECTURE.md              # Ten dokument
│   ├── DELETION_LOG.md              # Log usuniętego kodu
│   ├── instalacja-przenoszenie-systemu.md  # Instalacja + ops (VPS/Docker)
│   └── ...
│
├── .github/workflows/               # CI/CD
│   ├── ci.yml                       # Główny pipeline
│   ├── codeql.yml                   # CodeQL Security
│   └── release.yml                  # Release automation
│
├── Dockerfile                       # Obraz Docker
├── docker-compose.yml               # Docker Compose
└── .env.example                     # Zmienne środowiskowe
```

---

## Konwencja nazw modułów (stan faktyczny)

Repozytorium stosuje opisowe nazwy odpowiadające odpowiedzialności modułu.
Konwencja jest wskazówką, nie absolutną regułą — istnieją świadome wyjątki
(poniżej, zwłaszcza `src/utils/`).

### `Crud`

Operacje create/read/update/delete oraz komunikacja z odpowiednimi
endpointami/danymi. Przykłady: `offerCrud.js`, `orderCrud.js`,
`wellTransitionsCrud.js`, `pricelistProductCrud.js`.

### `Manager`

Orkiestracja, stan, lifecycle albo koordynacja kilku operacji/modułów.
Przykłady: `offerManager.js` (koordynuje renderowanie i zapis oferty),
`wellManager.js`, `pricelistManager.js`, `excelConfigManager.js`.

### `Helpers`

Małe funkcje pomocnicze bez samodzielnej odpowiedzialności domenowej.
Przykłady: `offerHelpers.js`, `excelHelpers.js`, `orderCrudHelpers.js`.

### `Service`

Usługi współdzielone/infrastrukturalne o wyraźnej odpowiedzialności usługowej.
Przykłady: `StorageService.js`, `lockService.js`, `shareService.js`,
`cronService.ts`.

Uwaga: nie obowiązuje zasada „każdy plik używający Prisma musi być Service”.
Część infrastruktury świadomie pozostaje w `src/utils/` (sekcja poniżej).

## `src/utils/` — ustalony stan (audit 2026-10)

Następujące moduły pozostają świadomie w `src/utils/`:

```text
ownership.ts
telemetryOwnership.ts
docLocks.ts
postgresOfferSearchIndexes.ts
cronService.ts
productionOrderGuard.ts
idempotency.ts
```

Powody:

- istniejący graf zależności (DAG) jest poprawny i jednokierunkowy
  (`services → utils`, brak cykli),
- nazwy odpowiadają rzeczywistym odpowiedzialnościom (library/infra,
  nie klasyczne singleton services),
- przeniesienie powodowałoby niepotrzebny import churn i ryzyko,
  szczególnie dla autoryzacji, blokad (`doc_locks`) oraz
  idempotentności (exactly-once),
- `cronService.ts` jest potencjalnym kandydatem do porządkowego przeniesienia
  (`src/services/scheduler/`, priorytet P2), ale obecnie pozostaje bez zmian.

## Frontend — świadomy podział domen

Katalogi `public/js/rury/` i `public/js/studnie/` są świadomie rozdzielonymi
domenami. Identyczne lub podobne nazwy plików pomiędzy nimi nie oznaczają
automatycznie powielenia — scalanie wymaga dowodu (porównania implementacji).

W szczególności nie należy scalać bez dowodu:

```text
orderCrud
offerRendering
orderKartaBudowy
orderPrzejscia
offerNotesGenerator
```

Audit wykazał, że różnice wynikają z innych payloadów API, innych modeli
danych, innego DOM, innego zakresu stanu oraz logiki specyficznej dla domeny.

### `offerNotesGenerator` — stan ustalony

```text
public/js/shared/offerNotesGenerator.js   — wspólny rdzeń (fabryka + markery)
public/js/rury/offerNotesGenerator.js      — adapter domeny rur (2 providery)
public/js/studnie/offerNotesGenerator.js   — logika providerów domeny studni
```

`shared/` zawiera wspólny core (fabrykę generatora notatek oraz odcinanie
bloku generowanego), a `rury/` i `studnie/` zawierają adaptery i logikę
providerów dla swoich domen. Właściwe częściowe wydzielenie wspólnego rdzenia
zostało już wykonane (TASK-045) — dalsze scalanie nie jest obecnie uzasadnione.

## Moduły compatibility / graniczne

### `public/js/studnie/wellActions.js`

Aktywny moduł domenowy (nie stub), odpowiedzialny m.in. za odświeżanie modala
zleceń i stanu. Używany przez wiele modułów domeny studni
(`actively used by multiple well-domain modules`).

## Konfiguracja AI / źródła zasad (SSoT)

```text
AGENTS.md
    ↓
docs/agents/*
```

`AGENTS.md` wraz z `docs/agents/*` jest głównym źródłem zasad repozytorium.
`CLAUDE.md` może zawierać instrukcje specyficzne dla danego agenta/środowiska
i nie należy traktować go automatycznie jako drugiego równorzędnego źródła
zasad. Pomiędzy dokumentami istnieją rozbieżności wymagające świadomego
utrzymania — `CLAUDE.md` nie jest usuwany ani scalany w ramach tej zmiany.
Katalogi `.hermes/` i `.opencode/` pozostają bez zmian.

---

## Deploy

### Docker

```bash
docker compose up --build
```

### VPS

1. Zainstaluj Node.js >= 22.13
2. `npm ci && npm run build` (`build` zawiera `copy-prisma-client.mjs` — kopię `generated/prisma-postgres` → `dist/generated`; ręczne kopiowanie tylko jako fallback po surowym `tsc`)
3. Uruchom `node dist/server.js` (lub przez PM2)

Szczegóły: [DEPLOYMENT.md](DEPLOYMENT.md)

---

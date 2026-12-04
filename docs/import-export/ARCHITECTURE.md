# Architektura — Import/Eksport ofert

## Cel

Dwie funkcje w kartotece ofert:

1. **Import/Eksport XLSX** — transfer danych do/z zewnętrznych systemów (format kolumnowy)
2. **Eksport/Import JSON 1:1** — przenoszenie pełnej oferty + zamówień między urządzeniami

## Feature flag

Funkcja jest kontrolowana przez wpis w tabeli `settings`:

- Klucz: `feature_import_export_enabled`
- Wartość: `'1'` (włączone) / `'0'` (wyłączone)
- Endpoint: `GET /api/feature-flags` → `{ import_export_enabled: bool }`
- Domyślnie: włączone po migracji

## Struktura plików

```
public/js/import-export/
├── shared/
│   ├── featureFlag.js          # ImportExportFeatureFlag — cache + fetch
│   ├── xlsxImportShared.js     # XlsxImportShared — parse/generate XLSX
│   ├── conflictModal.js        # ConflictModal — skip/overwrite/clone
│   └── jsonOfferTransfer.js    # JsonOfferTransfer — build/parse 1:1 JSON
├── rury/
│   ├── externalImport.js       # RuryExternalImport — XLSX → API
│   ├── externalExportTemplate.js  # RuryExternalExportTemplate — API → XLSX
│   └── transferJson.js         # RuryTransferJson — 1:1 JSON + orders
├── studnie/
│   ├── externalImport.js       # StudnieExternalImport — XLSX → API
│   ├── externalExportTemplate.js  # StudnieExternalExportTemplate — API → XLSX
│   └── transferJson.js         # StudnieTransferJson — 1:1 JSON + orders
└── toolbar.js                  # ImportExportToolbar — UI toolbar w kartotece (window.importExportToolbar)

public/js/kartoteka/
└── kartotekaInit.js            # Inicjalizacja: window.importExportToolbar.init('ie-toolbar-host')

src/routes/
└── featureFlags.ts             # Backend: GET/PUT feature flags + audit

prisma/migrations-postgresql/
└── 0001_initial/migration.sql  # Kanoniczny schemat PostgreSQL
```

## Zależności

- `XLSX` (SheetJS) — wymagany, już istnieje w `public/vendor/xlsx.full.min.js`
- `lucide` — wymagany, już istnieje
- `fetch` — standardowy

## API endpoints

### Nowe

| Metoda | Endpoint                           | Opis                                  |
| ------ | ---------------------------------- | ------------------------------------- |
| GET    | `/api/feature-flags`               | Pobiera flagę `import_export_enabled` |
| PUT    | `/api/feature-flags/import-export` | Admin toggle flagi                    |
| POST   | `/api/feature-flags/audit`         | Logowanie audytu z frontendu          |

### Istniejące (używane)

| Metoda | Endpoint                       | Opis                                     |
| ------ | ------------------------------ | ---------------------------------------- |
| POST   | `/api/offers-rury`             | Tworzenie/aktualizacja oferty rur        |
| POST   | `/api/offers-rury/studnie`     | Tworzenie/aktualizacja oferty studni     |
| GET    | `/api/offers-rury/:id`         | Pobranie pojedynczej oferty rur          |
| GET    | `/api/offers-rury/studnie/:id` | Pobranie pojedynczej oferty studni       |
| PUT    | `/api/orders-rury`             | Tworzenie/aktualizacja zamówienia rur    |
| PUT    | `/api/orders-studnie`          | Tworzenie/aktualizacja zamówienia studni |

## Format XLSX (import zewnętrzny)

Kolumny:

- `NUMER_OFERTY` (wymagany) — identyfikator oferty
- `NR_STUDNI` (opcjonalny) — dla studni: nazwa studni; dla rur: typ PEHD (`PEHD-3MM`, `PEHD-4MM` lub puste)
- `GLEBOKOSC` (opcjonalny) — głębokość (tylko studnie)
- `INDEKS_CZESCI` (wymagany) — kod produktu z cennika
- `ILOSC` (wymagany) — ilość sztuk
- `CENA_JEDNOSTKOWA` (wymagany) — cena jednostkowa
- `WERSJA` (opcjonalny) — wersja oferty
- `RABAT` (opcjonalny) — rabat w % (wartość 0–100); w generowanym XLSX stała liczba 2 miejsca po przecinku
- `SREDNICA` (opcjonalny) — średnica (tylko studnie)
- `ZAKONCZENIE` (opcjonalny) — typ zakończenia (tylko studnie)
- `MAGAZYN` (opcjonalny) — kod magazynu **per wiersz** (tylko studnie).
  Wiersze dennicy (`dennica/kineta/styczna`) używają kodu magazynu dennicy,
  pozostałe wiersze — kodu magazynu nadbudowy. Słownik kodów: `GET/PUT
/api/settings/magazyn-codes` (edycja na Pulpicie → Konfiguracja Systemu →
  Kody magazynów; domyślnie `WL`/`M0` dla obu części). Nieznany/pusty kod
  w imporcie → `Kluczbork`. Studnia trzyma `magazynDennica`/`magazynNadbudowa`
  z fallbackiem `magazyn` (= nadbudowa).
- `LP` (opcjonalny) — kolejność sortowania

Kolumny specyficzne dla studni (`GLEBOKOSC`, `SREDNICA`, `ZAKONCZENIE`, `MAGAZYN`) pozostają puste w eksporcie rur. Kolumna `NR_STUDNI` ma odmienne znaczenie w zależności od modułu: dla studni to nazwa studni (grupowanie komponentów), dla rur to typ PEHD (wkładka polietylenowa).

Eksporty XLSX zamówień dodają opcjonalną kolumnę numeryczną `ID_PZK`. W eksporcie rur numer powtarza się przy wierszach tej samej pozycji, także przy podziale ceny na segmenty; w eksporcie studni powtarza się przy komponentach danej studni. Wiersze transportu globalnego pozostają bez numeru. Eksporty ofert i wymagane kolumny importu zachowują dotychczasowy schemat. `ID_PZK` z XLSX nie jest źródłem tożsamości przy imporcie — backend nadaje lub zachowuje lokalny numer na podstawie pozycji relacyjnej.

## Format JSON 1:1

```json
{
  "kind": "sok-offer-transfer",
  "schemaVersion": 1,
  "module": "rury",
  "exportedAt": "2026-07-05T12:00:00.000Z",
  "exportedBy": "userId",
  "offer": { ... },
  "orders": [ ... ]
}
```

Import przyjmuje też pliki z historycznym `kind` sprzed rebrandingu (stary prefiks nazwy, format `offer`/`order`); eksport zawsze zapisuje aktualny `kind`.

JSON 1:1 zamówienia przenosi cały obiekt zwrócony przez API, w tym bieżące
numery `ID_PZK` pozycji. Są one informacją o tożsamości w źródłowym systemie,
nie poleceniem ustawienia numeru w systemie docelowym. Backend ignoruje wartość
z pliku: przy imporcie do istniejącego lokalnego nagłówka zachowuje `ID_PZK`
pozycji pewnie dopasowanych po `uid`/`well.id`; pozycjom nowym nadaje świeże
numery. Jeśli import tworzy nowy nagłówek (np. import kopii), wszystkie jego
pozycje otrzymują lokalne numery, nawet gdy JSON zawiera numery z innej bazy.
Niepewne dopasowanie blokuje zapis. Importowana oferta nie otrzymuje `ID_PZK`;
numery są tożsamością pozycji zamówienia. Szczegóły kontraktu i ograniczenia
zakresu liczb opisuje [model zamówień](../ORDER_DATA_MODEL.md).

## Obsługa konfliktów

Przy imporcie oferty o numerze który już istnieje w systemie:

1. **Pomiń** — nie importuj
2. **Nadpisz** — zaktualizuj istniejącą ofertę
3. **Utwórz kopię** — zmień numer na `{numer}-2`

## Auto-detekcja typu dokumentu (bez wyboru radio)

- **Eksport XLSX / JSON**: jedno pole numeru (`toolbar.js:_confirmExportByNumber`).
  Moduł i typ z formatu (`_detectFromNumber`: `OF/` → rury/oferta, `OS/` → studnie/oferta,
  `ZK/` i legacy `/ZR/` → rury/zamówienie, `ZS/` i legacy `/ZS/` → studnie/zamówienie); custom numery po ręcznej edycji
  dają search-all po ofertach i zamówieniach. Kolizja (ten sam numer w kilku miejscach)
  → lista przycisków do wyboru. Import JSON 1:1 nie wymaga zmian — moduł czytany
  z `preview.module` / `preview.kind` pliku.
- **Import XLSX**: moduł per grupa ofert z zawartości (`_detectImportModule`):
  wiersz `TR-RURY` / `TR-STUDNIE` rozstrzyga, potem głosowanie większościowe `INDEKS_CZESCI`
  przeciw `/api/products` + `/api/products-studnie` (cache `_ensureProductIdSets`).
  Remis / obce indeksy → grupa pominięta z wypisanym numerem w raporcie.

## Audyt

Wszystkie akcje logowane do `audit_logs`:

| Akcja       | `action`          | Opis                                     |
| ----------- | ----------------- | ---------------------------------------- |
| Import XLSX | `import.external` | Utworzenie/zaktualizowanie oferty z XLSX |
| Eksport 1:1 | `export.transfer` | Pobranie JSON 1:1                        |
| Import 1:1  | `import.transfer` | Import JSON 1:1 (z innego urządzenia)    |

## CLI import ofert (duże pliki)

Skrypt `scripts/import-offers.ts` (`npm run import:offers -- --file ...`) dla plików
powyżej limitów UI (5 MB / 5 tys. wierszy). Logika biznesowa wyłącznie na serwerze
(sekwencyjny `POST /api/offers-*`, 1 oferta = 1 żądanie, jak frontend); skrypt tylko
parsuje, mapuje i raportuje. Zero nowych zależności (vendored SheetJS 0.20.3, CSV
przez `readline`).

- Format wejścia i kolumny: identyczne jak wyżej. `RABAT` w skali 0–100 (bez `/100`).
  Pusta `SREDNICA` pomija klucz `dn` (serwer wymaga `min(1)` gdy klucz obecny).
- `XLSX > 100 tys.` wierszy → odrzuć z komunikatem (podziel na CSV; SheetJS CE nie
  streamuje). CSV bez limitu wierszy (strumień).
- Błędny wiersz (zła liczba, rabat spoza 0–100) odrzuca grupę z wpisem
  `{sheet, row, col, value, reason}`; `--on-error skip|abort` (domyślnie `skip`).
- Konflikt numeru: `--conflict skip|overwrite|clone` (domyślnie `skip`); klon szuka
  wolnego `{numer}-N`. `Idempotency-Key: cli-<sha256>` per oferta — retry nie dubluje.
- Checkpoint `<plik>.import-checkpoint.json` + `--resume-from`; SIGINT kończy bieżący
  POST i zapisuje checkpoint (exit 130). Raport JSON `--report-out`.
- Exit: `0` ok/skip, `1` błędy rekordów, `2` błąd wejścia, `3` błąd serwera, `130` SIGINT.

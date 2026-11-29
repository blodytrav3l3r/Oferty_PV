# Wersjonowanie — Semantic Versioning

Projekt **S.O.K. — System Ofert i Kalkulacji** używa **Semantic Versioning 2.0.0**.

## Format

```
major.minor.patch (np. 1.0.0)
```

## Zasady

| Zmiana                                          | Podbicie | Przykład          |
| ----------------------------------------------- | -------- | ----------------- |
| Naprawa błędu (fix)                             | patch    | `1.0.0` → `1.0.1` |
| Nowa funkcja (feat)                             | minor    | `1.0.0` → `1.1.0` |
| Zmiana łamiąca kompatybilność (BREAKING CHANGE) | major    | `1.0.0` → `2.0.0` |

## Jedno źródło wersji

Wersja jest przechowywana w pliku `VERSION` w katalogu głównym projektu. Stamtąd jest odczytywana przez:

- `package.json` i `package-lock.json` — muszą zgadzać się z `VERSION`
- `CHANGELOG.md` — nagłówki wersji (generuje `standard-version`)
- `GET /api/version` — endpoint API (`{ version, name, node }`)
- `GET /health` — health check (`{ status, version, ... }`)
- `public/js/versionDisplay.js` — wyświetlana w UI (toolbar aplikacji)
- `scripts/auto-cache-bust.mjs` — synchronizuje `?v=` w plikach HTML (`public/*.html`, `public/templates/*.html`) podczas release
- `scripts/auto-docs-version.mjs` — synchronizuje markery w aktywnym `README.md` i `docs/*.md` oraz przykładowy JSON `"version"`/`"dbVersion"` w `docs/API.md`; raport historyczny `docs/AUDIT.md` i katalogi historii są pomijane
- `scripts/auto-bat-version.mjs` — synchronizuje `APP_VERSION` w `.bat` (lista w `scripts/bat-files.mjs`, 14 plików)

Spójność wszystkich źródeł weryfikuje `npm run version:check` (detale i pełna lista miejsc: [RELEASE_PROCESS.md](RELEASE_PROCESS.md)).

## Automatyzacja

Kanoniczna ścieżka wydania: `npm run release` (`standard-version` dobiera typ
bumpu z Conventional Commits). `release:patch`, `release:minor` i `release:major`
wymuszają typ; pełny proces opisuje [RELEASE_PROCESS.md](RELEASE_PROCESS.md).

```bash
npm run release          # semver z commitów
npm run release:patch    # wymuś patch
npm run release:minor    # wymuś minor
npm run release:major    # wymuś major
```

Bump jest atomowy i sam propaguje numer (`npm run version:propagate`):

1. `VERSION` + `package.json`
2. `?v=` w HTML (`public/*.html`, `public/templates/*.html`)
3. markery `**Wersja:**` / `**Wersja dokumentacji:**` / `> Wersja:` / `"version"` / `"dbVersion"` / `?v=` w `README.md` i aktywnych `docs/*.md`
4. `APP_VERSION` w plikach `.bat`
5. `package-lock.json`

Changelog generuje `standard-version` na podstawie Conventional Commits. `npm run
version:check` sprawdza bieżące markery wersji, lecz zachowuje numery w
historycznym `docs/AUDIT.md`, katalogach audytów/ADR/planów/baseline/przykładów.
Ten sam `version:propagate` uruchamia się w hooku `postbump` razem z `git add -u`,
żeby aktywne pliki propagacji trafiły do commita release.

Numer wersji w dokumentacji: w runbookach i komendach deployu pisz `vX.Y.Z` (placeholder), nigdy konkretnego numeru — `version:check` zgłasza zaszyty numer w `deploy.mjs` / `git checkout v…` / `git tag -a v…` jako błąd.

## Schemat bazy danych

Docelowa historia schematu PostgreSQL jest zarządzana przez wersjonowane
migracje Prisma w `prisma/migrations-postgresql/`; wdrożeniowa komenda to
`npx prisma migrate deploy`, a `db push` nie jest wspieraną ścieżką. SQLite
`PRAGMA user_version` nie jest mechanizmem wersjonowania docelowej bazy i
pozostaje wyłącznie historycznym szczegółem starszej instalacji. Pole
`dbVersion` raportowane przez endpoint administracyjny odzwierciedla wersję
aplikacji, nie numer migracji PostgreSQL. Runtime i aktywne testy korzystają z
PostgreSQL 18; historia migracji jest niezależna od wersji aplikacji. Status
wdrożeń i zakres walidacji opisuje [DEPLOYMENT.md](DEPLOYMENT.md).

# Proces wydawniczy (Release Process)

**Wersja:** 1.68.7<br>
**Ostatnia aktualizacja:** 2026-12-06 — sprawdzono bieżący tag oraz rozdzielono release aplikacji od wdrożenia serwera.

Marker `Wersja` jest automatycznie synchronizowany z bieżącą wersją projektu i
nie oznacza daty weryfikacji treści.

Projekt używa **jednej gałęzi `main`** — brak gałęzi `develop`, `release/*`, `hotfix/*`.

## Krok po kroku

### 1. Przygotowanie

```bash
git checkout main
git pull
# Upewnij się, że wszystkie zmiany są zakomitowane
```

### 2. Uruchomienie release

```bash
npm run release:patch  # Małe poprawki (bug fixy)
npm run release:minor  # Nowe funkcje (zgodne wstecz)
npm run release:major  # Zmiany przełamujące kompatybilność
```

`npm run release` dobiera typ bumpu na podstawie Conventional Commits. Komendy
`release:patch`, `release:minor` i `release:major` wymuszają wskazany typ.

To wykonuje:

- Podbicie wersji w `VERSION`, `package.json` i `package-lock.json` (lista plików
  z `bumpFiles` w `.versionrc.json`; `VERSION` aktualizowany przez
  `scripts/version-updater.mjs`)
- Aktualizację `CHANGELOG.md` (plik wskazany jako `infile`)
- Hook `postbump` (klucz `standard-version.scripts.postbump` w `package.json`;
  `.versionrc.json` trzyma tylko `bumpFiles`/`infile`/`tagPrefix`) uruchamia
  `npm run version:propagate && git add -u`, czyli **trzy skrypty i odświeżenie lockfile**:
    - `scripts/auto-cache-bust.mjs` — podmienia `?v=` we wszystkich plikach HTML
      (w tym `public/templates/*.html`) na nową wersję
    - `scripts/auto-docs-version.mjs` — aktualizuje wersję w dokumentacji
      `README.md` + aktywne `docs/*.md` (`**Wersja:**`, `**Wersja projektu:**`,
      `**Wersja dokumentacji:**`, `**Wersja aplikacji:**`, `> Wersja:`) oraz przykłady JSON
      `"version"`/`"dbVersion"` w `docs/API.md`; pomija `docs/AUDIT.md`
      oraz katalogi historii (`plans`, `audits`, `adr`, `baseline`, `examples`)
    - `scripts/auto-bat-version.mjs` — aktualizuje wersję w skryptach `.bat`
      (lista w `scripts/bat-files.mjs`, 15 plików)

    Hook kończy się `git add -u`. Bez tego etapu commit `--commit-all` obejmował
    tylko `bumpFiles` + `CHANGELOG.md`, a pliki propagacji zostawały w worktree już
    po commicie i tagu (tag wskazywał stan bez `?v=`, docs i `.bat`).

- Commita `chore(release): X.Y.Z` (release commituje wszystkie zmiany — flaga `--commit-all`)
- Tag `vX.Y.Z`

**Pełna lista miejsc z numerem wersji** (weryfikacja `npm run version:check`):

1. `VERSION` (root) — źródło prawdy
2. `package.json` / `package-lock.json` → `version`
3. `CHANGELOG.md` (nagłówki)
4. `public/*.html` + `public/templates/*.html` → `?v=X.Y.Z`
5. `*.bat` (lista w `scripts/bat-files.mjs`, 15 plików) → `APP_VERSION`
6. `README.md` + aktywne `docs/*.md` → `**Wersja:**` / `**Wersja projektu:**` / `**Wersja dokumentacji:**` / `**Wersja aplikacji:**` / `> Wersja:`; `docs/AUDIT.md` i katalogi audytów zachowują checkpointy
7. `docs/API.md` przykłady JSON → `"version"` / `"dbVersion"`

### 3. Weryfikacja

```bash
npm run validate  # lint + typecheck + test
```

### 4. Push z tagami

```bash
git push --follow-tags  # tylko po osobnym GO dla dokładnego remote/branch
```

Push taga automatycznie uruchamia workflow `.github/workflows/release.yml`, który:

- Uruchamia typecheck (`npm run typecheck`) i testy (`npm run test:quick`)
- Generuje GitHub Release z automatycznie wygenerowanymi notatkami (`generate_release_notes: true`)

## Wdrożenie produkcyjne

Publikacja taga nie jest sama w sobie wdrożeniem na serwer. Aktualizację
self-hosted Linux + Docker wykonuje administrator osobno przez
`npm run deploy -- docker <zatwierdzony-tag>`. Skrypt robi backup głównej bazy,
migracje i smoke; standardowy backup nie obejmuje lokalnej bazy alokatora
ID_PZK. Szczegóły: [DEPLOYMENT.md](DEPLOYMENT.md) i
[DEPLOY_UPDATE.md](DEPLOY_UPDATE.md). `npm run rollback` jest obecnie
zablokowane fail-closed; po wdrożeniu stosuj naprawę do przodu.

## Zasady

- **Nigdy nie taguj ani nie zmieniaj wersji ręcznie** — wszystko obsługuje `standard-version`
- `VERSION`, `package.json` i `package-lock.json` muszą być zgodne (automatycznie po release)
- Po zmianie wersji zrestartuj serwer (`npm run dev:backend` lub `npm start` w produkcji)
- Release dopiero gdy zmiany są gotowe do produkcji
- **Cache-bust assetów** (`?v=` w HTML, w tym `public/templates/*.html`) jest automatycznie synchronizowany z `VERSION` podczas release (hook `postbump` w `scripts/auto-cache-bust.mjs`). Nie zmieniamy ręcznie parametrów `?v=` w plikach HTML.
- **Pre-push validation**: hook `.husky/pre-push` sprawdza wersję, kodowanie, nazwę, licencje, kolizje, ratchet, cenniki, lint i typecheck. Hook nie uruchamia testów; wymagane bramki testowe wykonaj osobno.
- **`--commit-all`**: skrypt `release` używa tej opcji. Obejmuje zmienione pliki
  śledzone przez Git i pliki staged; sam nie dodaje plików nieśledzonych. Przed
  release usuń ze staged i working tree wszystkie niepowiązane zmiany.
- **Hooki**: nie pomijaj ich. W razie błędu ustal przyczynę, popraw ją i ponów kontrolę.

## Release — podgląd (dry run)

```bash
npm run release:dry
```

Pokazuje zmiany w changelogu bez zapisywania.

## Sprawdzenie spójności wersji

```bash
npm run version:check
```

## Hotfix

W sytuacji awaryjnej (na `main`):

```bash
git checkout main
# Naprawa błędu
npm run release:patch
# Push dopiero po osobnym GO wskazującym dokładny remote/branch.
```

# S.O.K. — System Ofert i Kalkulacji — Instrukcje dla Agenta AI (v2)

Uniwersalny zestaw reguł dla każdego modelu AI (OpenCode, DeepSeek, Claude, Cursor itp.).
Szczegóły domenowe w `docs/agents/` (routing poniżej) — ten plik to mapa i twarde bramy.

## Bramy jakości według etapu

- Przed commitem: `npm run version:check`, testy dotyczące zmienionego zachowania oraz kontrole z hooka `pre-commit`. Pełne `npm run validate` nie jest rutynowym wymogiem każdego commita.
- Zmiana logiki → test regresyjny w tym samym commicie (dobór testów: `docs/agents/testing.md`).
- Formatowanie: `lint-staged` formatuje zmienione pliki. Nie uruchamiaj `npm run format` na całym repozytorium dla małej zmiany.
- Przed pushem: hook `pre-push` uruchamia szybkie kontrole, lint i typecheck. Pełne testy wykonuje CI dla PR i pushu na `main`; standardowo scalaj PR dopiero po zielonym CI.
- `npm run validate` uruchamiaj dla zmian przekrojowych/wysokiego ryzyka, diagnostyki przed wydaniem oraz gdy wymaga tego plan lub release. Szczegóły: `docs/agents/testing.md` i `docs/agents/release.md`.
- Commity wyłącznie przez `node scripts/commit.mjs "typ(scope): opis"` (polskie znaki, reguły commitlint).
- Kodowanie UTF-8 bez BOM (`.bat` ASCII-only); przy ERROR: `npm run encoding:fix`.
- Inwarianty: `docs/SYSTEM_INVARIANTS.md` (I-001–I-016) — przeczytaj przed zmianą logiki biznesowej; zmiana inwariantu tylko za jawną decyzją.
- Ceny: każda kwota PLN przechodzi przez `roundMoney` (2 miejsca, half-up) — FE `public/js/shared/formatters.js`, BE `src/utils/money.ts`; reguły i checklist: `docs/MONEY_ROUNDING.md`.

## Source of Truth Protocol (nadrzędne, EVIDENCE-FIRST)

Repozytorium jest jedynym źródłem prawdy o stanie projektu. Poprzedni audyt, plan,
komentarz, pamięć agenta i założenie użytkownika to hipoteza startowa, nie fakt.

- Zasada: `CLAIM → EVIDENCE → VERIFY → ACT`. Nigdy: `CLAIM → ASSUME → ACT`.
- Łańcuch: `NIE WIEM → SPRAWDZAM → MAM DOWÓD → DZIAŁAM → ZMIENIŁEM → TESTUJĘ → DIFF → COMMIT`.
- Twierdzenie o stanie kodu potwierdzaj w: working tree, kodzie, konfiguracji, testach,
  historii Git, wynikach wykonywalnych komend.

Hierarchia źródeł prawdy (przy konflikcie wyższe wygrywa): kod i konfiguracja → testy
i ich wyniki → Git HEAD → artefakty build/CI → dokumentacja → ADR i inwarianty →
plany/TODO → raporty audytów → wcześniejsze rozmowy → założenia agenta.

Klasyfikacja twierdzeń: `FACT` (kod/test/konfig/runtime) / `INFERENCE` (wniosek z faktów) /
`HYPOTHESIS` (do weryfikacji) / `UNVERIFIED` (źródło zewnętrzne, niepotwierdzone).
`HYPOTHESIS` i `UNVERIFIED` nigdy jako `FACT`.

Twarde reguły dowodowe, Evidence Ledger i szablon checkpointu: `docs/agents/evidence.md`.

## Mapa architektury

- **Backend**: TypeScript + Express + Prisma; PostgreSQL 18 jest jedynym wspieranym silnikiem (`server.ts`, `src/`, `scripts/`, `tests/`). Warstwy: routes → validators → services → Prisma. Monolit celowy. Runtime, narzędzia operacyjne, CI, instalatory Windows/Linux i aktywne testy korzystają z PostgreSQL. Produkcyjny wariant Linux uruchamia aplikację i PostgreSQL lokalnie przez Docker Compose; alokator ID_PZK jest osobną bazą logiczną tego samego klastra. Świeża instalacja importuje zatwierdzone aktywne cenniki z `data/pricelists/active-pricelists.json`. Pełne `npm run validate` przeszło 2026-12-06 na commicie `93c018f2`; nie potwierdza to instalacji ani wdrożenia na produkcyjnym hoście. Szczegóły: `docs/DEPLOYMENT.md` i `docs/DEPLOY_UPDATE.md`.
- **Frontend**: Vanilla JS SPA (`app.html` + iframe modułów `studnie.html`/`rury.html`), kod w `public/js/` (nie kompilowany przez `tsc`, sprawdzany przez ESLint + `typecheck:frontend`).
- **Decyzje (ADR)**: `docs/adr/` — standard PostgreSQL opisuje `docs/DATABASE.md`. Pozostałe: ADR-002 Vanilla SPA, ADR-004 Express+Prisma, ADR-005 Express jedynym serwerem, ADR-006 HTTPS/reverse proxy, ADR-007 cenniki, ADR-008 modularyzacja frontendu, ADR-009 mapa produktów studni, ADR-014 iframe boundary, ADR-016 SLA per zespół, ADR-017 awaryjny HTTP w LAN za VPN (pełna lista: `docs/adr/`).
- **Legacy surface (nie powiększaj)**: bieżące liczby i komendy pomiarowe: `docs/agents/metrics.md`. Zasada: NEW globals/inline/inline-styles = 0; nowy kod ESM + `addEventListener`. Excel to protected zone.
- **Zakazane kierunki** (decyzje, nie zaległości): React, mikroserwisy, Redis, BullMQ/Kafka, Pact, OpenTelemetry, pełna normalizacja JSON, masowe przepisywanie legacy. PostgreSQL nie jest kierunkiem zakazanym: jest jedynym docelowym backendem danych.

## Filozofia pracy (skrót)

- Read-first: grep/read przed pisaniem; nie reimplementuj helperów z sąsiedztwa (najpierw SSoT: `getSortedRuryItems`, `ownership.ts`, `versionWrite.ts`, `snapshots.ts`).
- **Zgoda na działania**: stosuj `docs/AUTONOMY_CONTRACT.md` (poziomy 🟢/🟡/🔴, zakres zgody, commit i push). Dla pushu zawsze podaj dokładny cel `remote/branch` i poczekaj na osobny GO.
- Niepewność co do wymagań lub brak informacji → zadaj konkretne pytanie przed zależną zmianą; wskaż, czego brakuje i jak odpowiedź wpłynie na zachowanie aplikacji. Nie rozszerzaj samodzielnie zakresu polecenia.
- Zmiana poza zakresem, usunięcie lub zastąpienie istniejącej funkcji wymaga wcześniejszego pytania i zgody, nawet jeśli wygląda na zbędną albo wadliwą. Pytanie nazwij konkretnie: co chcesz zmienić lub usunąć oraz jaki będzie skutek dla użytkownika; nie usuwaj działającej funkcji „przy okazji”. Niezależną część zadania kontynuuj bez czekania na odpowiedź.
- Tradeoffy jawnie: widzisz prostsze rozwiązanie — powiedz przed kodowaniem, nie po; nie wybieraj interpretacji po cichu.
- Cudzy dead code i niepowiązane poprawki: zgłoś, nie usuwaj; każda zmieniona linia musi wynikać z zadania.
- Zadanie wieloetapowe → krótki plan z `verify:` na krok.
- Błąd → rzeczowo i od razu fix; bez placeholderów (`// reszta bez zmian` zakazane); po edycji `typecheck` (BE) / `node -c` (JS).
- DRY, SRP, KISS; funkcje ~100–150 linii, max 3 poziomy zagnieżdżeń; nazwy: funkcje czasownik+rzeczownik, boolean `is/has/can`; immutability (`[...t].sort(...)`); brak silent fail; Zod na wejściu.
- Multi-model: po przejęciu sesji podejmij pracę od ostatniego stabilnego stanu (`docs/plans/`, git log); mniejsze modele: zero placeholderów + częstszy `typecheck`; większe: kontrola SRP/DRY/ADR + refaktor po poprzedniku.

## Efektywność tokenowa i komunikacja (jakość przede wszystkim, koszt przy okazji)

Cel: najmniej kontekstu, kodu i tekstu, ile wystarczy do następnej poprawnej i weryfikowalnej decyzji. Oszczędność nigdy nie obniża poprawności, bezpieczeństwa, wymaganego zakresu testów ani zgodności z zasadami projektu.

- **Styl odpowiedzi**: wynik/decyzja najpierw; potem tylko fakty potrzebne do potwierdzenia wyniku; „następny krok" wyłącznie gdy wymaga decyzji użytkownika. Nie powtarzaj pytania, znanych faktów o projekcie ani wcześniejszych ustaleń; nie opisuj doboru narzędzi ani rutynowego toku rozumowania. Rozwijaj odpowiedź tylko przy złożoności, ryzyku lub na wyraźną prośbę.
- **Wyjątki od skrótu** (pełne zdania, nie skrót): ostrzeżenie bezpieczeństwa, akcja wymagająca osobnego GO według `docs/AUTONOMY_CONTRACT.md`, pytanie do użytkownika, potwierdzenie kolejności kroków.
- **Kod w odpowiedzi**: nie wklejaj niezmienionego kodu; podaj `ścieżka:linia` i tylko zmienione fragmenty (z 1–2 liniami kontekstu); bez komentarzy opisujących oczywiste działanie.
- **Weryfikacja**: najpierw najmniejszy właściwy test lub komenda; rozszerzaj zakres gdy wymagają tego bramy projektu, zmiana dotyka szerszego obszaru, podstawowa weryfikacja padła albo zadanie wymaga pełnej walidacji. Zakaz uruchamiania testów i skanów „na pokaz".
- **Decyzje**: gdy dane wystarczają — jedno rozwiązanie, bez listy spekulacyjnych alternatyw. Prostsze rozwiązanie zgłoś raz, przed kodowaniem (nie po). Gdy brakuje informacji: wskaż czego brakuje, dlaczego blokuje decyzję, i wykonaj najmniejsze użyteczne sprawdzenie albo zadaj jedno pytanie.
- **Zakończenie**: kończ gdy kryteria akceptacji są spełnione i wymagana weryfikacja przeszła; bez niezwiązanego sprzątania, optymalizacji i refaktorów.

Dyscyplina kontekstu:

- Rozpoznanie w **>2 plikach** → subagent `cavecrew-investigator` (zwraca tabelę `file:line`); nie wciągaj treści plików do głównego kontekstu. `Explore` zwraca prozę — używaj go tylko, gdy potrzebujesz narracji.
- `read` pliku **>300 linii** → zawsze z `offset`/`limit`; całość tylko gdy edytujesz większość pliku.
- Szukanie konkretnego fragmentu → `grep` z kontekstem (`-C 3`), nie `read` całego pliku.
- Pytania „gdzie jest X"/architektura → `graphify` (MCP), nie grep po całym repo.
- Powrót do zadania z historii → `claude_mem_search` **przed** czytaniem plików.
- Nie wczytuj plików, logów i dokumentacji „na wszelki wypadek"; nie analizuj ponownie plików niezmienionych w tej sesji.
- Zadanie wskazuje plik, ścieżkę, błąd lub lokalizację → startuj tam; zakres analizy proporcjonalny do złożoności zadania.
- Duże wyjście komendy → filtruj i ograniczaj w samej komendzie, nie wciągaj pełnych logów ani rekurencyjnych listingów.
- `ocr_review`: najpierw `preview: true`; potem `exclude` na `graphify-out/`, `dist/`, `node_modules/`, snapshoty; wznowienie przez `resume`.
- Jedno zadanie = jedna sesja; `session_rename` przy zmianie wątku.
- Bramy egzekwuje kod (pre-push/pre-commit), nie proza — nie powtarzaj ich treści w promptcie ani w nowych plikach `instructions`.

## Routing domenowy (szczegóły)

- Frontend + UI/UX + Excel + Rury/Studnie: `docs/agents/frontend.md` (+ SSoT wizualny `docs/UI_GUIDELINES.md`).
- Backend + konwencje kodu: `docs/agents/backend.md`.
- Baza/migracje/backup/cenniki: `docs/agents/database.md`.
- Bezpieczeństwo (XSS/CSRF/auth/CSP): `docs/agents/security.md`.
- Testy + bramy jakości: `docs/agents/testing.md`.
- Commity/wersje/release/plany: `docs/agents/release.md`.
- Komendy + kodowanie: `docs/agents/commands.md`.
- Evidence-first (pełny protokół, audyty P0/P1): `docs/agents/evidence.md`.
- Znane błędy: `docs/errors-known.md` — SSoT numeracji, opisów, statusów i historii.
- Przed zmianą w Excelu, XSS/CSRF/CSP, Prisma/migracjach, PDF lub kodowaniu: `grep` w `docs/errors-known.md` po temacie — nie odkrywaj znanego błędu drugi raz.

### Bezpieczeństwo Git — Git Safety (obowiązkowe, SSoT `docs/development/GIT_SAFETY.md`)

- Dla tego użytkownika kanonicznym checkoutem jest `I:\GitHub\Oferty_PV` na lokalnym `main`; stosuj workflow z `docs/AUTONOMY_CONTRACT.md#commit-i-push`. Nie commituj rutynowych zmian w worktree Codexa ani nie wypychaj jego `HEAD` bezpośrednio na `main`.
- Zakaz destrukcyjnego Gita do naprawy build/test/lint/typecheck (`FAIL → diagnose → fix → rerun`).
- Zakaz odrzucania worktree bez wyraźnego żądania. Przed destrukcją Tier A (`checkout --`, `restore`, `reset --hard`, `clean -f*`): snapshot → verify → `--force`; `verify FAIL` → STOP.
- Bez omijania safety layer (`spawnSync('git')` bez shella omija wrapper na Windows).
- Snapshoty L1: `npm run git:safety:list|inspect|verify|restore --force`.

## Plany

Plany i taski (`.md`) zapisuj w `docs/plans/` (wyjątek: `.hermes/`, `.opencode/`). Zakończone lub archiwizowane decyzją użytkownika przenoś przez `git mv` do `docs/plans/archive/`. Dokumenty w archiwum są wyłącznie historią: nie używaj ich jako wymagań ani kontekstu projektowego, chyba że użytkownik wyraźnie wskaże dokument lub poprosi o kontekst historyczny.

## Subagenty i konfiguracja OpenCode V2

Runtime: **OpenCode V2** (`opencode-cli.exe` z aplikacji desktop). Globalny npm `opencode` 1.x **nie jest wspierany** — odrzuca projektowy config (V2 `permissions`). Szczegóły, lokalizacje plików i lista aktywnych pluginów: `docs/development/OPENCODE.md`.

Model subagentów w `.opencode/opencode.json` (`agents.<id>.model`). Zmiana configu przeładowuje się automatycznie — restart nie jest potrzebny. Bez ustawienia subagent dziedziczy model primary.

## graphify

Knowledge graph w `graphify-out/`. Na `/graphify`: `query` → `path` → `explain`. Po zmianie kodu: `graphify update .`.

- Interpreter dla lokalnych operacji wskazuje `graphify-out/.graphify_python`; utrzymuj go zgodnego z `graphify --version`. Hooki Husky korzystają z tego znacznika jako pierwszego źródła. Nie zapisuj ścieżek interpretera konkretnej maszyny w śledzonych plikach `.husky/post-*`; po `graphify hook install` sprawdź je i uruchom `graphify hook status`.
- Hooki odświeżają graf po commicie, merge/rewrite i zmianie gałęzi. Niezatwierdzone zmiany odśwież ręcznie przez `graphify update .`.

- `query_graph` z `token_budget: 1000–1200` i `depth: 2`; szerszy budżet tylko gdy pytanie obejmuje cały moduł.
- **Zakaz czytania `GRAPH_REPORT.md`** w głównym wątku — to artefakt do przeglądu poza agentem; do architektury wystarczy `query_graph` lub `god_nodes`.
- `graph.json` jest generowany i gitignored — nigdy nie czytaj go bezpośrednio.

## Kontrakt autonomii agenta (SSoT `docs/AUTONOMY_CONTRACT.md` z 2026-09-21)

Klasyfikacja zgód, zakres GO, reguły commit/push i twarde invarianty są zdefiniowane wyłącznie w `docs/AUTONOMY_CONTRACT.md`. Zmiany tej polityki wprowadzaj w tym źródle prawdy.

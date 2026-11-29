# UI/UX Guidelines — S.O.K. — System Ofert i Kalkulacji

Jedno źródło prawdy (Single Source of Truth) dla UI/UX, HTML i CSS. Wszelkie zmiany
wizualne i nowe moduły muszą być zgodne z tym dokumentem. Reguła nadrzędna:

> **Nie wymyślaj nowych klas, kolorów, rozmiarów ani warstw — użyj tego, co już istnieje.**

---

## 1. Architektura CSS (gdzie co żyje)

Kolejność ładowania w każdej wejściówce (index, app, rury, studnie, kartoteka, zlecenia):

| Plik                       | Rola                                                                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `css/inter.css`            | Font Inter (importowany przez `style.base.css`)                                                                                                                              |
| `css/style.base.css`       | **Tokeny `:root` + base layout + komponenty wspólne** (header, karty, przyciski, formularze, tabele, badge)                                                                  |
| `css/style.cards.css`      | Karty ofert, status-badge, komponenty wariantowe                                                                                                                             |
| `css/style.responsive.css` | Breakpointy, modale (`.modal-overlay`/`.modal`), toasty, wizard                                                                                                              |
| `css/style.utilities.css`  | Utility classes (zastępują inline style)                                                                                                                                     |
| `css/printModal.css`       | Podgląd wydruku (UPM) — ukrycie nagłówka/sidebarów, szerokości                                                                                                               |
| `css/pricelist-panel.css`  | Rail „Zarządzanie cennikami" (lewy panel w `rury.html`, `studnie.html`, `#/cennik`)                                                                                          |
| `css/<moduł>.css`          | Style modułowe: `rury.css`, `studnie.css` (+ `studnie/offer.css`, `studnie/modal.css`), `zlecenia.css`, `index.css`, `spa.css`. Kartoteka używa wyłącznie arkuszy wspólnych. |

> **Zasada:** wspólne klasy NIE mogą być nadpisywane per moduł. Warianty modułowe
> tworzymy przez klasy modyfikatorów (np. `.nav-tile--studnie`), nie przez nadpisania bazowych.

## 2. Design Tokens (SSoT: `:root` w `public/css/style.base.css`)

Wszystkie wartości (kolory, fonty, rozmiary, radius, shadow, z-index) wyłącznie przez
zmienne `var(--...)`. **Zakaz gołych hexów/kolorów poza `:root`** (wyjątek: pliki vendor).

### Kolory (kluczowe)

| Token                                                                                                                                                     | Wartość                                                   | Użycie                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--bg-primary` / `--bg-secondary` / `--bg-card` / `--bg-glass` / `--bg-tertiary`                                                                          | `#0a0e1a` / `#111827` / …                                 | Tła: strona, header, karty, glass                                                                                                                                                                       |
| `--text-primary` / `--text-secondary` / `--text-muted`                                                                                                    | `--slate-100` / `--slate-400` / `--slate-500`             | Hierarchia tekstu                                                                                                                                                                                       |
| `--accent` / `--accent2`                                                                                                                                  | `#5b5fec` / `#8b5cf6`                                     | Główny akcent (indigo, accent przyciemniony pod kontrast AA 4.5:1)                                                                                                                                      |
| `--success` / `--danger` / `--warn` / `--blue` / `--pink`                                                                                                 | `#10b981` / `#ef4444` / `#f59e0b` / `#3b82f6` / `#ec4899` | Statusy i akcenty modułów                                                                                                                                                                               |
| `--*-rgb` (np. `--accent-rgb: 99,102,241`)                                                                                                                | —                                                         | `rgba(var(--danger-rgb), 0.1)` do tintów                                                                                                                                                                |
| `--cmp-*`                                                                                                                                                 | —                                                         | Paleta identyfikacyjna komponentów studni (fill diagramów)                                                                                                                                              |
| `--excel-*` (`bg/bg-alt/header-bg/border/border-subtle/text/text-dim/text-faint/input-bg/input-border/cell-selected/row-hover/tint-base/backdrop/shadow`) | dark w `:root`, light w `html[data-theme='light']`        | **Kontrakt motywu Excela:** powierzchnie Excela (JS+CSS) wyłącznie przez te tokeny, nigdy `slate-*`/`white-rgb` literalnie. Nowy motyw MUSI zdefiniować pełny zestaw — pilnuje test `excelThemeTokens`. |

### Kolory akcentów per moduł

| Moduł     | Klasa             | `--logo-start` → `--logo-end`   |
| --------- | ----------------- | ------------------------------- |
| Rury      | `.logo-rury`      | `--accent` → `--accent2`        |
| Studnie   | `.logo-studnie`   | `--success` → `--success-hover` |
| Kartoteka | `.logo-kartoteka` | `--warn` → `--warn-hover`       |
| Zlecenia  | `.logo-zlecenia`  | `--pink` → `--pink-hover`       |

### Typografia

- Fonty: `--font-sans` (Inter), `--font-mono` (dla ID, numerów, cen mono).
- Skala rozmiarów: `--fs-3xs`…`--fs-8xl` (`0.55rem`…`2.5rem`).
- Wagi: `--fw-light`…`--fw-black` (300–900).
- Używaj tokenów `--fs-*`/`--fw-*` — nigdy gołych `px`/`rem`/wag dla tekstu.

### Spacing i rytm pionowy

- `--section-gap: 1.5rem` (rytm wewnętrzny), `--section-gap-lg: 2rem` (główny odstęp sekcji).
- `--section-max-width: 1900px`, `--section-pad-x: 0.5rem`.
- Skala kafelków: `--tile-gap-micro: 0.15rem` (mikro-rytm wewnętrzny, tylko `.tile`), `--tile-gap-2xs: 0.3rem` (ciasne rzędy), `--tile-gap-xs: 0.35rem` (nav, tiles-grid), `--tile-gap-xs-plus: 0.5rem` (rzędy akcji), `--tile-gap-sm: 0.6rem` (share, statystyki zwarte), `--tile-gap-sm-plus: 0.8rem` (karty, profile, headery sekcji), `--tile-gap-md: 1rem` (siatki kart, listy ofert), `--tile-gap-lg/xl` = aliasy `section-gap/section-gap-lg`. Gołe `gap/margin` z tych przedziałów mapuj na tokeny; mikro-gapów wewnętrznych (`0.15rem` w `.tile`, `8px` w `.share-tile`) nie ruszaj.
- Skala gap: `.gap-1`…`.gap-4` (`0.25rem`…`1rem`).
- Marginesy: `.mb-0`/`.mb-1`; `--header-h: 57px`.

### Radius, cienie, przejścia

- `--radius-2xs: 4px`, `--radius-sm: 8px`, `--radius: 12px` (główny), `--radius-md: 16px`, `--radius-lg: 20px`, `--radius-pill: 999px`.
- `--shadow-sm` / `--shadow-md` / `--shadow-lg` / `--shadow-navy`.
- `--transition` (0.25s) — hover/aktywne przejścia 150–300ms.

## 3. Z-index — jeden system (SSoT: `public/js/studnie/layers.js`)

**Kanonem warstw jest `LAYERS` / `LAYERS_EXCEL` w `public/js/studnie/layers.js`.**
Popupy, modale i nakładki tworzone w JS MUSZĄ używać stałych `LAYERS.*` — zakaz twardych
liczb. Klasy CSS używają zmiennych `--z-*` z `style.base.css:251-256` (`--z-header: 100`, `--z-sticky-th: 5`, `--z-sticky-dropdown: 50`, `--z-dropdown: 1000`, `--z-overlay: 2000`, `--z-toast: 5000`).

| Warstwa                                     | Źródło (JS)                          | CSS var                                          |
| ------------------------------------------- | ------------------------------------ | ------------------------------------------------ |
| Sticky (header, tabele, filtry)             | `LAYERS.STICKY_*`                    | `--z-header: 100`                                |
| Local overlay (selecty, popupy kontekstowe) | `LAYERS.OVERLAY_*`                   | —                                                |
| Modal Excel (backdrop/container/focus)      | `LAYERS_EXCEL.*`                     | —                                                |
| Modal generyczny                            | `LAYERS.GENERIC_MODAL_*`             | `--z-overlay: 2000` (backdrop), `.modal-overlay` |
| Toast / banner / preview                    | `LAYERS.TOAST/BANNER/PREVIEW_BANNER` | `--z-toast: 5000` (`.toast-container`)           |
| Bulk order / edycja przejścia               | `LAYERS.BULK_ORDER/TRANSITION_EDIT`  | —                                                |

**Zasady:**

- Nie dodawaj nowych `--z-*` ani wartości w `LAYERS` — użyj istniejących grup.
- Popup JS → `LAYERS.*`; klasa CSS → istniejący var. Nigdy inline `z-index: 9999`.

## 4. Layout i breakpointy

- Trójkolumnowy grid studni: `.well-app-layout` (`clamp(260px, 18vw, 420px) minmax(0, 1fr) clamp(280px, 20vw, 460px)`).
- Breakpointy (kanon): **1400px** (sidebar `clamp(240px,16vw,350px)`), **1200px** (ukryj diagram),
  **1100px**, **900px** (1 kolumna), **768px** (form-row), **600px**, **700px** (header wrap, ukryj teksty kafelków),
  **480px** (centrowanie, ukryj logo text). Lokalne odchylenia modułowe: 860 / 720 / 700 / 640 —
  nie ujednolicaj bez porównania screenshotów przed/po (regresja UI 1.18.0).
- Responsywność bez poziomego scrolla; test: 375 / 768 / 1024 / 1440.

## 5. Komponenty wspólne (SSoT klas: `style.base.css`)

| Komponent         | Klasa                                                                                                           | Uwagi                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Header            | `.header` / `.header-inner` / `.header-left/center/right`                                                       | Sticky, `--z-header`                                    |
| Dane użytkownika  | `.header-user-info` / `.header-username` / `.header-role-badge` / `.header-version` / `.header-logout`          | Renderuje wyłącznie `headerUser.js`                     |
| Logo              | `.logo` + `.logo-<moduł>`; SPA: `.logo.logo-app` + `#spa-logo-text.logo-app-module`                             | Gradient przez `--logo-start/--logo-end`                |
| Nawigacja         | `.nav-tile` / `.nav-tile--<moduł>` (aktywny: `.active` + podkreślenie `::after`)                                | Ikona + tekst; ikony Lucide                             |
| Karta             | `.card` / `.card-sm` / `.card-compact` / `.card-title` / `.card-title-sm` / `.card-header-row`                  | Padding `0.8rem 1rem` / `0.6rem 0.8rem` / `0.7rem 1rem` |
| Przycisk          | `.btn` + `.btn-primary` / `.btn-secondary` / `.btn-danger` / `.btn-success` / `.btn-sm` / `.btn-icon`           | Warianty modułowe przez modyfikatory `--<moduł>`        |
| Formularz         | `.form-group` / `.form-label(-sm)` / `.form-input` / `.form-select` / `.form-textarea` / `.form-input-sm`       | Gridy: `.form-row-2/3/4`                                |
| Edycja inline     | `.edit-input`                                                                                                   | Bez spinnerów number (globalnie ukryte)                 |
| Wyszukiwarka      | `.search-box`                                                                                                   | Ikona + input z lewym paddingiem                        |
| Tabela            | `.table-wrap` + natywne `<table>`                                                                               | Sticky `th`, uppercase, hover `--bg-hover`              |
| Badge             | `.badge` (card-title), `.status-badge` + `.status-draft/.status-accepted`, `.badge-ok/.badge-info/.badge-muted` | Status: ikona + kolor (nie sam kolor)                   |
| Kategoria         | `.cat-header` + `.cat-count`                                                                                    | Lewy border accent                                      |
| Kafelek studni    | `.tile` / `.param-tile` / `.well-list-item` / `.offer-list-item`                                                | —                                                       |
| Zakładki          | `.catalog-tabs` / `.catalog-tab` (active), `.zlecenia-filter-tab`                                               | —                                                       |
| Katalog produktów | `.product-catalog` / `.catalog-list` / `.catalog-item-row` / `.catalog-diam-header`                             | —                                                       |

## 6. Modale — jeden wzorzec (`modalCore.js`)

- Modal tworzymy **wyłącznie** przez `public/js/shared/modalCore.js` (klasa
  `.modal-overlay.js-modal-overlay` + `.modal` zdefiniowane w `style.responsive.css:576+`, `showModal` w `modalCore.js:106`).
- **Zakaz** budowania modalów inline-styled w JS (stary wzorzec z `ui.js`/`clientManager.js`).
- Zamknięcie Esc/overlay; focus wewnątrz modala; `aria-label` na overlayu i przyciskach.
- Warstwy przez `LAYERS.*`, szerokości przez `.modal` (max 550px) / warianty szerokie.

## 6a. Rail (docked panel) — zarządzanie cennikami

- Panel „Zarządzanie cennikami" jest **railem** (`#pv-dock`), nie modalem: **lewa**
  krawędź, 380 px, sticky nagłówek, własny scroll (`.pv-dock` w `pricelist-panel.css`).
- Jeden lewy panel: w `#/cennik` powłoka **nie ma** własnego paska nawigacji — taby
  typów (Rury/Studnie/PRECO) są na górze raila, a rail jest otwarty zawsze.
  Na desktopie nie ma przycisku zamykania; na ekranie ≤1024 px rail działa jako
  drawer z X, a przycisk „Panel” w toolbarze go przywraca.
- Desktop ≥1025 px: rail **wypycha** treść (`body.pv-dock-open > .main { margin-left }`);
  poniżej: drawer z backdropem, pełna szerokość na telefonie. W modułach rail startuje
  pod sticky headerem (`top: var(--header-h)`).
- Otwieranie: `openVersionsPanel()` (API/deep-link), `toggleVersionsPanel()` (przycisk
  „Panel” w modułach), `autoOpenVersionsPanel()` (`#/cennik`, zawsze).
  `aria-expanded` na `[data-pv-dock-toggle]`.
- **Jeden pasek akcji**: Edytuj/Opublikuj/Dodaj/Zapisz (`#pv-grid-actions`) są
  przenoszone z sekcji cennika do stałego slotu `.pv-dock__pinned`. Slot żyje poza
  `#pv-dock-content`, więc ponowny render listy wersji nie kasuje przycisków.
  Toolbar nad siatką zostaje bez akcji. PRECO zachowuje własny zapis przy tabeli.
- Stan ma jedno miejsce: otwarty rail chowa `#pricelist-status-strip`
  (`body.pv-dock-open`), po zamknięciu pasek wraca nad siatkę.
- Taby w railu w `#/cennik` wołają `parent.CennikHost.activate(type)` — zmiana typu to
  zmiana modułu w powłoce, nie lokalny render.
- Wersje renderujemy jako **karty** (`.pv-vcard`) w podkategoriach **rok**
  (`.pv-year`, rok z `effectiveFrom`, fallback `createdAt`) - 8-kolumnowa tabela nie
  mieści się w 380 px.
- **Karta wybiera, pasek działa**: kafelek nie ma własnych przycisków, tylko
  `data-pv-select` + `role="button"` (klik/Enter/Spacja). Jeden wspólny pasek
  `#pv-version-actions` nad listą renderuje komplet akcji (`data-pv-act`) dla
  zaznaczonej wersji: Edytuj / Kopia jako szkic, Ustaw jako aktywny, Porównaj,
  Eksport, Etykieta, Notatki, Opublikuj roboczą, Usuń. Akcja niepasująca do stanu
  jest wyszarzona z powodem; brak zaznaczenia = wszystkie nieaktywne. Osobnej
  akcji „Podgląd” nie ma — wersję pokazuje klik kafelka (siatka w trybie odczytu).
- Ręczne wskazanie obowiązującego cennika („Ustaw jako aktywny”) zapisuje
  `settings.pricelist_active_override_<typ>`; `resolveActive` respektuje je tylko
  dla bieżącego czasu (historyczne rozstrzygnięcia zostają czasowe), a publikacja
  nowej wersji z datą ≤ now czyści wskazanie. Kafelki: wskazana wersja dostaje
  stan `ACTIVE`, dotychczasowa najnowsza `ARCHIVED` (`applyActiveOverride`).
- Wybór pamiętany per typ (`selectedVersionId`), przeżywa odświeżenie listy; gdy
  zaznaczona wersja zniknie, fallback to wersja obowiązująca.
- **Zaznaczenie = ta sama siatka, tryb odczytu**: karta ładuje dane wersji przez
  `GET /api/pricelist-versions/:id/export` + ten sam parser/normalizacja co import
  XLSX (`ruryImportOptions` / `studnieImportOptions`), więc tabela wygląda
  identycznie jak w edycji. Nad siatką pojawia się `#pv-version-bar` („Wersja … —
  tylko odczyt”) z przyciskiem „Wróć do edycji”; siatka jest `inert` (PRECO:
  `inert` na `.preco-accordion-body`, żeby dało się rozwinąć DN). Dane sprzed
  podglądu trzyma `gridSnapshot`, więc powrót nie gubi niezapisanych zmian.
  Nagłówek (`#pv-title-text`, `#pv-title-version`) pokazuje nazwę osi i numer
  wyświetlanej wersji: „Cennik Rur" / „Cennik elementów studni" / „Cennik
  wkładek PRECO" (`syncHeaderForTab` wołane z `selectCennikTab`).
- Klik w **już zaznaczony** kafelek też otwiera wersję w siatce (inaczej jedyna
  wersja osi, np. PRECO z samym ACTIVE, byłaby niepodglądalna).
- **Edycja opublikowanej wersji w miejscu**: `draftHeaders(type)` w trybie edycji
  wersji zwraca `X-Pricelist-Version-Id` + `If-Match` (sha), więc istniejące
  `PUT /api/products*(-studnie)` / `PUT /api/preco-pricing` zapisują wiersze tej
  wersji (`replaceVersionRows`, audyt `EDIT_APPROVED`), a nie szkicu. Po zapisie
  serwer zwraca nowy `sha256` → `noteVersionSaved` (inaczej drugi zapis = 409
  `STALE_VERSION`). Pasek „Edycja wersji …” ma przycisk „Zakończ edycję”.
- Zmiana zakładki studni, akcja na wersji i wejście w edycję wracają do danych
  live; przy przejściu na drugą oś jej snapshot jest oddawany bez renderu
  (`restoreOtherAxes`), bo PRECO i studnie dzielą kontener tabeli.
- Modal zostaje dla dialogów wymagających szerokości (podgląd, diff, etykieta, nota,
  publikacja).

## 7. Utility classes (SSoT: `style.utilities.css`)

Zamiast inline style używaj istniejących utility. Najczęściej używane:

- Flex/grid: `.flex-wrap-start`, `.flex-1-180`, `.flex-1-240`, `.flex-2-240`, `.flex-between`, `.flex-gap-2/3/4/5`, `.grid-1auto`, `.grid-auto-120/230`.
- Spacing: `.p-02`, `.p-6-12`, `.m-0`, `.ml-3/4`, `.mt-3`, `.mb-5`, `.pad-sm`.
- Szerokości: `.w-100p-base`, `.w-*pct`, `.w-75-c`, `.min-w-0`.
- Tekst: `.text-center`, `.text-left`, `.text-muted`, `.text-primary`, `.text-xs`, `.text-right-600`, `.fs-*` warianty (np. `.fs-xs-muted`, `.fs-base-sec`).
- Kolory: `.color-accent`, `.color-success`, `.color-danger`, `.color-warn`, `.color-info`, `.color-purple`, `.text-warn`, `.text-danger`.
- Tła/bordery subtelne: `.bg-accent-subtle`, `.border-accent-subtle`, `.border-success`, `.border-danger-subtle`.
- Hover: `.hover-accent`, `.hover-danger`, `.hover-lift`, `.hover-bright`, `.cursor-pointer`.
- Ikony: `.icon-14`, `.icon-sm`, `.icon-md`, `.icon-xs`, `.icon-xxs`.
- Badge/pill: `.badge-ok`, `.badge-info`, `.badge-muted`, `.pill-sm`, `.pill-tag(-blue/-warn/-danger/-nierdz)`.
- Role: `.role-admin` / `.role-pro` / `.role-user` (tylko `style.utilities.css` — tu jest SSoT).
- Inne: `.empty-state`, `.disabled-fade`, `.ellipsis-center`, `.sr-only`, `.hidden`.

> **Zasada DRY dla klas:** utility występujące >2 razy wydziel do `style.utilities.css`,
> nigdy nie duplikuj w pliku modułowym.

## 8. Ikony i bezpieczeństwo

- Ikony **wyłącznie** Lucide (`<i data-lucide="...">`). Po dynamicznym wstrzyknięciu HTML:
  `lucide.createIcons({root: container})`.
- **Zakaz emoji jako ikon UI.**
- Każda interpolacja danych do `innerHTML` przez `escapeHtml(str)`; atrybuty
  (`title`, `aria-label`) przez `escapeHtmlAttr`/`escapeJsStr`.
- Przyciski ikonowe bez tekstu MUSZĄ mieć `aria-label`.
- Kontakt care (`tel:/mailto:`): buduj przez `createElement('a')`, nigdy `innerHTML`.
  Tekst przez `textContent`, href po sanitacji (`tel:` tylko cyfry/`+`/spacje/`()-/`;
  `mailto:` tylko poprawny e-mail), `aria-label` z kontekstem. Brak telefonu/maila
  = brak linku (nie pusty `href`).

## 8a. Dashboard Operacje / Transfer Center (kontrakt)

- Karty statusów: `.ops-card` + wiersze `.ops-row` (`.ops-name` / `.ops-value`) + pigułki
  `.ops-pill` ze stanami `.ops-ok` / `.ops-warn` / `.ops-err` / `.ops-unknown`
  (SSoT: `public/css/index.css`, sekcja P6). Kolor NIGDY sam — zawsze ikona + label.
- Każda nazwa wiersza i nagłówek sekcji MA tooltip `title=` (dymek) z opisem:
  skąd dana pochodzi, co znaczy WARNING, co sprawdzić. Atrybut przez `escapeHtmlAttr`.
- Semantyka stanów: `OK` = zdrowe; `WARNING` = wymaga uwagi, nie błąd;
  `ERROR` = nie działa; `UNKNOWN` = niezweryfikowane (brak odpowiedzi), NIE mylić
  z pustką ani z OFF. Stan błędu NIGDY nie wygląda jak pusty stan.
- Karty metryk AI: `window.aiStatCard(tytuł, wartość, kolor, opis, tooltip)`.
  Metryki różnych jednostek (np. ROC-AUC vs accuracy) jako OSOBNE karty —
  zakaz odejmowania i pokazywania „pp" między nimi.

## 9. Dostępność (a11y) — checklista obowiązkowa

- Kontrast ≥ 4.5:1 (dark tokens z `style.base.css`).
- Kolor to nie jedyny wskaźnik: status ERROR/WARNING = ikona + kolor + tooltip.
- Widoczny focus ring (`:focus-visible`, `--focus-ring`); nigdy `outline: none` bez zamiennika.
- `<label for>` lub wrap; placeholder nie jest etykietą.
- Semantyczny HTML (`button`, `label`, `table`, `nav`) — nie divy-kliki.
- Błędy formularzy przy polu + `role="alert"`/`aria-live`.
- `prefers-reduced-motion: reduce` wyłącza animacje.
- Jeden `h1` na widok; sekwencyjna hierarchia nagłówków.
- Toast: auto-dismiss 3–5s (`showToast`).

## 9a. Motion (animacje i przejścia)

S.O.K. to aplikacja robocza, nie landing page: mniej ruchu, szybciej, przewidywalnie.
Zero nowych zależności animacyjnych (brak Framer Motion/GSAP — ADR-002, vanilla JS).
Stan wyjściowy: 61 przejść `ease-in-out`/`ease-in` w `public/css` migrujemy **przy
okazji dotykania modułu**, nie hurtem (zmiana globalna = regresja bez zysku).

- **Czy w ogóle animować?** Akcja powtarzana dziesiątki razy dziennie (klawiatura,
  nawigacja po wierszach Excela, togglery) — bez animacji. Modale, toasty, dropdowny,
  stan przycisku — tak. Animacja bez odpowiedzi „po co?" nie wchodzi.
- **Easing:** wejście/pojawienie się → `ease-out`; ruch na ekranie (modal, drawer) →
  `ease-in-out`; zmiana koloru/tła/cienia (hover, focus, active) → `ease`;
  ruch ciągły (pasek postępu, spinner) → `linear`. **Nigdy `ease-in`** na wejściu —
  opóźnia pierwszą klatkę, w której użytkownik patrzy najbardziej.
- **Czas:** feedback przycisku 100–160ms; tooltip/popover 125–200ms; dropdown 150–250ms;
  modal/drawer 200–500ms. UI pod 300ms (checklist §12).
- **Zmieniaj tylko `transform` i `opacity`** (`background-color`/`border-color`/`color`/
  `box-shadow` dla stanów). Nigdy `width`/`height`/`padding`/`margin` w przejściu —
  wymusza layout. `transition: all` zakazane (§11).
- **Przejścia, nie `@keyframes`,** dla elementów wyzwalanych wielokrotnie (toast,
  rozwinięcie) — przejście da się przerwać i celować ponownie, keyframe startuje od zera.
- **Hover tylko pod `@media (hover: hover) and (pointer: fine)`** — na dotyku `:hover`
  odpala się przy tapnięciu i zostaje „przyklejony".
- **Feedback naciśnięcia:** `:active { transform: scale(0.97) }` na przyciskach
  (zakaz dotyczy `hover { scale }`, nie `:active`). Wejście nigdy z `scale(0)` —
  start od `scale(0.95)` + `opacity: 0`.
- **`prefers-reduced-motion: reduce`** (już w 14 blokach CSS): wyłączaj ruch i pozycję,
  zostaw przejścia koloru/opacity, które pomagają zrozumieć zmianę stanu. Nie zeruj
  wszystkiego — „mniej", nie „nic".
- **Stan końcowy musi być czytelny bez animacji:** jeśli treść istnieje tylko dzięki
  przejściu (np. `opacity: 0` bez klasy odsłaniającej), to bug, nie animacja.
- **Nie animuj `--zmiennych` na kontenerze z wieloma dziećmi** — przelicza style
  wszystkich dzieci; ustawiaj `transform` na samym elemencie.

## 10. Konwencje HTML i nazewnictwo klas

- Struktura strony: `<header class="header">` → `<main class="main">` → sekcje
  `.section[data-phase]` → karty `.card`.
- Klasy: kebab-case (`card-header-row`, `well-app-layout`); modyfikatory `--`
  (`nav-tile--studnie`); warianty stanu: `.active`, `.selected`, `.hidden`, `.disabled`.
- Globalne helpery JS: `window.nazwa = funkcja;`.
- Nie twórz klas per strona dla rzeczy wspólnych (nagłówek, logo, przyciski, formularze).
- Zwijane sekcje: **wyłącznie przez `collapseState.js`** (`collapseGet`/`collapseSet`/
  `collapseApply`, klucz `sok-collapse:<userId>` w localStorage, per-user jak theme).
  Każda nowa zwijana sekcja dostaje stabilne `id` kontenera; toggler woła `collapseSet`,
  render woła `collapseGet` (default = dzisiejszy wygląd). Kontener z layoutem innym
  niż `block` dostaje `data-open-display="flex|grid"` (honoruje `toggleCard`).
  Bez przycisku resetu (YAGNI) — czyszczenie z konsoli.

### Scoped variant vs modifier (Faza 3 — SSoT §6)

Scoped selector `.parent .klasa` w pliku modułowym jest **akceptowalny**, gdy dotyczy
wyłącznie danego modułu. Wspólne komponenty używają **modyfikatorów** `--<moduł>`
(np. `.modal--clients`) zamiast scoped nadpisań.

| Klasa         | Scoped w module (zostaje)                                                                                                                                                       | Goła w `style.base.css` (nie rób)               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `.form-input` | `.wt-add-cell .form-input` (`studnie.css:3204`), `.zlecenia-virtual-toolbar .form-input` (`zlecenia.css:604`), `.login-box .form-input` (`index.css:185`)                       | Nie przenoś — zmiana globalna (regresja > zysk) |
| `.search-box` | `.zlecenia-header .search-box` (`zlecenia.css:132,488`), `.offer-product-search .search-box` (`style.base.css:1434`), `.kartoteka-filter-bar .search-box` (`responsive.css:78`) | Nie przenoś — scoped zostaje                    |

Zasada: **scoped w module = OK gdy dotyczy tylko modułu**; wspólne warianty =
modyfikator `--<moduł>`. Przy scoped wyrównuj jedynie wartości do tokenów
(`padding`/`border-radius`/`font-size` → `var(--*)`), bez zmiany selektorów ani geometrii.

## 11. Anti-patterny (zakazane)

| Anti-pattern                        | Zamiast                                    |
| ----------------------------------- | ------------------------------------------ |
| Goły kolor/hex poza `:root`         | `var(--*)`                                 |
| Inline style dla rzeczy z klasą     | istniejąca klasa / utility                 |
| Nowy `z-index` inline               | `LAYERS.*` (JS) lub `--z-*` (CSS)          |
| Modal inline-styled                 | `modalCore.js` + `.modal-overlay`/`.modal` |
| Emoji jako ikona                    | Lucide SVG                                 |
| Duplikacja klasy między plikami CSS | jedna definicja w SSoT                     |
| Nadpisanie klasy bazowej w module   | klasa modyfikatora `--<moduł>`             |
| `hover { transform: scale }`        | przejście kolor/cien/translateY (-2px)     |
| `transition: all`                   | konkretne właściwości (§9a)                |
| `ease-in` na wejściu elementu       | `ease-out` (§9a)                           |

## 12. Pre-Delivery Checklist (każda zmiana UI)

- [ ] Tokeny `var(--*)` zamiast gołych wartości.
- [ ] Wspólne klasy współdzielone, bez duplikatów per moduł.
- [ ] `escapeHtml` / `escapeHtmlAttr` / `escapeJsStr` przy interpolacjach.
- [ ] `lucide.createIcons` po dynamicznym HTML; brak emoji-ikon.
- [ ] `aria-label` na przyciskach ikonowych; widoczne focus ringi.
- [ ] Modale przez `modalCore.js` + `LAYERS.*`.
- [ ] `prefers-reduced-motion` respektowane; transition 150–300ms; easing wg §9a.
- [ ] Brak poziomego scrolla w 375/768/1024/1440.
- [ ] Toasty z auto-dismiss; empty states z komunikatem i akcją.
- [ ] `npm run format` + `npm run lint:frontend` + `node -c <plik.js>`.

## 13. Excel (tabela studni) — kontrakt UI

- Powierzchnie wyłącznie przez tokeny `--excel-*` (§2); sticky `td:nth-child(-n+7)` z tłem `_excelStickyCellBg`; status wiersza z `_excelGetRowStatus` (duplikat > ERROR > WARNING > aktywny > base), nie klasami `.well-row-*`.
- Edycja komórki: patch in-place wiersza (L0) + panele sync (L1), NIGDY full-render; full-render tylko strukturalny (tab, kolumny, redukcja, solver AUTO, paste/undo/filtr/sort). Scroll preserve + `preventScroll` przy restore fokusa; kursor na koniec (`setSelectionRange`), nie `select()`.
- Overlay-selecty: labelka sync in-place (`_excelSyncRowSelect`, tekst wybranej opcji); pusty wiersz przez `_excelOverlaySelectHtml(..., disabled)` + `.excel-sel-wrap.disabled`.
- Paste: tryb quiet bez toastów; niedopasowania (rodzaj/średnica) → modal `excel-paste-mismatch-modal` (1 wiersz = 1 studnia + 1 pole, bulk per grupa, filtr, licznik); błąd ilości → `inp-error` na polu.
- Wyszukiwarka `#excel-search-input` 220px + `#excel-search-clear`; suma selekcji `Σ` w nagłówku (`_excelSumNumericValues`, przecinek → kropka).

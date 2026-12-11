# Bezpieczeństwo — S.O.K. — System Ofert i Kalkulacji

**Wersja:** 1.68.7<br>
**Ostatnia aktualizacja:** 2026-11-29 — sprostowano transport tokena sesji; wcześniejszy przegląd wybranych opisów HTTPS, backupu i restore nie był pełnym audytem bezpieczeństwa.

> Szczegółowa macierz uprawnień per trasa: `docs/security/permission-matrix.md` (uzupełnienie tego dokumentu, nie drugi SSoT).

---

## 1. Autoryzacja i uwierzytelnianie

### Sesje (token-based)

System używa tokenów sesji do uwierzytelniania użytkowników.

| Parametr       | Wartość                                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Długość tokena | 64 znaki hex (32 bajty)                                                                                                       |
| Generator      | `crypto.randomBytes(32)`                                                                                                      |
| Idle timeout   | 1h bezczynności (`SESSION_IDLE_TIMEOUT_MS`, kolumna `sessions.lastActivity`; aktywność przedłuża, dotknięcie throttled 5 min) |
| Absolute max   | 7 dni od utworzenia (`SESSION_ABSOLUTE_MAX_MS`)                                                                               |
| Kody 401       | `SESSION_IDLE_EXPIRED` (idle) / `SESSION_EXPIRED` (absolute)                                                                  |
| Przechowywanie | Baza danych (`sessions`); token jest przekazywany wyłącznie w HttpOnly cookie `authToken`                                     |

```typescript
// Tworzenie sesji w src/middleware/auth.ts; cookie ustawia src/routes/auth.ts.
const token = crypto.randomBytes(32).toString('hex');
// Token zapisany w bazie i zwrócony w ciasteczku
res.cookie('authToken', token, {
    httpOnly: true,
    maxAge: SESSION_MAX_AGE_MS,
    secure: isCookieSecure(req),
    sameSite: 'lax',
    path: '/'
});
```

### Przekazywanie tokena

Podstawowy mechanizm to ciasteczko `authToken` (HttpOnly, SameSite=Lax) —
Secure wyznacza `isCookieSecure(req)` według HTTPS/proxy i konfiguracji środowiska.
Frontend nie przechowuje tokenu.

Autoryzacja jest cookie-only. Wycofany nagłówek `x-auth-token` jest ignorowany;
surowy token sesji nie jest zwracany w body odpowiedzi.

### Role

| Rola    | Uprawnienia                                                                            |
| ------- | -------------------------------------------------------------------------------------- |
| `admin` | Pełny dostęp — zarządzanie użytkownikami, ustawienia, audyt, wszystkie oferty          |
| `pro`   | Dostęp rozszerzony — własne oferty plus oferty przypisanych podwykonawców (`subUsers`) |
| `user`  | Dostęp do własnych ofert, klientów, zamówień                                           |

Middleware autoryzacji:

- `requireAuth` — wymaga ważnej sesji (kod 401 w razie braku)
- `requireAdmin` — wymaga roli `admin` (kod 403 w razie braku)

Sekrety nie w kodzie: skrypty dev (`benchmark*.mjs`, `load-100.mjs`,
`test-app-views.cjs`) wymagają `DEFAULT_ADMIN_PASSWORD` w env/`.env`
i padają z jawnym błędem bez niego (fail-fast, exit 2); strażnik
`tests/security/noHardcodedSecrets.test.ts`. Znane współdzielone sekrety
(`anim123456`, placeholder z `.env.example`) są odrzucane przy tworzeniu
admina w KAŻDYM środowisku — brak cichego fallbacku (W1).

---

## 2. Haszowanie haseł

Do haszowania haseł używana jest biblioteka **bcryptjs**.

```typescript
const hash = await bcrypt.hash(password, 10); // 10 rund soli
const valid = await bcrypt.compare(password, hash);
```

---

## 3. Ochrona HTTP — Helmet

Aplikacja używa **Helmet.js** do ustawienia nagłówków bezpieczeństwa HTTP.

```typescript
// Nonce powstaje przed helmet (dyrektywa scriptSrc czyta res.locals.cspNonce).
app.use(cspNonceMiddleware);
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                // CSP-E (2026-09-30): zero unsafe-inline dla skryptów.
                scriptSrc: ["'self'", (_req, res) => `'nonce-${res.locals?.cspNonce}'`],
                // script-src-attr bez wpisu (fallback do script-src); style-src
                // zostaje z unsafe-inline (style="" nie wykonuje JS).
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:', 'blob:'],
                connectSrc: ["'self'"],
                fontSrc: ["'self'"],
                objectSrc: ["'none'"],
                mediaSrc: ["'self'"],
                frameSrc: ["'self'"],
                // Clickjacking: obce domeny nie osadzą SPA; własne iframe'y działają.
                frameAncestors: ["'self'"]
            }
        },
        crossOriginEmbedderPolicy: false
    })
);
```

### CSP enforce (CSP-E, 2026-09-30) + Report-Only jako monitoring

- Enforce powyżej: inline `<script>` dostają per-request nonce w `injectAppNameScript`
  (`src/utils/brandHtml.ts`); handlery inline wyeliminowane (0 `on*` — dyspozytor
  `public/js/shared/cspActions.js`: `data-csp` + `data-csp-on` + JSON args).
- Równolegle działa warstwa raportowania (`cspReportOnly`, `POST /api/csp-report`,
  log `warn` ≤2000 znaków) — monitoring po enforce, nie zamiast niego.

### Dodatkowe nagłówki (securityHeaders)

```typescript
res.setHeader('X-Content-Type-Options', 'nosniff');
res.setHeader('X-XSS-Protection', '1; mode=block');
res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
}
```

---

## 4. Rate Limiting

Prosty, in-memory rate limiter (`src/middleware/rateLimiter.ts`, konfiguracja
`src/middleware/rateLimiters.ts`) ogranicza liczbę żądań w oknie czasowym.
Kontrakt: burst ponad limit → `429` z `Retry-After` (testy `tests/rateLimiter.test.ts`,
`tests/security/rateLimit.test.ts`).

> Ograniczenie (świadome): liczniki są per-proces (Map w pamięci). Przy jednej
> instancji (monolit: PM2 / 1 kontener Docker — jedyny wspierany model wdrożenia,
> patrz `docs/DEPLOYMENT.md`) to wystarcza. Przy wielu instancjach za load
> balancerem limity liczyłyby się osobno na instancję — migracja na shared
> limiter (Redis) dopiero wtedy, gdy multi-instance stanie się realne. Nie
> wprowadzamy infrastruktury na zapas.

| Limiter                 | Okno   | Max  | Endpointy                                                         |
| ----------------------- | ------ | ---- | ----------------------------------------------------------------- |
| API (globalny)          | 15 min | 1200 | Wybrane trasy `/api/*`; telemetry ma osobne limity                |
| login per IP            | 1 min  | 60   | `/api/auth/login` (`loginIpLimiter` w `src/routes/auth.ts`)       |
| LOGIN_LIMITER           | 1 min  | 10   | `/api/auth/login` (bucket per IP + login)                         |
| CHANGE_PASSWORD_LIMITER | 15 min | 5    | zmiana hasła                                                      |
| WRITE_LIMITER           | 1 min  | 60   | Zapisy ofert/zamówień/klientów                                    |
| PRICELIST_WRITE_LIMITER | 1 min  | 30   | `/api/products*`, `/api/preco-pricing`, `/api/pricelist-versions` |
| PRECO_PRICING_LIMITER   | 1 min  | 20   | operacje preco                                                    |
| EXPORT_LIMITER          | 1 min  | 20   | Eksport PDF/DOCX (Puppeteer — kosztowne)                          |
| ADMIN_USERS_LIMITER     | 1 min  | 30   | operacje na użytkownikach                                         |
| TELEMETRY_WRITE_LIMITER | 1 min  | 1200 | telemetria (paste/bulk: 15 studni × 4 endpointy)                  |
| READ_LIMITER            | 1 min  | 600  | odczyty telemetry/dashboard (polling)                             |

Limity per IP zależą od poprawnej konfiguracji `TRUST_PROXY`. Dla bezpośredniego
dostępu bez reverse proxy ustaw `TRUST_PROXY=0`. Za proxy ogranicz bezpośredni
dostęp do aplikacji i skonfiguruj proxy tak, aby nadpisywał `X-Forwarded-For`;
liczbę zaufanych hopów dopasuj do rzeczywistej topologii.

Rate limiter dodaje nagłówki odpowiedzi:

- `X-RateLimit-Limit` — maksymalna liczba żądań
- `X-RateLimit-Remaining` — pozostałe żądania w oknie
- `Retry-After` — czas do resetu (przy przekroczeniu limitu)

---

## 5. Walidacja danych — Zod

Wszystkie dane wejściowe są walidowane za pomocą biblioteki **Zod**.

```typescript
// Przykład: loginSchema
export const loginSchema = z.object({
    username: z.string().min(1, 'Nazwa użytkownika jest wymagana'),
    password: z.string().min(1, 'Hasło jest wymagane')
});
```

Walidacja chroni przed:

- Wstrzykiwaniem danych (injection)
- Brakującymi polami
- Nieprawidłowymi typami danych
- Zbyt długimi danymi

### Ochrona przed XSS przy renderowaniu HTML

Dynamicznie wstrzykiwany HTML nigdy nie interpoluje danych bezpośrednio do `innerHTML` —
wszystkie wartości tekstowe przechodzą przez funkcję `escapeHtml(str)` (globalna na `window`).
Dotyczy to również dashboardu AI (`public/js/admin/aiDashboard.js`), gdzie dane z bazy wiedzy,
wzorce i metryki ML są renderowane wyłącznie przez `escapeHtml`. Po dynamicznym wstrzyknięciu
fragmentów z ikonami Lucide wywoływana jest inicjalizacja `lucide.createIcons({ root: container })`.

---

## 6. Ochrona przed SQL Injection

- **Prisma ORM** parametryzuje typowane zapytania; zapytania raw muszą używać
  parametrów, nie konkatenacji danych wejściowych.
- Silnikiem runtime i instalacji jest PostgreSQL 18.
- Narzędzia administracyjne PostgreSQL (`pg_dump`, `pg_restore`) otrzymują
  połączenie ze zmiennych środowiskowych; nie przekazuj URL ani haseł w argv
  ani logach. Repozytorium zawiera testy tych ścieżek, ale dokument nie potwierdza
  aktualnego wyniku CI ani produkcyjnej konfiguracji.

---

## 7. HTTPS

**HTTPS jest docelowym środowiskiem aplikacji w produkcji.** TLS terminuje reverse proxy
(Caddy/Nginx). W trybie natywnym Node może bindywać do loopback; w Docker proces
nasłuchuje wewnątrz kontenera na `0.0.0.0`, a port hosta jest publikowany na
`127.0.0.1`. To różne granice sieciowe — sprawdź `docker-compose.yml` przed zmianą.
Zobacz [ADR-006](adr/ADR-006-https-transport.md).

- W środowisku produkcyjnym (`NODE_ENV=production`) włączone jest przekierowanie HTTP → HTTPS
- Wyjątki od redirectu: `/health` (healthcheck Dockera) i `/api/version` działają po HTTP (`src/middleware/security.ts`)
- Wykrywanie przez nagłówek `x-forwarded-proto` (dla reverse proxy); obsługiwana lista
  wartości przy wielu proxy (np. `https, http` — brany jest pierwszy wpis)
- Bazowy origin przekierowania: `PUBLIC_BASE_URL`, fallback do zwalidowanego `Host`;
  brak zaufanego originu → brak redirectu (anti open-redirect, `src/middleware/security.ts`)
- Nagłówek HSTS (Strict-Transport-Security) ustawiony na 2 lata w produkcji (`max-age=63072000`, `includeSubDomains`, `preload`)
- Przy `HTTPS_ENABLED` innym niż `false` ciastko sesji `authToken` ma flagę `Secure`, gdy żądanie jest rozpoznane jako HTTPS (`req.secure`) lub ustawiono `COOKIE_SECURE=true`. Za proxy wymaga to właściwego `TRUST_PROXY`; awaryjne `HTTPS_ENABLED=false` wyłącza flagę. `clearCookie` używa tych samych opcji.

Nie kopiuj własnej implementacji redirectu z nagłówka `Host`. Kod musi walidować
docelowy origin, aby zapobiec open redirect. Aktualna implementacja znajduje się
w [`src/middleware/security.ts`](../src/middleware/security.ts); w konfiguracji
sprawdź `PUBLIC_BASE_URL`, ustawienia zaufanego proxy i wyjątki healthcheck.

### Konfiguracja reverse proxy

| Proxy | Plik konfiguracji    | Uwagi                             |
| ----- | -------------------- | --------------------------------- |
| Caddy | `Caddyfile`          | Auto-Let's Encrypt, auto-renew    |
| Caddy | `Caddyfile.dev`      | Lokalny HTTPS (mkcert), port 3443 |
| Nginx | `docs/DEPLOYMENT.md` | + certbot Let's Encrypt           |

---

## 8. CORS

- Aplikacja serwuje backend i frontend z tego samego serwera (brak CORS)
- CSP (Content Security Policy) kontroluje dozwolone źródła:
    - Skrypty: `'self'` + nonce per-request (CSP-E; inline handlery wyeliminowane)
    - Style: `'self'` + `'unsafe-inline'` (style="" nie wykonuje JS)
    - Połączenia: `'self'`

---

## 9. .env i sekrety

- Plik `.env` jest w `.gitignore` — nie trafia do repozytorium
- Wzór konfiguracji: `.env.example` — bezpieczny do commitu
- W produkcji (VPS, Docker, Render): sekrety ustawiane przez zmienne środowiskowe
- Kluczowe sekrety:
    - `DEFAULT_ADMIN_PASSWORD` — hasło admina przy pierwszym uruchomieniu
    - `SENTRY_DSN` — klucz do monitoringu błędów

---

## 10. Audit log

System rejestruje wszystkie znaczące operacje w tabeli `audit_logs`.

| Pole       | Opis                                       |
| ---------- | ------------------------------------------ |
| entityType | Typ encji: `offer`, `client`, `user`, itp. |
| entityId   | ID encji                                   |
| userId     | ID użytkownika wykonującego operację       |
| action     | Akcja: `CREATE`, `UPDATE`, `DELETE`        |
| oldData    | JSON — stan przed zmianą                   |
| newData    | JSON — stan po zmianie                     |

Audit log jest czyszczony przy starcie serwera: `cleanupAuditLogs()` usuwa wpisy
starsze niż 180 dni (`MAX_AUDIT_AGE_DAYS`, partiami) i loguje liczbę usuniętych.
Błąd audytu nie przerywa operacji biznesowej (I-012).

---

## 11. Sentry — monitoring błędów

Opcjonalna integracja z Sentry:

```typescript
if (process.env.SENTRY_DSN) {
    Sentry.init({
        dsn: process.env.SENTRY_DSN,
        environment: process.env.NODE_ENV || 'development',
        tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 0,
        integrations: [Sentry.expressIntegration()]
    });
}
```

---

## 12. Podsumowanie zabezpieczeń

| Mechanizm                       | Status                                                |
| ------------------------------- | ----------------------------------------------------- |
| HttpOnly cookies                | ✔                                                     |
| Secure flag (HTTPS)             | ✔ (w produkcji)                                       |
| SameSite=Lax                    | ✔                                                     |
| Helmet (CSP, HSTS)              | ✔                                                     |
| Rate limiting                   | ✔                                                     |
| Bcrypt hashing                  | ✔ (10 rund)                                           |
| Zod validation                  | ✔                                                     |
| Prisma ORM (SQL injection safe) | ✔                                                     |
| HTTPS redirect                  | ✔ (w produkcji)                                       |
| Permissions-Policy              | ✔                                                     |
| Referrer-Policy                 | ✔                                                     |
| X-Content-Type-Options          | ✔                                                     |
| Audit log                       | ✔                                                     |
| Sentry monitoring               | ✔ (opcjonalny)                                        |
| CSRF                            | ✔ (same-origin dla mutacji, `src/middleware/csrf.ts`) |
| npm audit                       | ⚠ (wykonywać okresowo)                                |

---

## 13. Bezpieczeństwo przy przenoszeniu danych

Zwykły backup PostgreSQL jest przeznaczony do odtworzenia tej samej instalacji.
Nowe instalacje otrzymują wyłącznie aktywne cenniki rur, studni i PRECO z
pakietu S.O.K.; pozostałe dane nie są przenoszone. Procedura jest opisana w
[`cutover/active-pricelists.md`](cutover/active-pricelists.md), a cutover wymaga
osobnej zgody i pełnej walidacji na PostgreSQL 18.

### Przed transportem

- Wykonaj PostgreSQL backup przez `npm run backup` po skonfigurowaniu
  `BACKUP_DATABASE_URL`; obecna implementacja używa archiwum `pg_dump` custom.
- `scripts/backup.ts` nie szyfruje archiwum. Szyfrowanie i bezpieczne
  przechowywanie kopii poza hostem należą do procedury operacyjnej.
- Upewnij się, że backup nie zawiera danych wrażliwych, które nie powinny opuszczać urządzenia
- W przypadku transportu przez sieć rozważ zaszyfrowanie pliku backupu (np. 7-Zip z hasłem)

### Po przywróceniu na nowym urządzeniu

- Zweryfikuj integralność bazy: sprawdź czy endpoint `/health` działa
- `DEFAULT_ADMIN_PASSWORD` służy do bootstrapu konta początkowego; restore odtwarza
  rekordy kont z kopii bazy. Zmienna nie jest kopią istniejącego hasła ani jego
  hashy. Po restore zweryfikuj dostęp do odtworzonego konta zgodnie z procedurą
  zarządzania dostępem.
- Schemat PostgreSQL aktualizuj wersjonowanymi migracjami przez
  `npx prisma migrate deploy`; `prisma db push` nie jest wspieraną ścieżką.

### Co NIE jest przenoszone

Plik `.env` zawierający sekrety (SENTRY_DSN, hasła) **nie podlega backupowi** i musi być skonfigurowany ręcznie na nowym urządzeniu.

---

## 14. Naprawy bezpieczeństwa (2026-08-16)

Fala napraw z audytu v1.15.1 (A-01…A-60) — plan i status w `docs/plans/archive/2026-08-16-plan-naprawy-audyt.md`:

| Naprawa                                                       | Zakres                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **IDOR w ofertach i zamówieniach** (A-01/A-02/A-03/A-23/A-50) | `canWriteDoc` przed upsertem oferty studni, guard `userId` w upsercie klientów (`DO UPDATE ... WHERE userId = target`), filtr roli w `GET /orders`, `GET /:id` i eksporty zamówień na `canReadDoc`                                                                                                                                           |
| **Ujednolicone escapowanie XSS** (A-06…A-10)                  | centralne `escapeHtmlAttr`/`escapeJsStr` w `public/js/shared/ui.js`; delegacja duplikatów do `window`; `escapeJsStr` w `onclick` (offerSavedList, pricelistUi, popupsStyczna); `escapeHtml` dla nazw i numerów (offerSavedList, excelTableBody)                                                                                              |
| **writeLock z ownership** (A-05)                              | `src/middleware/writeLock.ts` — `createModuleLock()` → `{ acquireLock, runWithLock }`, per-klucz, timeout 30 s bez wycieku, mutual exclusion; wspólny `pricelistLock` w 3 trasach zapisu produktów (productsV2, productsStudnieV2, precoPricingV2) oraz `lockFor(type)` w cyklu życia wersji cennika (`src/services/pricelist/lifecycle.ts`) |
| **Atomowy claim numeru rur** (A-04)                           | claim przez atomic increment zamiast read-then-write (TOCTOU)                                                                                                                                                                                                                                                                                |
| **Ownership legacy NULL**                                     | `canWriteDoc` nie zwraca już `true` dla rekordu bez właściciela (`docUserId = null`) — nie-admin nie może nadpisać legacy rekordu (`src/utils/ownership.ts`)                                                                                                                                                                                 |
| **Feature flags admin-only** (A-17)                           | `POST /audit` (wpisy audytu — poisoning) tylko dla admina przez `requireAdmin`                                                                                                                                                                                                                                                               |
| **Rekurencja escapa**                                         | regresja guarda w globalnych deklaracjach (`typeof window.x === 'function'` wywoływał sam siebie → stack overflow); naprawa przez identity-check delegujący do centralnej tylko dla obcej funkcji (`escapeHtmlAttr`/`escapeJsStr`)                                                                                                           |

**Zasady frontendu** (baza błędów #39, #40-44 w `AGENTS.md`): interpolacja do `innerHTML`
zawsze przez `escapeHtml(str)`; do atrybutów (`aria-label`, `title`, `onclick`) — `escapeHtmlAttr`/`escapeJsStr`, nigdy `escapeHtml` (nie escapuje `"`).

**Polityka CSP SEC-02** (domknięta 2026-09-30, `unsafe-inline` usunięte ze skryptów):
nowy kod NIE dodaje atrybutów `on*`/inline handlerów — zamiast tego dyspozytor
`public/js/shared/cspActions.js` (`data-csp` + `data-csp-on` + `data-csp-args` JSON
przez `escapeHtmlAttr`, warianty `-2..-6`, kompozyty `$*` bez nowych `window.*`).
Pilnują tego testy `tests/security/cspInventory.test.ts` (sufit `onclick: 0`,
zero `on*` w partialach/szablonach) i `tests/security/cspEnforce.test.ts`
(brak `javascript:`-URLi, nonce na każdym inline `<script>`). Raporty
z `/api/csp-report` (Report-Only) służą jako monitoring po enforce.

---

## 15. Macierz ról × zakres (opieka / oferty / zamówienia)

Scope wymuszany w SQL przed agregacją. `all` tylko admin (nie-admin → 403, nie silent downgrade).
`team` tylko pro/admin. Share = read-only. SSoT: `src/utils/ownership.ts`;
per-trasa: `docs/security/permission-matrix.md`.

| Rola    | `mine`       | `team`        | `all`        |
| ------- | ------------ | ------------- | ------------ |
| `user`  | read + write | — (403)       | — (403)      |
| `pro`   | read + write | read + write* | — (403)      |
| `admin` | read + write | read + write  | read + write |

`*` pro: własne + oferty przypisanych sub-userów. Write = `canWriteDoc`
(owner / pro-parent / admin); rekord bez właściciela = fail-closed.
Read = `canReadDoc` / `canReadWithShare`. Hub opieki: `docs/OPIEKA.md`.

Centrum powiadomień: `list` per mailbox `repOwner ?? self` (podgląd repa
read-only, zapis `markRead` zawsze self-only — cudze id → 404); sync
z `repOwner` nie persistuje (kontrakt A+C, `docs/OPIEKA.md`).

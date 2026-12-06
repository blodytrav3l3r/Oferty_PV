# Instalacja i wdrożenia produkcyjne S.O.K.

**Wersja repozytorium:** 1.68.4

**Stan sprawdzony:** 2026-12-06, commit `93c018f2`.

`npm run validate` zakończyło się kodem 0 dla tego commita. `prices:verify`
zgłosiło różnice między aktywnymi cennikami testowej bazy a pakietem startowym,
ale zakończyło się poprawnie. Nie wykonano instalacji ani wdrożenia na serwerze
produkcyjnym; test lokalny nie potwierdza stanu konkretnego hosta.

## Wspierany wariant produkcyjny

Zalecany wariant self-hosted to serwer Ubuntu lub Debian z systemd i Docker
Engine. `docker-compose.yml` uruchamia aplikację i PostgreSQL 18 lokalnie na
tym samym hoście. PostgreSQL przechowuje dane w wolumenie `postgres-data`, a
backupy aplikacji w oddzielnym wolumenie `sok-backups`. Baza nie ma
opublikowanego portu hosta; aplikacja jest wystawiona wyłącznie na
`127.0.0.1:3000` i powinna być dostępna dla użytkowników przez reverse proxy
HTTPS.

Nie jest wymagany AWS, S3 ani zarządzana usługa zewnętrzna. Runtime korzysta z
lokalnego PostgreSQL. Pierwsza instalacja i budowanie obrazów wymagają jednak
dostępu do źródeł pakietów lub przygotowanego lokalnego mirroru/cache (m.in.
repozytorium Docker, obrazy bazowe i npm). Sam runtime aplikacji nie wymaga tych
źródeł.

Instalator Linux wymaga Ubuntu/Debian, systemd, uprawnień administratora oraz
Docker Engine i wtyczki Compose. Jeśli Docker nie jest zainstalowany, skrypt
pobiera pakiety z oficjalnego repozytorium Docker. Czysta instalacja na
docelowym serwerze nadal wymaga wykonania i odbioru przez administratora.

## Świeża instalacja produkcyjna

1. Przygotuj zaufany, kompletny checkout lub pakiet wydania S.O.K. na serwerze.
   Nie umieszczaj `.env` ani plików sekretów w Git.
2. Na Ubuntu/Debian uruchom z katalogu repozytorium:

    ```bash
    sudo bash install-linux-server.sh
    ```

3. Instalator zbuduje obraz, uruchomi lokalny PostgreSQL 18, utworzy `.env` z
   losowymi sekretami, zastosuje migracje, zainicjalizuje osobną bazę
   `sok_id_allocator`, wykona seed, skonfiguruje konto administratora i
   zaimportuje zatwierdzony pakiet aktywnych cenników. Na końcu czeka na
   gotowość aplikacji.
4. Pierwsze hasło administratora jest zapisane z uprawnieniami `0600` w
   `~/.config/sok/install-admin-password.txt` dla konta, które uruchomiło
   instalator przez `sudo`. Zmień je po pierwszym logowaniu.
5. Skonfiguruj firmowy DNS i reverse proxy HTTPS do `127.0.0.1:3000`. Nie
   wystawiaj portu PostgreSQL ani socketu Dockera do sieci użytkowników.
6. Zweryfikuj `/health/ready`, `/api/version`, logowanie, zapis testowej oferty,
   eksport PDF oraz backup i odtworzenie obu baz przed dopuszczeniem danych
   produkcyjnych.

Instalator odmawia pracy na istniejącym wolumenie bez opcji
`--resume-existing-volume`, wpisania `RESUME` i osobnego potwierdzenia
`MIGRATE AND SEED`. Wymaga wtedy zachowanego `.env` z dotychczasowymi danymi
dostępowymi. Ta ścieżka służy wyłącznie do wznowienia przerwanej instalacji po
sprawdzeniu kopii. Nie używaj jej do aktualizacji wersji.

## Konfiguracja i dane lokalne

Instalator Linux generuje poświadczenia do lokalnego `.env`. Główna baza oraz
alokator są osobnymi bazami logicznymi tego samego lokalnego kontenera
PostgreSQL. `ID_PZK_ALLOCATOR_DATABASE_URL` wskazuje rolę runtime do funkcji
rezerwującej zakres; `ID_PZK_ALLOCATOR_ADMIN_DATABASE_URL` służy wyłącznie do
kontrolowanych operacji administracyjnych. Nie przekazuj roli bootstrapowej do
procesu aplikacji.

| Ustawienie                                                         | Użycie                                                               |
| ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `DATABASE_URL`                                                     | Główna baza aplikacji, rola `sok_app`.                               |
| `MIGRATION_DATABASE_URL`                                           | Migracje i kontrolowane granty, rola `sok_migrator`.                 |
| `BACKUP_DATABASE_URL`                                              | Backup głównej bazy, rola `sok_backup`.                              |
| `ID_PZK_ALLOCATOR_DATABASE_URL`                                    | Lokalny alokator ID_PZK, rola `sok_app`.                             |
| `ID_PZK_ALLOCATOR_ADMIN_DATABASE_URL`                              | Bootstrap/weryfikacja alokatora; sekret administracyjny.             |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`                               | Inicjalizacja PostgreSQL; konto bootstrapowe, nie konto runtime.     |
| `SOK_MIGRATOR_PASSWORD`, `SOK_APP_PASSWORD`, `SOK_BACKUP_PASSWORD` | Lokalne role PostgreSQL.                                             |
| `DEFAULT_ADMIN_PASSWORD`                                           | Hasło początkowe; instalator tworzy je i zapisuje poza repozytorium. |
| `TRUST_PROXY`, `COOKIE_SECURE`                                     | Ustawienia reverse proxy HTTPS; instalator wymaga `1` i `true`.      |
| `SENTRY_DSN`                                                       | Opcjonalna integracja zewnętrzna; puste pole nie blokuje działania.  |

Właściciel może przechowywać sekrety lokalnie w chronionym `.env`; secret
manager nie jest wymagany. Zabezpiecz dostęp systemowy do `.env`, backupów,
wolumenów i socketu Dockera.

### Backup i ograniczenia alokatora ID_PZK

Standardowe `npm run backup` / backup wykonywany przez aktualizator obejmuje
główną bazę aplikacji, ale nie osobną bazę `sok_id_allocator`. Obie bazy są w
tym samym klastrze PostgreSQL i tym samym wolumenie Docker, więc rozdzielenie
logiczne nie stanowi niezależnej kopii ani niezależnej domeny awarii. Przed
produkcją administrator musi skonfigurować i sprawdzić kopię alokatora razem z
kopią głównej bazy oraz przećwiczyć ich odtwarzanie.

Zwykły restore głównej bazy pozostawia alokator bez zmian. Przy odtworzeniu
całego klastra zachowaj najnowszy stan obu baz. Jeśli stan alokatora jest
cofnięty albo nieznany, zatrzymaj zapisy nowych pozycji i uruchom
`npm run id-pzk-allocator:verify`; nie inicjalizuj sekwencji ponownie z
`MAX(ID_PZK)`. Utrata wszystkich kopii alokatora może uniemożliwić odzyskanie
numerów zużytych przez usunięte rekordy i wycofane transakcje. Szczegóły:
[`cutover/order-position-ids.md`](cutover/order-position-ids.md).

## Aktualizacja istniejącej instalacji Linux + Docker

Używaj wskazanego taga wydania przez `scripts/deploy.mjs`. Zwykła aktualizacja
nie uruchamia instalatora, nie resetuje wolumenów i nie importuje ponownie
cenników.

Wymagania: `.env` i checkout produkcyjny z czystym `git status`, działające
usługi `app` i `postgres`, Git, Node.js `>=22.13`, npm, Docker Engine i Compose.
Backup jest wykonywany z działającego kontenera `app`, dlatego nie zatrzymuj
tych usług przed rozpoczęciem.

```bash
cd /ścieżka/do/Oferty_PV
git status --short --branch
docker compose ps
npm run deploy -- docker v1.68.4 --dry-run
npm run deploy -- docker v1.68.4

docker compose ps
curl -fsS http://127.0.0.1:3000/health/ready
curl -fsS http://127.0.0.1:3000/api/version
```

`v1.68.4` to bieżący tag w tym repozytorium na 2026-12-06. Przed aktualizacją
wybierz zatwierdzony tag dostępny na skonfigurowanym `origin` i podstaw go w obu
komendach. Skrypt wymaga czystego checkoutu, tworzy i sprawdza backup głównej
bazy, pobiera tag, buduje obraz, zatrzymuje aplikację, uruchamia tylko
`db-migrate`, ponownie startuje aplikację i sprawdza readiness, aktywne cenniki
oraz PDF. Checkout pozostaje na wdrożonym tagu.

Jeśli migracja zawiedzie, aplikacja nie zostanie uruchomiona. Jeśli smoke po
starcie zawiedzie, skrypt zatrzyma aplikację i pozostawi bazy bez automatycznego
restore. Zabezpiecza to przed utratą zapisów powstałych po wdrożeniu; administrator
diagnozuje przyczynę i wykonuje naprawę do przodu zgodnie z uzgodnioną procedurą.

### Rollback

`npm run rollback` jest obecnie celowo zablokowane: wykonanie kończy się
`Rollback NO-GO`. Kod nie wykonuje odwróconej projekcji relacyjnych pozycji do
JSON i nie odtwarza automatycznie starego backupu. Nie cofaj samej wersji
aplikacji po zapisach nowej wersji. Po błędzie wdrażaj poprawkę do przodu;
odtworzenie backupu wymaga osobnego planu, bo może usunąć nowsze dane.

## Granice weryfikacji

Kontraktowe testy instalatora i pełna lokalna walidacja nie dowodzą czystej
instalacji na serwerze ani działania konkretnego środowiska produkcyjnego.
Przed uruchomieniem sprzedażowym zweryfikuj host, reverse proxy, retencję
backupów, odtworzenie obu baz i procedurę awaryjną. Instalacja runtime nie
wymaga zewnętrznego AWS/S3 ani monitoringu SaaS; sieć, DNS, certyfikaty i kopie
mogą pozostać wewnątrz infrastruktury właściciela.

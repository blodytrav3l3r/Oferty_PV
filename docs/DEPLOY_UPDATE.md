# Aktualizacja wdrożenia S.O.K.

**Wersja:** 1.68.3<br>
**Status:** PostgreSQL 18 jest jedynym backendem S.O.K. Najnowsze opublikowane
wydanie na 2026-12-03 to `v1.68.1`. Historyczny wynik walidacji wydania 1.56.4
nie jest dowodem dla bieżącego release ani dla konkretnego hosta. Wdrożenie
produkcyjne wymaga zatwierdzenia, planu backup/restore dla środowiska oraz
walidacji serwera Linux.

Ten dokument zastępuje dawną procedurę opartą o lokalny plik bazy. Kanoniczna
instrukcja wdrożeń i bramek migracji znajduje się w
[docs/DEPLOYMENT.md](DEPLOYMENT.md). Nie stosuj zachowanych historycznych
komend deployu i rollbacku opartych o kopiowanie lokalnego pliku ani `db push`.

## Aktualizacja istniejącego hosta Linux + Docker

Do zwykłej aktualizacji używaj kanonicznego skryptu wdrożeniowego, nie ręcznego
zestawu poleceń migracyjnych:

```bash
cd /ścieżka/do/Oferty_PV
git status --short --branch   # musi być czysto
docker compose ps              # sprawdź działające app i postgres
npm run deploy -- docker v1.68.1 --dry-run
npm run deploy -- docker v1.68.1
```

Wersja `v1.68.1` jest bieżącym przykładem na 2026-12-03; przed aktualizacją
sprawdź najnowszy zatwierdzony tag w
[GitHub Releases](https://github.com/blodytrav3l3r/Oferty_PV/releases). Wymagane
są `.env`, Git, Node.js 22.13+, npm, Docker Engine/Compose i czysty checkout.
Skrypt sam zapisuje i weryfikuje backup głównej bazy, pobiera wskazany tag,
buduje obraz, stosuje oczekujące migracje Prisma i uruchamia kontener z kontrolą
gotowości, cenników i PDF. Nie importuje ponownie cenników do istniejącej bazy.

Backup automatyczny nie obejmuje oddzielnego alokatora `ID_PZK`. Przed
produkcyjnym wdrożeniem zweryfikuj jego niezależny backup i restore drill zgodnie
z [runbookiem ID_PZK](cutover/order-position-ids.md). Szczegóły kolejności,
warunków przerwania i ograniczeń rollbacku opisuje
[kanoniczny runbook](DEPLOYMENT.md).

Nie używaj instalatora wznowieniowego jako zwykłego aktualizatora. Nie
przywracaj starego backupu nad nowszymi zapisami; po nieudanym smoke skrypt
zatrzymuje aplikację, a decyzja o restore wymaga sprawdzenia danych i osobnej
procedury odzyskiwania. Aktualizacja wydania nie wykonuje cutoveru ze starej
bazy, importu historii ani ponownego importu aktywnych cenników; zmiana
środowiska lub źródła danych wymaga osobnego planu i zgody.

## Diagnostyka

- Sprawdź status PostgreSQL i migracji: `npx prisma migrate status`.
- Sprawdź gotowość aplikacji: `GET /health/ready`.
- Zweryfikuj cenniki: `npm run prices:verify`.
- Backup i restore: [docs/DATABASE.md](DATABASE.md) oraz
  [docs/instalacja-przenoszenie-systemu.md](instalacja-przenoszenie-systemu.md).

Jeśli te procedury różnią się od [docs/DEPLOYMENT.md](DEPLOYMENT.md), stosuj
kanoniczny dokument wdrożenia.

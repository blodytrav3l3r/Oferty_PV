# Audyt bazy danych S.O.K.

**Zakres:** stan repozytorium i aktywnych ścieżek aplikacji na 2026-12-02. Ten audyt nie potwierdza konfiguracji zewnętrznego wdrożenia ani stanu bazy produkcyjnej.

## Kontrakt runtime

- `prisma/schema.prisma` wskazuje PostgreSQL jako jedyny provider.
- `src/prismaClient.ts` tworzy klienta przez `PrismaPg` z adaptera `@prisma/adapter-pg` i wymaga jawnego URL bazy PostgreSQL.
- `prisma.config.ts` wskazuje kanoniczny katalog `prisma/migrations-postgresql/`.
- Testy integracyjne, migracyjne i Playwright wymagają jawnych URL-i PostgreSQL oraz izolowanych schematów.
- Backup i restore używają `pg_dump` oraz `pg_restore`.
- Świeża instalacja importuje zatwierdzony pakiet aktywnych cenników; historia ofert i użytkowników nie jest częścią tego importu.

## Weryfikacja

- Drzewo `npm ls` nie wykazuje zainstalowanego alternatywnego sterownika bazy.
- Inwentarz śledzonych ścieżek nie zawiera plików lokalnej bazy danych.
- `tests/scripts/postgresRuntimeSurface.test.cjs` sprawdza provider Prisma, adapter, walidację URL i katalog migracji.
- Nie wykonano migracji, backupu ani restore na produkcyjnej bazie.

## Ograniczenia

Historyczne wyniki testów i pomiarów są zachowane w swoich checkpointach; nie są dowodem aktualnego CI ani produkcyjnego cutoveru. Opcjonalne metadane peer zależności narzędzia Prisma pochodzą z upstreamowego pakietu i nie są instalowanym adapterem aplikacji.

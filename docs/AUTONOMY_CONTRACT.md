# S.O.K. — Kontrakt autonomii agenta

> Źródło prawdy o zakresie samodzielnego działania i wymaganej zgodzie użytkownika.
> Obowiązuje niezależnie od technicznych zabezpieczeń Git opisanych w `docs/development/GIT_SAFETY.md`.

## Poziomy zgody

| Poziom       | Zakres                                                                                                                                          | Wymagana zgoda                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 🟢 Autonomia | Audyty tylko do odczytu, testy, dokumentacja, małe poprawki z zielonym `test:quick`, ponowne pomiary; commity wyłącznie dokumentacji lub testów | Działanie i raport po wykonaniu; bez pushu     |
| 🟡 Batch GO  | Implementacje P1/P2, nowe plany, commity zawierające kod                                                                                        | Jedna jawna zgoda na całą opisaną paczkę zmian |
| 🔴 Osobne GO | Push, migracje lub seed, produkcyjna baza danych, zmiana progów ML, destrukcyjne operacje Git                                                   | Jawna zgoda przed każdą operacją               |

## Inwarianty

- GO na plan nie jest GO na implementację.
- Nie wykonuj operacji na live DB poza zatwierdzonym drillem.
- Zmieniaj progi ML wyłącznie na danych.
- Nie stosuj fallbacku do domyślnego `DATABASE_URL`.
- Po `STOP` natychmiast przerwij całą paczkę.

## Commit i push

- **Kanoniczny checkout tego użytkownika:** `I:\GitHub\Oferty_PV`, branch `main`. Do zwykłej pracy używaj tego checkoutu; nie twórz ani nie wybieraj zarządzanego worktree Codexa, chyba że użytkownik wyraźnie poprosi o izolację. Jeśli sesja została otwarta w worktree, kieruj odczyt/zapis do kanonicznego checkoutu zamiast commitować na `codex/*`.
- Na początku sprawdź branch i `git status -sb` kanonicznego checkoutu. Jeżeli `main` jest za `origin/main`, a nie ma zmian śledzonych ani konfliktu ścieżek z plikami nieśledzonymi, zaktualizuj go wyłącznie przez `git pull --ff-only origin main`. Przy zmianach lokalnych lub rozbieżnej historii zachowaj je i zatrzymaj synchronizację do czasu ustalenia bezpiecznego rozwiązania.
- Commituj na lokalnym `main` przez `node scripts/commit.mjs`; wtedy lokalny branch przesuwa się razem z commitem. Push wykonuj na jawne `origin/main` po wymaganym GO. Nie używaj `git push HEAD:main` z osobnego worktree jako zamiennika pracy na lokalnym `main`.
- Po pushu potwierdź zgodność lokalnego `main` z `origin/main`. Jeżeli wyjątkowo użyto zatwierdzonego worktree, fast-forwarduj kanoniczny checkout tylko wtedy, gdy jest czysty w śledzonych plikach i `--ff-only` jest możliwe; nigdy nie używaj `reset` do synchronizacji.
- Przed commitem sprawdź branch, status, staged diff i zakres zmian. Nie dołączaj niepowiązanej pracy.
- Commit dokumentacji lub testów może wykonać agent autonomicznie po przejściu wymaganych bram.
- Commit zawierający kod wymaga zgody na opisaną paczkę zmian. Zgoda na implementację obejmuje commit tej samej paczki, ale nie obejmuje pushu.
- Push zawsze wymaga osobnego, jawnego GO. Przed prośbą o zgodę ustal i podaj dokładny cel w formacie `remote/branch` oraz liczbę i skróty commitów do wysłania.
- Zgoda na push jest ważna wyłącznie dla podanego celu i zakresu. Zmiana remote, branch lub zakresu wymaga nowego GO.
- Jeśli remote lub branch nie da się jednoznacznie ustalić, nie zgaduj. Pokaż dostępny upstream i poczekaj na wybór użytkownika.
- Push bez force nie jest destrukcyjny według Git Safety, lecz nadal wymaga zgody zgodnie z tym kontraktem. Force push i inne operacje zmieniające historię podlegają dodatkowo bramom Git Safety.

## Weryfikacja i raport

- Przed każdym commitem lub pushem przejdź bramy z `AGENTS.md`; hooki repozytorium muszą pozostać aktywne.
- Po commicie potwierdź hash i stan working tree.
- Po pushu potwierdź kod wyjścia, `git status -sb` oraz zgodność lokalnego HEAD z refem na remote. Sam komunikat Git na stderr nie oznacza błędu.
- Nie obchodź automatycznej kontroli uprawnień ani hooków. Jeśli kontrola odmówi operacji, podaj dokładny powód i wymagane działanie użytkownika.

# Backfill ID_PZK pozycji zamówień

Skrypt `backfill:order-position-ids` uzupełnia wspólną tożsamość dla istniejących pozycji rur i studni. Odczytuje `items[]`/`wells[]`, zachowuje wszystkie pozostałe pola dokumentu i przypisuje identyfikatory przez sekwencję PostgreSQL. Importowane wartości `ID_PZK` są zastępowane lokalnymi. Skrypt odmawia pracy, jeśli `DATABASE_URL` nie wskazuje lokalnej bazy `_test`/`_test_db`.

## Przebieg lokalny / przed cutoverem

1. Odtwórz zweryfikowaną kopię PostgreSQL 18 do izolowanej bazy `_test`; zapisz checksum, źródło, czas i wersję schematu. Nie wykonuj audytu na produkcyjnym URL.
2. Zatrzymaj zapisy aplikacji w uzgodnionym oknie serwisowym. Sprawdź, że żaden writer nie działa podczas backfillu.
3. Uruchom dry-run: `npm run backfill:order-position-ids`. Domyślnie niczego nie zapisuje. Raportuje znormalizowane ścieżki pól, typy, NULL-e, liczbę wystąpień i dokumentów zawierających ścieżkę; dynamiczne klucze map są redagowane. Kontynuuje skan i zlicza SQL NULL, błędny JSON/root, brak lub zły kształt `items[]`/`wells[]`, błędne pozycje, powielone klucze, ryzyko zmiany precyzji liczb, nieznane mapy oraz limity (1 000 000 znaków dokumentu, 128 poziomów zagnieżdżenia, 100 000 węzłów). Każdy zgłoszony problem blokuje `--apply` i wymaga klasyfikacji przed zapisem.
4. Po zatwierdzeniu raportu uruchom na izolowanej kopii: `npm run backfill:order-position-ids -- --apply --maintenance-window-confirmed`. Cel nie-testowy wymaga osobnego, zatwierdzonego narzędzia i GO; bieżący skrypt nie zapisuje do produkcji.
5. Skrypt zapisuje każdą pozycję w osobnej transakcji, następnie odczytuje mapowanie z tabel relacyjnych i weryfikuje bezpieczną liczbę całkowitą dla każdej pozycji. Można go ponowić po błędzie; istniejące mapowania są zachowywane, a zużyte numery sekwencji nie są odzyskiwane.
6. Porównaj liczbę pozycji, kolejność i pełny payload przed/po oraz uruchom testy parytetu API, kalkulacji, wydruków i AI/ML. Ten runbook nie zatwierdza jeszcze produkcyjnego cutoveru.

## Warunki GO/NO-GO przed produkcją

- **NO-GO obecnie:** nie ma zatwierdzonego, niezależnego restore-resistant źródła high-water. Starszy backup bazy może cofnąć sekwencję; nie uruchamiaj produkcyjnego backfillu ani runtime ID_PZK, dopóki ten warunek nie zostanie rozwiązany.
- **NO-GO obecnie:** nie ma zweryfikowanej pełnej kopii historii PostgreSQL 18. Historyczne pola spoza bieżących DTO, ich NULL/typy/wersje oraz zagnieżdżone `config[]`/`przejscia[]` wymagają kompletnego inventory i relacyjnego mapowania.
- **NO-GO obecnie:** nie wykonano rollback drill, który odtwarza zapisy powstałe po przełączeniu aplikacji.

### Trwały high-water dla `ID_PZK`

Sekwencja PostgreSQL nie cofa `nextval()` przy rollbacku transakcji, więc rollback i usunięcie pozycji nie powodują ponownego użycia numeru. Odtworzenie starszego dumpa może jednak przywrócić starszy stan sekwencji; `MAX(ID_PZK)` z istniejących wierszy nie uwzględnia numerów zużytych przez rollbacki ani usunięte rekordy.

Najprostszy wariant dający pełną gwarancję po restore to osobna, append-only sekwencja PostgreSQL 18 na niezależnej instancji, objętej niezależnym backupem. Musi być jedynym autorytatywnym generatorem, a alokacja numeru musi zostać zatwierdzona na tej instancji przed zwróceniem ID aplikacji; przerwane zapisy mogą zużyć numery, ale nie mogą je uwolnić. Instancja i jej historia nie mogą być cofane razem z główną bazą. Przy odtworzeniu głównej bazy writery pozostają zablokowane do synchronizacji jej sekwencji z zewnętrznym high-water. Nie można zastąpić tego rejestrem wyliczanym z aktualnych rekordów lub sidecarem generowanym tylko przy backupie.

Generator musi przerwać alokację po `Number.MAX_SAFE_INTEGER`; nie wolno zawijać, resetować ani konwertować większego `BIGINT` na niebezpieczną liczbę JavaScript. Dopóki niezależna instancja/ledger, jej niezależny backup i procedura synchronizacji przy restore nie są skonfigurowane oraz przetestowane, produkcyjne nadawanie `ID_PZK` pozostaje **NO-GO**. Obecna lokalna sekwencja jest etapem pilotażowym i nie zapewnia tej gwarancji.

## Mierzalne kryteria GO dla modułów

Wszystkie porównania wykonuj na tej samej, zweryfikowanej kopii PostgreSQL 18 przed i po migracji. Wynik każdej bramki zapisuj w checkpointcie wraz z wersją aplikacji, checksumem kopii i komendą odtwarzającą pomiar.

| Obszar                       | Kryterium GO                                                                                                                                                                                                 | NO-GO                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Rury i studnie — kompletność | Liczba nagłówków, pozycji, komponentów `config[]` i przejść po migracji jest identyczna ze źródłem; każda pozycja źródłowa ma dokładnie jeden rekord nadrzędny i jeden szczegół właściwego typu.             | Jakikolwiek brak, duplikat albo nieprzypisany rekord.                   |
| Pola historyczne             | 100% ścieżek pól z inwentarza ma wpis: kolumna relacyjna, udokumentowany wyjątek albo potwierdzone pole zbędne; zero pól `unresolved`. Wartości NULL, warianty typów i starsze wersje są objęte porównaniem. | Dowolna nieznana lub niezaklasyfikowana ścieżka albo różnica wartości.  |
| Kolejność i tożsamość        | `ordinal` komponentów i przejść odpowiada indeksowi źródłowemu; kolejność pozycji po odczycie API jest identyczna. Edycja/kolejność zachowują `ID_PZK`, usunięcie i ponowne dodanie nadaje nowy.             | Dowolna zmiana kolejności lub ID poza nową/usuniętą pozycją.            |
| Ceny i kalkulacje            | Dla wszystkich pozycji porównanie pól cenowych i wyników kalkulacji jest identyczne po dotychczasowej serializacji i `roundMoney`; liczba rozbieżności: 0.                                                   | Każda nieuzgodniona różnica ceny, transportu, rabatu lub sumy.          |
| API                          | Kontrakty, statusy, typy i wartości pól odpowiedzi dla GET/PUT/PATCH oraz list są zgodne; różni się wyłącznie dodane `ID_PZK`. Liczba błędów regresyjnych: 0.                                                | Zmiana dotychczasowego zachowania lub brak ID dla zapisanej pozycji.    |
| Wydruki i eksport            | Zestawienie pól biznesowych z PDF/etykiet/zleceń/eksportów przed i po jest identyczne; liczba brakujących albo zmienionych wartości biznesowych: 0.                                                          | Każda niezamierzona różnica zawartości lub kolejności.                  |
| Referencje PostgreSQL        | Zapytania kontrolne zwracają 0 orphanów, 0 pozycji bez szczegółu, 0 pozycji z dwoma szczegółami i 0 niezgodnych discriminatorów.                                                                             | Każdy naruszony FK/inwariant albo błąd deferred constraint przy COMMIT. |
| AI/ML                        | Dla zamrożonego zestawu wejść związanego z zamówieniami wejście modelu jest identyczne; deterministyczne wyniki/rankingi nie zmieniają się. Liczba przypadków regresji: 0.                                   | Zmienione wejście, wynik lub ranking bez zaakceptowanego wyjaśnienia.   |
| Wydajność                    | Po 30 rozgrzanych pomiarach p95 odczytu/zapisu nie przekracza baseline o więcej niż 10% i pozostaje w istniejącym SLA; liczba timeoutów/deadlocków: 0.                                                       | Przekroczony próg, SLA albo jakikolwiek timeout/deadlock w próbie.      |

GO wymaga przejścia każdej bramki dla obu modułów. Wyników jednego modułu nie wolno używać jako zastępstwa dla drugiego. Testy CI nie zastępują parytetu na pełnej kopii danych.

### Granice sąsiednich modułów

- **Oferty:** liczba i wartości już relacyjnych pozycji ofert pozostają identyczne; pilot zamówień nie tworzy ani nie usuwa rekordów ofert. Nowe zamówienie otrzymuje własne ID, a klucz źródłowej pozycji oferty pozostaje bez zmian. NO-GO: dowolna różnica danych oferty albo użycie jej klucza jako `ID_PZK`.
- **Zlecenia produkcyjne:** wartości referencji `orderId`, `offerId`, `wellId`, `elementIndex` i `elementKey` pozostają identyczne. NO-GO: zmiana istniejącego linku albo propagowanie `ID_PZK` do produkcji bez potwierdzonej reguły biznesowej.
- **Pozostałe relacyjne moduły:** jeżeli nie są objęte zaakceptowanym pilotem, ich liczby rekordów i wartości nie zmieniają się; migracji nie uruchamia się bez potwierdzonej potrzeby. NO-GO: jakakolwiek zmiana poza zakresem.

### Transfer importowy i cykl życia ID

Pliki transferowe obu modułów przekazują `order.id` do `PUT /api/orders-rury` lub `PUT /api/orders-studnie`. Na podstawie istniejącego zapisu API i testów obowiązuje następująca granica:

- Jeżeli `order.id` wskazuje istniejący lokalny nagłówek, import jest aktualizacją tego zamówienia. Backend zachowuje `ID_PZK` pozycji dopasowanych przez `uid`/`well.id`, a pozycjom rzeczywiście nowym nadaje świeże ID.
- Jeżeli nagłówek o tym `order.id` nie istnieje lokalnie, API tworzy nagłówek; lokalne `ID_PZK` są nadawane przez PostgreSQL, niezależnie od wartości `ID_PZK` przesłanych w pliku.
- Kopiowanie zamówień do oferty używa nowego UUID nagłówka i nowego numeru handlowego. Zachowane `uid`/`well.id` służą do identyfikacji źródłowej pozycji, ale każda pozycja nowego nagłówka dostaje odrębne lokalne `ID_PZK`.

Znaczenie jest wyznaczone przez działający przepływ API: plik z istniejącym lokalnym `order.id` odtwarza/aktualizuje tę tożsamość; klon oferty lub import do nieistniejącego nagłówka tworzy nowe zamówienie. Import pliku z kolidującym `order.id` aktualizuje istniejący nagłówek zgodnie z obecnym zachowaniem. Nie zmieniaj automatycznie identyfikatora nagłówka ani referencji produkcyjnych.

## Rollback po zapisach po cutoverze

Rollback nie może przywracać starego backupu nad nowszymi zapisami. Po decyzji o rollbacku należy:

1. Zatrzymać wszystkie writery i potwierdzić brak aktywnych zapisów.
2. Wykonać nowy backup PostgreSQL 18 i zachować go jako punkt odzysku.
3. Uruchomić odwróconą projekcję z tabel pozycji, szczegółów i tabel potomnych do formatu JSON oczekiwanego przez poprzednią wersję aplikacji. Odwrotna projekcja musi zachować wszystkie pola, NULL-e, kolejność i wartości, a `ID_PZK` pozostawić w JSON.
4. Porównać liczbę nagłówków/pozycji/podpozycji, pola, kolejność, ceny, kalkulacje, API i wydruki z relacyjnym źródłem; kryteria rozbieżności są takie same jak przy GO.
5. Dopiero po zerowym diffie danych wdrożyć poprzednią wersję aplikacji. Nie odtwarzać starszego dumpa zamiast projekcji; zachować nieużyte numery z sekwencji.

Do czasu implementacji i udanego drillu odwróconej projekcji rollback aplikacyjny po nowych zapisach jest **NO-GO**. Samo odtworzenie starego dumpa nie jest bezpiecznym rollbackiem.

## Zakres dostępnego inwentarza

Archiwalny manifest `docs/plans/2026-12-02-audit-archive-json-inventory.json` wykazuje historyczne pola poza bieżącym DTO, m.in. `well.uwagi`, `warehouse`, `wellHeight`, `config.autoAdded`, `config.height`, zamrożone ceny i nazwy, `przejscia.id`, `displayIndex`, `tempCategory`, `spadekKineta` i `spadekMufa`. Część pól ma też charakter cache/telemetrii. Manifest jest agregatem archiwum audit i nie zastępuje pełnego, wersjonowanego inwentarza wszystkich zamówień.

Manifest z izolowanego PostgreSQL 18.7 (`docs/plans/2026-12-02-local-test-json-field-inventory.json`) obejmuje 371 kolumn, ale obecnie zawiera tylko 1 historyczne zamówienie studni i 0 zamówień rur. Jest więc dowodem działania skanera, nie reprezentatywną kopią do GO. Brak wartości źródłowych w manifestach jest celowy; porównania wartości wykonuj bez zapisywania danych klienta w artefaktach.

## Ochrona pól przy zapisie zamówienia studni

Frontendowe DTO i obserwacyjna allowlista backendu zachowują teraz zidentyfikowane pola historii: `well.uwagi`, `warehouse`, `wellHeight`, `wkladka`; `config.autoAdded`, `height`, `_addedAt`; oraz `przejscia.id`, `displayIndex`, `tempCategory`, zamrożone ceny/nazwy wiercenia i przejścia, DN wiercenia oraz pola `spadekKineta`/`spadekMufa`. Tablice zachowują dotychczasową kolejność.

`config.isPlaceholder` pozostaje wycięte z DTO: kod przeciągania tworzy tę flagę tylko na czas drag-and-drop i czyści ją przy końcu przeciągania; zapis chwilowego stanu mógłby odtworzyć placeholder zamiast normalnego komponentu. Cache `_xp` również pozostaje wycięty. Pozostałe historyczne pola wymagają pełnej klasyfikacji z kopii źródłowej; nie traktuj obecnej allowlisty jako kompletnego inwentarza.

Wersja runtime i ten skrypt są przygotowane w lokalnym checkoutcie. Ten runbook nie został wykonany na produkcji i nie stanowi zgody na operacje produkcyjne.

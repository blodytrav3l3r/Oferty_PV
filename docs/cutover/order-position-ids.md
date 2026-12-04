# Backfill ID_PZK pozycji zamówień

## Zakres bieżącej przebudowy testowej

Właściciel potwierdził, że wszystkie dostępne bazy S.O.K. są testowe i że jedynymi danymi wymagającymi trwałego zachowania są kompletne cenniki. Pozostałe rekordy mogą zostać pominięte w czystej bazie docelowej. Brak pełnego historycznego dumpa lub historycznego high-water nie blokuje implementacji ani testów na tej bazie.

Kopie cenników z dwóch lokalnych PostgreSQL 18.7 należy zachować i odtwarzać oddzielnie: mają różne identyfikatory wersji i niezerowe zbiory rekordów. Zanim zostaną połączone w jednej bazie, należy potwierdzić brak kolizji kluczy, zgodność zależności i wyników kalkulacji. Udany restore drill każdej kopii jest warunkiem usunięcia lub przebudowy źródłowych baz testowych.

Powyższe nie stanowi zgody na operacje produkcyjne. Produkcyjny cutover pozostaje osobną bramką i wymaga sprawdzenia restore-resistant high-water oraz rollbacku nowych zapisów.

Skrypt `backfill:order-position-ids` uzupełnia wspólną tożsamość dla istniejących pozycji rur i studni. Odczytuje `items[]`/`wells[]`, zachowuje wszystkie pozostałe pola dokumentu i przypisuje identyfikatory przez sekwencję PostgreSQL. Importowane wartości `ID_PZK` są zastępowane lokalnymi. Skrypt odmawia pracy, jeśli `DATABASE_URL` nie wskazuje lokalnej bazy `_test`/`_test_db`.

## Przebieg lokalny / przed cutoverem

1. Odtwórz zweryfikowaną kopię PostgreSQL 18 do izolowanej bazy `_test`; zapisz checksum, źródło, czas i wersję schematu. Nie wykonuj audytu na produkcyjnym URL.
2. Zatrzymaj zapisy aplikacji w uzgodnionym oknie serwisowym. Sprawdź, że żaden writer nie działa podczas backfillu.
3. Uruchom dry-run: `npm run backfill:order-position-ids`. Domyślnie niczego nie zapisuje. Raportuje znormalizowane ścieżki pól, typy, NULL-e, liczbę wystąpień i dokumentów zawierających ścieżkę; dynamiczne klucze map są redagowane. Kontynuuje skan i zlicza SQL NULL, błędny JSON/root, brak lub zły kształt `items[]`/`wells[]`, błędne pozycje, powielone klucze, ryzyko zmiany precyzji liczb, nieznane mapy oraz limity (1 000 000 znaków dokumentu, 128 poziomów zagnieżdżenia, 100 000 węzłów). Każdy zgłoszony problem blokuje `--apply` i wymaga klasyfikacji przed zapisem.
4. Po zatwierdzeniu raportu uruchom na izolowanej kopii: `npm run backfill:order-position-ids -- --apply --maintenance-window-confirmed`. Cel nie-testowy wymaga osobnego, zatwierdzonego narzędzia i GO; bieżący skrypt nie zapisuje do produkcji.
5. Skrypt zapisuje każdą pozycję w osobnej transakcji, następnie odczytuje mapowanie z tabel relacyjnych i weryfikuje bezpieczną liczbę całkowitą dla każdej pozycji. Można go ponowić po błędzie; istniejące mapowania są zachowywane, a zużyte numery sekwencji nie są odzyskiwane.
6. Porównaj liczbę pozycji, kolejność i pełny payload przed/po oraz uruchom testy parytetu API, kalkulacji, wydruków i AI/ML. Ten runbook nie zatwierdza jeszcze produkcyjnego cutoveru.

## Warunki GO/NO-GO przed produkcją

- **NO-GO dla produkcyjnego cutoveru:** kod trwałego high-water zewnętrznego rejestru CAS jest zaimplementowany, ale nie został skonfigurowany ani zweryfikowany z docelowym dostawcą; wymagane są provider conformance i restore drill.
- **NO-GO dla produkcyjnego cutoveru:** nie wykonano rollback drill, który odtwarza zapisy powstałe po przełączeniu aplikacji.
- Brak pełnej kopii historycznych rekordów nie blokuje czystej przebudowy testowej. Implementacja nadal musi odwzorować obsługiwane pola i zachowanie na podstawie aktualnego kodu, kontraktów API, walidatorów, testów i dostępnych artefaktów; danych testowych przeznaczonych do wyczyszczenia nie backfillujemy.

### Trwały high-water dla `ID_PZK`

Sekwencja PostgreSQL nie cofa `nextval()` przy rollbacku transakcji, więc rollback i usunięcie pozycji nie powodują ponownego użycia numeru. Odtworzenie starszego dumpa może jednak przywrócić starszy stan sekwencji; `MAX(ID_PZK)` z istniejących wierszy nie uwzględnia numerów zużytych przez rollbacki ani usunięte rekordy.

Runtime korzysta z sekwencji PostgreSQL `order_positions_ID_PZK_seq` w osobnej bazie wskazanej przez `ID_PZK_ALLOCATOR_DATABASE_URL`. Rola runtime nie ma bezpośredniego prawa do sekwencji; może wywołać wyłącznie funkcję `SECURITY DEFINER`, która podnosi lokalną sekwencję co najmniej do zewnętrznego high-water. Aplikacja zwraca numer dopiero po warunkowym zapisie nowego high-water do obiektu S3-compatible. Brak rejestru, błąd zapisu lub konflikt, którego nie uda się rozstrzygnąć, blokuje nową pozycję; nie ma fallbacku.

Przy pierwszym provisioningu świeżego środowiska administrator ustawia `ID_PZK_HIGH_WATER_S3_*` i jawnie uruchamia `npm run id-pzk-allocator:initialize` z głównym `DATABASE_URL`, runtime URL-em alokatora oraz osobnym `ID_PZK_ALLOCATOR_ADMIN_DATABASE_URL`. Skrypt tworzy bazę/sekwencję tylko dla nowego alokatora, a następnie tworzy obiekt high-water tylko przez `If-None-Match: *`; istniejący obiekt nigdy nie jest nadpisywany. Wartość początkowa uwzględnia legacy sekwencję i maksimum istniejących `order_positions.ID_PZK`. Zwykły bootstrap i restore nie inicjalizują ani nie cofają obiektu; przywracanie wymaga zatrzymania writerów i sprawdzenia high-water przed startem.

S3-compatible rejestr jest poza domeną backupów PostgreSQL, więc nie cofa się razem z odtworzeniem klastra. Gwarancja obowiązuje tylko dla wybranego dostawcy, który rzeczywiście zapewnia trwały zapis i atomowe `If-Match`/`If-None-Match`; ogólna etykieta S3-compatible nie potwierdza zgodności. Uprawnienia aplikacji ogranicz do odczytu i warunkowego zapisu jednego klucza, bez `DeleteObject`; skonfiguruj wersjonowanie/retencję i ochronę przed usunięciem po stronie dostawcy. Jeśli obiekt zaginie albo dostawca przywróci starszą wersję, wstrzymaj zapisy, odtwórz najwyższą wartość z wiarygodnego źródła, a potem wykonaj kontrolę i restore drill. Nie uruchamiaj ponownie inicjalizatora.

Generator musi przerwać alokację po `Number.MAX_SAFE_INTEGER`; nie wolno zawijać, resetować ani konwertować większego `BIGINT` na niebezpieczną liczbę JavaScript. Osobna baza alokatora, zewnętrzny rejestr CAS, polityka instalatora i testy aplikacyjne są zaimplementowane. Nie wykonano migracji ani restore drillu produkcyjnej bazy.

Implementacja CAS i testowy S3-compatible endpoint są w repozytorium; testowy endpoint nie dowodzi zgodności produkcyjnego dostawcy. Produkcyjny GO pozostaje **NO-GO** do czasu wskazania konkretnej usługi, bucketu/endpointu, IAM/credentials, polityki nieusuwalności obiektu i wykonania testu zgodności oraz restore drill na celu.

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
- **Zlecenia produkcyjne:** wartości referencji `orderId`, `offerId`, `wellId`, `elementIndex` i `elementKey` pozostają identyczne. Dla PZ pochodzącego z pozycji zamówienia studni `production_orders_rel.ID_PZK` ma wskazywać tę samą pozycję przez złożony klucz `ID_PZK + orderId + wellId`; dla PZ bez takiej pozycji pozostaje `NULL`. To referencja do zamówienia, a nie odrębny numer nadany zleceniu. NO-GO: zmiana istniejącego linku albo niezgodność klucza referencyjnego.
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

`npm run rollback` jest obecnie fail-closed: tryb `--dry-run` pokazuje NO-GO, a wykonanie kończy się błędem przed zmianą kodu lub bazy. Nie przywraca backupu automatycznie. Odblokowanie wymaga odwróconej projekcji oraz drillu zachowania wszystkich zapisów.

## Zakres dostępnego inwentarza

Archiwalny manifest `docs/plans/2026-12-02-audit-archive-json-inventory.json` wykazuje pola poza bieżącym DTO, m.in. `well.uwagi`, `warehouse`, `wellHeight`, `config.autoAdded`, `config.height`, zamrożone ceny i nazwy, `przejscia.id`, `displayIndex`, `tempCategory`, `spadekKineta` i `spadekMufa`. Część pól ma też charakter cache/telemetrii. Traktuj to jako dowód zakresu struktur, nie wymóg backfillu danych przeznaczonych do wyczyszczenia.

Manifest z izolowanego PostgreSQL 18.7 (`docs/plans/2026-12-02-local-test-json-field-inventory.json`) obejmuje 371 kolumn, ale zawiera tylko 1 zamówienie studni i 0 zamówień rur. Jest dowodem działania skanera, nie reprezentatywnym zestawem testowym. Brak wartości źródłowych w manifestach jest celowy. Przygotuj reprezentatywne dane testowe dla regresji; nie wymagaj historii rekordów przeznaczonych do wyczyszczenia.

## Ochrona pól przy zapisie zamówienia studni

Frontendowe DTO i obserwacyjna allowlista backendu zachowują teraz zidentyfikowane pola historii: `well.uwagi`, `warehouse`, `wellHeight`, `wkladka`; `config.autoAdded`, `height`, `_addedAt`; oraz `przejscia.id`, `displayIndex`, `tempCategory`, zamrożone ceny/nazwy wiercenia i przejścia, DN wiercenia oraz pola `spadekKineta`/`spadekMufa`. Tablice zachowują dotychczasową kolejność.

`config.isPlaceholder` pozostaje wycięte z DTO: kod przeciągania tworzy tę flagę tylko na czas drag-and-drop i czyści ją przy końcu przeciągania; zapis chwilowego stanu mógłby odtworzyć placeholder zamiast normalnego komponentu. Cache `_xp` również pozostaje wycięty. Pozostałe historyczne pola wymagają pełnej klasyfikacji z kopii źródłowej; nie traktuj obecnej allowlisty jako kompletnego inwentarza.

Wersja runtime i ten skrypt są przygotowane w lokalnym checkoutcie. Ten runbook nie został wykonany na produkcji i nie stanowi zgody na operacje produkcyjne.

## Checkpoint cenników lokalnych PostgreSQL 18.7 (2026-12-03)

Utworzono pełne archiwa oraz niezależne archiwa sześciu tabel cennikowych dla obu dostępnych baz. Archiwa mają format Custom i poprawny TOC `pg_restore --list`. Każde archiwum cenników odtworzono do nowej bazy scratch na tym samym lokalnym PostgreSQL 18.7; dla każdej z sześciu tabel porównano liczbę wierszy i MD5 kanonicznego strumienia rekordów źródło↔restore. Wszystkie wyniki są identyczne.

| Źródło     | Wersje | Rury | Studnie | PRECO konfiguracje | PRECO kinety | PRECO zakresy | SHA-256 archiwum cenników                                          |
| ---------- | -----: | ---: | ------: | -----------------: | -----------: | ------------: | ------------------------------------------------------------------ |
| `sok`      |      4 |   95 |   1 380 |                  5 |           54 |           179 | `E157F2D6A05CB69452C2D7C8CAF7C68FC61E6AB561641517A867DD28B6CD23D8` |
| `sok_test` |      3 |   95 |     690 |                  5 |           54 |           179 | `297A5358D332DB78CEF759DA861BC4A567784A1DCE081712471F3756DACCD94F` |

Zbiory mają różne identyfikatory wersji i rekordów (brak wspólnych PK w tych sześciu tabelach). Zachowano je jako dwa osobne, odtwarzalne zestawy; połączenie w jeden katalog wymaga jeszcze testu FK, aktywnych wersji i kalkulacji. Źródłowe bazy pozostały nietknięte. Archiwa i kopie seedów są w ignorowanym przez Git `data/backups/pre-relational-20261203/`; SHA-256 kopii seedów są zapisane w lokalnym checkpointcie planu.

Ten checkpoint potwierdza odtwarzalność kopii cenników, ale nie oznacza jeszcze czystej docelowej bazy, zaimportowania obu zestawów, porównania kalkulacji ani zgody na usunięcie źródeł.

## Checkpoint ID_PZK — 2026-12-04

- Baza kodu: lokalny `main`, stan wyjściowy `2e0e5ceb15824ec2d1a2466eb25a64b77f9abdc0`, równy `origin/main` przed tym checkpointem. Istniejące `docs/AUDIT.md` i `deliverables/` pozostają poza zmianami.
- Poprawione: batch/PUT/PATCH UI nadają stabilne `uid`/`well.id` brakującym nowym pozycjom przed zapisem, zachowują je po błędzie odpowiedzi i dopinają `ID_PZK` wyłącznie po dokładnym kluczu. Istniejący ID bez klucza oraz powielone klucze blokują zapis.
- Poprawione: single GET i listy zamówień przerywają projekcję, gdy relacyjne ID istnieją, lecz JSON ma brakującą tablicę, niepasujący, pusty, powielony albo niekompletny klucz. Nieobiektowe elementy JSON są odrzucane błędem także dla historycznych dokumentów bez rekordów ID_PZK, zamiast znikać z odpowiedzi. Pozostałe historyczne dokumenty bez rekordów ID_PZK zachowują dotychczasową odpowiedź.
- Poprawione: PATCH studni zwraca mapowanie ID_PZK po zapisie; projekcja studni używa indeksu kluczy zamiast wyszukiwania liniowego dla każdej pozycji.
- Bezpieczeństwo rollbacku: automatyczne odtwarzanie starego dumpa było ryzykowne; rollback jest teraz fail-closed do czasu implementacji odwróconej projekcji oraz zaliczenia drillu. Baza nie jest cofana automatycznie.
- Weryfikacja: 12 testów ID_PZK (backend i frontend: batch rur/studni, PATCH, single PUT, projekcja legacy i ponowny zapis), 4 testy zgodności GET oraz 13 testów share-runtime przechodzą razem (29/29). Backend/frontend typecheck, lint zmienionych plików, Prettier, `git diff --check` i `version:check` przechodzą. Lokalny `sok_test` zastosował 16 migracji w izolowanych schematach. Nie wykonano migracji/backfillu ani zapisu do produkcyjnej bazy.
- CI/CD dla `3e09d81428ccb3bd33e15ac37b1af599818dda93` zakończył się statusem `success`; wszystkie joby blokujące, w tym pełny Jest, przeszły, CodeQL też przeszedł, a produkcyjny deploy został pominięty. Raportowy `E2E — extended regressions` zakończył się błędem w `draftLoopProof`: po F5 szkic nie zawiera części pustych pól formularza (`clientAddress`, `clientEmail` itd.), które zwraca bieżący formularz. Pierwsza różnica jest w `fields`, przed porównaniem `wells`; wymaga osobnego sprawdzenia draft recovery i nie wskazuje na błąd ID_PZK.
- Pozostaje NO-GO: potwierdzenie dostawcy i restore drill trwałego high-water w docelowym środowisku, odwrócona projekcja i rollback drill oraz pełne kryteria parytetu/cutoveru. Ryzyka precyzji XLSX i autoryzacji źródłowego zamówienia opisano i zweryfikowano w uzupełnieniu poniżej.

### Uzupełnienie audytu ID_PZK — 2026-12-04

- Zewnętrzny eksport XLSX zapisuje `ID_PZK` jako tekst, zachowując dokładnie `9007199254740991` po rzeczywistym zapisie i odczycie przez vendored SheetJS. JSON 1:1 pozostaje bez zmian. Test importu Studni potwierdza, że `ID_PZK` z pliku nie jest zaufane ani kopiowane do nowej pozycji.
- Powiązanie zlecenia produkcyjnego ze studnią zamówienia klienta sprawdza prawo odczytu w tej samej transakcji dla obu endpointów (POST i batch PUT): właściciel, `pro`/podwładny, administrator, jawne udostępnienie oraz udostępniona oferta źródłowa. Brak zamówienia i brak dostępu zwracają nierozróżnialne 404; brak pozycji nadal kończy się konfliktem 409.
- Regresje obejmują maksymalny bezpieczny numer XLSX, import Studni, brak dostępu do źródła, ścieżkę właściciela, `pro`, administratora, jawne i odziedziczone udostępnienie, retry Idempotency-Key, rollback całego batcha oraz zachowanie istniejącego zapisu po zablokowanym rollbacku. Po ponownym uruchomieniu: 6 zestawów, 108 testów PASS; backend/frontend typecheck i lint PASS, Prettier, `version:check` i `git diff --check` PASS.
- Integracyjny test alokatora używa dwóch odrębnych, tymczasowych baz PostgreSQL 18 w tym samym testowym klastrze (główna + alokator): 48 współbieżnych ID z dwóch klientów jest unikalnych, granica `MAX_SAFE_INTEGER` kończy się kontrolowanym błędem, a bootstrap blokuje widoczny stale allocator high-water poniżej stanu bazy głównej, a odrzucony rollback pozostawia zapisany wiersz nietknięty. Test nie modyfikuje schematu workerów i usuwa obie bazy. To potwierdza działanie funkcjonalne, ale nie niezależność domen awarii ani wykrywanie, gdy z obu backupów znikną wydane/usunięte numery.
- Zmiany wykonano bezpośrednio na lokalnym `main` w `I:\GitHub\Oferty_PV`; istniejące `docs/AUDIT.md` i `deliverables/` pozostają nietknięte. Baza użyta w testach to izolowane schematy `sok_test`; nie uruchamiano migracji/backfillu na produkcji.
- Weryfikacja deployu: repozytoryjne i środowiskowe listy GitHub Actions Variables są puste, właściciel repozytorium jest kontem użytkownika, a workflow uruchamia produkcyjny deploy wyłącznie dla `vars.RENDER_DEPLOY_ENABLED == 'true'`; push etapu nie uruchomił produkcyjnego deployu.

#### Checkpoint trwałego high-water S3 (2026-12-04)

- Runtime używa CAS przez S3-compatible object store i PostgreSQL SECURITY DEFINER; rola runtime nie ma bezpośredniego USAGE do sekwencji. Jednorazowy initializer bierze maksimum legacy sekwencji i istniejących ID, zapisuje obiekt przez If-None-Match: * i odrzuca jego nadpisanie. Niepełna para kluczy S3 jest błędem konfiguracji, a utrata odpowiedzi po przyjętym PUT pozostawia high-water podniesiony.
- Weryfikacja etapu: 5 zestawów, 48 testów PASS (idPzkAllocator.postgres, idPzkHighWaterS3, orderOfferLinkAccess, backfillOrderPositionIds, workflowStatus); obejmuje dwa równoległe procesy alokatora, 48 równoczesnych żądań, zakaz bezpośredniego nextval, MAX_SAFE_INTEGER, stale sequence recovery, jednorazową inicjalizację, CAS oraz utraconą odpowiedź. typecheck, lint zmienionych plików, Prettier, licencje, testy instalatora i version:check PASS.
- Ograniczenia: fake S3 nie potwierdza zachowania docelowego dostawcy; brak endpointu/bucketu i poświadczeń, więc nie wykonano provider conformance ani restore obiektu S3. Rzeczywisty backup/restore PostgreSQL 18 w izolowanym kontenerze przeszedł: 16 migracji, archiwum custom `pg_dump`, `pg_restore`, zachowany sentinel i sekwencja `ID_PZK=1500`; bazy scratch oraz dump usunięto. Dodatkowy drill ID_PZK wykonał kopie obu baz przy high-water `0`, przydzielił `1–3`, odtworzył starsze kopie głównej bazy i alokatora, zachował zewnętrzny obiekt fake S3, ponownie zastosował grants/weryfikację alokatora i uzyskał `4` (`order_positions_ID_PZK_seq=4:true`, S3 high-water `4`). To potwierdza przepływ z testowym endpointem, nie zgodność dostawcy docelowego. Nie wykonano produkcyjnego cutoveru; NO-GO pozostaje do czasu konfiguracji dostawcy i potwierdzenia jego warunkowych zapisów/trwałości.
- Drill rollbacku po nowym zapisie na izolowanym PostgreSQL 18 zapisał sentinel, wywołał guard `rollbackSteps('docker', 'v1.68.1')`, otrzymał oczekiwane `Rollback NO-GO` i potwierdził zachowanie sentinela. Nie odtworzono starszego dumpa. To dowodzi fail-closed dla destrukcyjnego rollbacku, ale nie potwierdza rollbacku samej aplikacji; taki rollback pozostaje wyłączony, a właściwą ścieżką jest naprawa do przodu.
- Regresja wydruków zleceń: test productionPrintCount.test.ts miał 5 błędów, ponieważ fixture nie modelował odczytu właściciela zamówienia źródłowego wymaganym przez powiązanie ID_PZK. Uzupełniono mock; zestaw przeszedł 13/13.
- Końcowe `npm run validate`: exit 0. Typecheck, frontend typecheck, lint, dokumentacja, JSON architecture guard, testy migracji, 708 suite’ów głównego Jest (7157 PASS, 3 SKIPPED), test cennika, instalator Linux i load metrics zakończyły się powodzeniem; migracje: 8 PASS, 1 SKIPPED (brak lokalnego `pg_dump/pg_restore`).

## Checkpoint czystej bazy testowej i rozbieżności cenników (2026-12-03)

Utworzono `sok_relational_canonical_test` w lokalnym PostgreSQL 18.7. Wszystkie 13 migracji Prisma zastosowało się od zera; `prisma migrate status` potwierdza aktualny schemat. Zaimportowano wyłącznie sześć tabel cenników z `sok`, bez danych zamówień/użytkowników. Dla każdej tabeli porównano ID i hash każdego wiersza źródło↔cel; 4 wersje i 1 717 wierszy zgadzają się dokładnie.

`npm run prices:verify` kończy się powodzeniem w trybie zwykłym, ale zgłasza istniejący dryf aktywnego cennika studni względem seedów: 275 różnic w `Sv7-20261109`. Tryb `--strict` kończy się błędem dla tych różnic. Nie zmieniano danych: kopia w bazie docelowej jest dokładna względem źródła `sok`, a pakiet instalacyjny nadal zgadza się z seedami. Parytetu kalkulacji nie uznajemy za zweryfikowany; trzeba ustalić właściwy wzorzec z aktualnej bazy i odtworzyć go w testach.

Osobny merge drill obu zestawów cenników spełnił FK i zachował 7 wersji oraz 2 736 pozycji, ale `sok_test` wnosi trzy nowsze `APPROVED` baseline’y. Te stają się ACTIVE po połączeniu i nie zgadzają się z seedami. Dlatego nie używać połączonego scratch DB jako aplikacyjnej bazy docelowej. Zestaw `sok_test` pozostaje zachowany w oryginalnej bazie, niezależnym archiwum i odtworzonej bazie scratch. Oba zestawy nie są scalane do aktywnego katalogu bez decyzji wyznaczonej na podstawie parytetu kalkulacji.

Na czystej bazie wykonano `studnieOrderBlobRoundtrip` (2/2), a osobno testy API i migracji ID_PZK (3 suite’y, 31/31), JSON guard (42/42), `test:docs`, `version:check` i migracje Prisma. Po testach publiczne tabele zamówień i pozycji były puste; cztery wersje cenników pozostały. Nie zmieniano danych w bazach źródłowych.

Stan: czysta baza jest przygotowana do dalszych testów schematu i aplikacji, lecz bramka parytetu kalkulacji pozostaje **NO-GO**. Źródła i archiwa pozostają nietknięte.

## Relacyjne podpozycje konfiguracji studni (2026-12-03)

W tabelach `studnie_order_position_configs` oraz `studnie_order_position_transitions` zapisujemy elementy `config[]` i `przejscia[]` z zachowaniem kolejności (`ordinal`), wartości oraz rozróżnienia pola pominiętego i jawnego `null`. Tabele podrzędne wskazują wspólne `ID_PZK` i nie otrzymują własnego ID_PZK. Dane te są odtwarzane do dotychczasowego kształtu API; blob zamówienia przechowuje pola studni poza `ID_PZK` i tymi dwiema tablicami. Migracja dodaje FK kaskadowe, klucze złożone `(ID_PZK, ordinal)` i kontrole wariantów typów mieszanych.

Backend waliduje strukturę podpozycji i zapisuje nagłówek, tożsamość pozycji, szczegóły i podpozycje atomowo. PATCH bez `wells` pozostawia pozycje i podpozycje bez zmian; jawne `wells` niebędące tablicą kończy się HTTP 400. Test regresyjny obejmuje zachowanie konfiguracji przy PATCH statusu i odrzucenie `wells: null`.

Weryfikacja etapu: test API round-trip studni i test migracji `orderPositions.test.ts` na izolowanym PostgreSQL 18, `npm run typecheck`, `npm run lint`, `npm run test:architecture-json` (42 testy), `npx prisma validate` i `npm run version:check`. Pełna bramka GO dla migracji danych, wydruków, kalkulacji, AI/ML i wydajności nadal pozostaje otwarta; ten etap nie wykonuje backfillu ani cutoveru.

## Checkpoint stabilizacji testu migracji ID_PZK (2026-12-04)

- CI run `47294195600` dla `671db06b` wykazał flakiness testu `production order position identity migration`: przebiegi `passed | failed | passed`. PostgreSQL podał `could not open relation with OID` podczas odczytu `pg_indexes`; równoległe testy usuwały izolowane schematy, a widok próbował odtworzyć definicję indeksu przez `pg_get_indexdef`.
- Test sprawdza teraz indeks przez `pg_index`, `pg_class`, `pg_namespace` i `pg_attribute`, bez globalnego widoku `pg_indexes`; weryfikuje dokładną kolejność i liczbę kolumn oraz indeks nieunikalny, nieczęściowy i bez wyrażeń. Migracja i kod aplikacji nie uległy zmianie.
- Lokalny test `tests/migrations/productionOrderPosition.test.ts` przeszedł trzy razy po usunięciu `pg_indexes` oraz raz po doprecyzowaniu asercji. Prettier, ESLint, `version:check` i `git diff --check` przeszły. Nowy CI dla poprawki oczekuje na push.
- Produkcyjny cutover i zapis do produkcyjnej bazy nie zostały wykonane.

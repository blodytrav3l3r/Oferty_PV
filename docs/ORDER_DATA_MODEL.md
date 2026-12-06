# Model danych zamówień S.O.K.

Dokument opisuje strukturę zamówień zapisywaną obecnie przez S.O.K. — zarówno zamówienia rur, jak i studni. To opis aktualnego kodu, nie osobny kontrakt API dla systemu zewnętrznego. Pola i przykłady poniżej służą do mapowania danych; pola biznesowe nadal mogą być rozszerzane.

Zakres przebudowy testowej obejmuje czystą bazę PostgreSQL 18. Wszystkie dostępne bazy są testowe; trwale zachowujemy wyłącznie kompletne dane cenników, a pozostałych rekordów historycznych nie backfillujemy. To nie ogranicza zachowania obsługiwanych pól ani funkcji: mapowanie relacyjne ma wynikać z bieżących producentów, konsumentów, walidatorów, kontraktów API i testów. Produkcyjny cutover ma osobne bramki restore i rollbacku.

## Najważniejsze odpowiedzi

- Nagłówki zamówień nadal przechowują w kolumnie tekstowej `data` JSON z polami, które nie zostały przeniesione do relacji. `ID_PZK` pozycji jest przechowywany w relacyjnej tabeli `order_positions`; dane podpozycji `config[]` i `przejscia[]` studni są przechowywane w relacyjnych tabelach potomnych.
- **Rury:** pozycje API są w `items[]`. Każda pozycja otrzymuje numeryczne `ID_PZK`; payload pozostałych pól `items[]` pozostaje w `data`, a `order_positions` i `rury_order_positions` utrwalają tożsamość, typ, nagłówek, klucz źródłowy i kolejność.
- **Studnie:** pozycje API są w `wells[]`. Pola studni poza `ID_PZK`, `config[]` i `przejscia[]` pozostają w JSON nagłówka. Tożsamość studni jest relacyjna, a `config[]` i `przejscia[]` mają własne tabele z numerem porządkowym oraz metadanymi obecności pól, dzięki czemu odczyt odtwarza kolejność i rozróżnia brak pola od `null`.
- `ID_PZK` jest wspólną pulą dla pozycji rur i studni. Edycja i zmiana kolejności zachowują numer; usunięcie i ponowne dodanie nadaje nowy. Zlecenie produkcyjne ma własne `id` i może wskazywać `ID_PZK` pozycji studni jako referencję źródła. `config[]`, `przejscia[]`, `well.id`, `uid`, `_elemId`, ID dokumentu i numer handlowy nie są zamienne z `ID_PZK`.

## Zapis i odczyt

```mermaid
flowchart LR
  A[Oferta i wybór użytkownika] --> B[Obiekt zamówienia w przeglądarce]
  B --> C[PUT /api/orders-rury lub /api/orders-studnie]
  C --> D[Walidacja i rozdzielenie pól]
  D --> E[(orders_rury_rel lub orders_studnie_rel)]
  E --> F[data: JSON w kolumnie tekstowej]
  E --> G[kolumny indeksowane: id, właściciel, oferta, status, data, wersja]
  G --> H[GET zwraca scalony obiekt zamówienia]
  F --> H
  D --> I[(order_positions: ID_PZK, typ, nagłówek, klucz źródłowy, kolejność)]
  I --> J[(rury_order_positions lub studnie_order_positions)]
  J --> K[(studnie_order_position_configs)]
  J --> L[(studnie_order_position_transitions)]
  K --> H
  L --> H
```

Trasy wymagają uwierzytelnienia. Listy pobiera `GET /api/orders-rury` lub `GET /api/orders-studnie`; pojedynczy dokument `GET /:id`. Zapis zbiorczy używa `PUT /` z ciałem `{ "data": [ ...zamówienia ] }`; dostępny jest też `PATCH /:id`. Przy zapisie serwer wyjmuje wybrane pola do kolumn, a pozostałe serializuje do `data`. Gdy brak `id`, serwer może nadać `crypto.randomUUID()`. Przy odczycie kolumny `id`, właściciela, powiązania z ofertą, statusu, daty, wersji i wersji cennika są źródłem prawdy względem ewentualnych kopii w JSON.

Źródła: [`schema.prisma`](../prisma/schema.prisma#L490), [`ruryOrders.crud.ts`](../src/routes/orders/ruryOrders.crud.ts#L46), [`studnieOrders.crud.ts`](../src/routes/orders/studnieOrders.crud.ts#L79), zapis rur w [`ruryOrders.crud.ts`](../src/routes/orders/ruryOrders.crud.ts#L183), zapis studni w [`studnieOrders.crud.ts`](../src/routes/orders/studnieOrders.crud.ts#L153), montowanie tras w [`mountRoutes.ts`](../src/mountRoutes.ts#L131).

## Schemat relacyjny bazy

| Tabela                               | Kolumny                                                                                               | Znaczenie                                                                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `orders_rury_rel`                    | `id` (PK), `userId`, `offerId`, `createdAt`, `status`, `data`, `version`, `pricelistVersionId`        | Nagłówek i JSON zamówienia rur; zawiera payload `items[]` poza relacyjnym `ID_PZK`.                                                  |
| `orders_studnie_rel`                 | `id` (PK), `userId`, `offerStudnieId`, `createdAt`, `status`, `data`, `version`, `pricelistVersionId` | Nagłówek i JSON zamówienia studni; `ID_PZK`, `config[]` i `przejscia[]` są dołączane z relacji.                                      |
| `order_positions`                    | `ID_PZK` (`BIGINT`, PK), `kind`, FK do jednego nagłówka, `sourceKey`, `ordinal`                       | Wspólna tożsamość pozycji, klucz źródłowy w obrębie nagłówka i kolejność. Ograniczenia PostgreSQL wymuszają właściwy typ i szczegół. |
| `rury_order_positions`               | `ID_PZK` (PK/FK), `kind='rury'`                                                                       | Szczegół typu rur; payload pól pozycji rur pozostaje w JSON nagłówka.                                                                |
| `studnie_order_positions`            | `ID_PZK` (PK/FK), `kind='studnie'`, `configState`, `transitionsState`                                 | Szczegół studni oraz stan tablic podpozycji (`missing`, `null` albo `array`).                                                        |
| `studnie_order_position_configs`     | `ID_PZK`, `ordinal`, kolumny allowlisty komponentu, `fieldPresence`                                   | Relacyjne elementy `config[]`, w kolejności; zachowują obecność pól i wartości skalarne.                                             |
| `studnie_order_position_transitions` | `ID_PZK`, `ordinal`, kolumny allowlisty przejścia, `fieldPresence`                                    | Relacyjne elementy `przejscia[]`, w kolejności; zachowują typy wybranych wartości mieszanych.                                        |

`data` jest kolumną tekstową z serializowanym JSON. Pozostaje tam payload nagłówka, payload pozycji rur oraz pola studni inne niż relacyjnie przechowywane `ID_PZK`, `config[]` i `przejscia[]`. Odczyt API łączy JSON nagłówka z tożsamością pozycji i podpozycjami relacyjnymi w kolejności `ordinal`. `fieldPresence` i stan tablic zachowują różnicę między brakiem właściwości, `null` i tablicą. Złożone klucze obce, discriminator i odroczony constraint trigger wymagają właściwego szczegółu rur albo studni na końcu transakcji; powiązanie nagłówka znajduje się tylko w `order_positions`. Schemat nie deklaruje relacji/kluczy obcych między zamówieniami a ofertami. `offerId` i `offerStudnieId` są kolumnami indeksowanymi, używanymi do powiązania dokumentu z ofertą.

Runtime rezerwuje `ID_PZK` przez sekwencję `BIGINT NO CYCLE` w osobnej lokalnej bazie PostgreSQL. Nowe pozycje dostają identyfikatory jednym wywołaniem batchowym. Zakres kończy się na `9007199254740991` (`Number.MAX_SAFE_INTEGER`). Wartość przesłana przez klienta lub plik importu nie jest źródłem prawdy. Błąd alokatora blokuje nowe ID. Zwykły restore głównej bazy nie cofa alokatora; przy odtworzeniu całego klastra trzeba zachować jego najnowszy stan. Utrata wszystkich aktualnych kopii lokalnego alokatora może uniemożliwić odzyskanie numerów zużytych przez usunięte pozycje lub wycofane transakcje. Szczegóły opisuje [runbook ID_PZK](cutover/order-position-ids.md) oraz [wdrożenie](DEPLOYMENT.md).

### ERD bieżącego modelu pozycji

```mermaid
erDiagram
  orders_rury_rel ||--o{ order_positions : zawiera
  orders_studnie_rel ||--o{ order_positions : zawiera
  order_positions ||--o| rury_order_positions : szczegol_rur
  order_positions ||--o| studnie_order_positions : szczegol_studni
  studnie_order_positions ||--o{ studnie_order_position_configs : config
  studnie_order_positions ||--o{ studnie_order_position_transitions : przejscia
  order_positions ||--o{ production_orders_rel : wskazuje_zrodlo

  orders_rury_rel {
    TEXT id PK
    TEXT data
  }
  orders_studnie_rel {
    TEXT id PK
    TEXT data
  }
  order_positions {
    BIGINT ID_PZK PK
    TEXT kind
    TEXT ruryOrderId FK
    TEXT studnieOrderId FK
    TEXT sourceKey
    INTEGER ordinal
  }
  rury_order_positions {
    BIGINT ID_PZK PK
    TEXT kind
  }
  studnie_order_positions {
    BIGINT ID_PZK PK
    TEXT kind
    TEXT configState
    TEXT transitionsState
  }
  studnie_order_position_configs {
    BIGINT ID_PZK FK
    INTEGER ordinal PK
    TEXT productId
    TEXT[] fieldPresence
  }
  studnie_order_position_transitions {
    BIGINT ID_PZK FK
    INTEGER ordinal PK
    TEXT productId
    TEXT tempCategory
    TEXT[] fieldPresence
  }
  production_orders_rel {
    TEXT id PK
    BIGINT ID_PZK FK
    TEXT orderId
    TEXT wellId
  }
```

CHECK, złożone FK i odroczony constraint trigger wymagają jednego szczegółu odpowiadającego `kind`; dokładnie jeden właściwy szczegół musi istnieć po `COMMIT`. Klucze główne tabel potomnych to `(ID_PZK, ordinal)`, a rekordy odczytuje się w kolejności `ordinal`. Wiersz `production_orders_rel` zachowuje własne `id`; jego `ID_PZK` jest opcjonalną referencją do pozycji studni, złożoną z `orderId` i `wellId`, a nie nowym numerem pozycji.

Tabela [`production_orders_rel`](../prisma/schema.prisma#L662) jest odrębnym typem dokumentu produkcyjnego. Ma własne `id` oraz pola łączące `orderId`, `wellId`, `elementIndex` i `elementKey`. Dla PZ tworzonego z pozycji zamówienia studni zapisuje referencję `ID_PZK`; nie nadaje nowego `ID_PZK` zleceniu ani komponentowi.

## Zamówienie rur

Identyfikator tworzony w przeglądarce ma obecnie postać `order_rury_<czas>`. Zamówienie jest budowane w `finalizeOrderFromOffer()` w [`public/js/rury/orderCrud.js`](../public/js/rury/orderCrud.js#L153), a jego pozycje są kopiowane z wybranych pozycji oferty.

Główne pola obiektu tworzonego przy złożeniu zamówienia:

| Pole                                                                                                                                                                                       | Zawartość                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                                                                                                                                                                       | ID zamówienia.                                                                                                                                                                                  |
| `offerId`, `offerNumber`, `orderNumber`                                                                                                                                                    | ID i numery oferty oraz zamówienia. Numer handlowy nie zastępuje technicznego `id`.                                                                                                             |
| `userId`, `userName`, `createdBy`, `organizationUnit`                                                                                                                                      | Właściciel/opiekun i jednostka organizacyjna.                                                                                                                                                   |
| `clientName`, `clientNip`, `clientNumber`, `clientAddress`, `clientContact`, `clientContacts`                                                                                              | Dane klienta i kontaktów; obecne są też pola zgodności wstecznej dla kontaktu.                                                                                                                  |
| `investName`, `investAddress`, `investContractor`, `investStreet`, `investPostalCode`, `investCity`, `investCountry`, `investLocationDescription`, `investContact`, `investContacts`       | Dane inwestycji i kontaktów.                                                                                                                                                                    |
| `items[]`                                                                                                                                                                                  | Pozycje zamówienia rur opisane poniżej.                                                                                                                                                         |
| `originalSnapshot`                                                                                                                                                                         | Migawka pozycji oraz danych źródłowych transportu oferty, np. `items`, `transportSourceItems`, `transportKm`, `transportRate`, `transportMode`, `transportCost` i czasem `transportAllocation`. |
| `transportKm`, `transportRate`, `transportMode`, `transportSeparate`, `transportCost`, `transportCount`, `externalTransportCost`, `transportAllocation`, `zabezpieczenieTransportuEnabled` | Ustawienia i kwoty transportu; niektóre pola są warunkowe lub pomijane, gdy wartość jest niezdefiniowana.                                                                                       |
| `notes`, `kartaBudowy`, `createdAt`, `updatedAt`                                                                                                                                           | Uwagi, karta budowy i znaczniki czasu.                                                                                                                                                          |

### Pozycja rur (`items[]`)

Każda pozycja jest kopią elementu oferty z dodatkowym `orderedQuantity`. W zależności od rodzaju produktu i historii dokumentu zawiera m.in. `uid`, `productId`, `quantity`, `unitPrice`, `discount`, `lengthM` oraz inne pola oferty. To **otwarty obiekt JSON**, nie zamknięty kontrakt o stałej liście pól. `orderedQuantity` jest ustawiane z istniejącego `orderedQuantity`, a w przeciwnym razie z `quantity` (z domyślnym `0`).

`uid` może identyfikować źródłową pozycję oferty: generator elementu rur nadaje wartości w formacie `rur_<czas>_<losowy fragment>`. Nie jest to osobny numer ID w bazie zamówień ani gwarancja klucza pozycji. Nowy odbiorca powinien zachować tę wartość, jeśli ją otrzyma, ale nie powinien zakładać, że występuje w każdym historycznym zamówieniu lub że jest ograniczona unikalnością w bazie.

Źródła: tworzenie zamówienia i migawki [`orderCrud.js`](../public/js/rury/orderCrud.js#L154), zapis HTTP [`orderCrud.js`](../public/js/rury/orderCrud.js#L19), tworzenie UID [`offerAddItems.js`](../public/js/rury/offerAddItems.js#L137), uzupełnianie UID dla starszych danych [`offerCrud.js`](../public/js/rury/offerCrud.js#L472), typy otwartego payloadu [`offerData.ts`](../src/types/offerData.ts#L126).

## Zamówienie studni

ID tworzone w przeglądarce ma obecnie postać `order_studnie_<czas>`. Zamówienie buduje `finalizeOrderFromOffer()` w [`public/js/studnie/orderCrud.js`](../public/js/studnie/orderCrud.js#L176). Wybrane studnie są najpierw przepuszczane przez `toOrderWellsDTO()`, który usuwa pola interfejsu i cache.

Główne pola obiektu tworzonego przy złożeniu zamówienia:

| Pole                                                                                                                                                                                 | Zawartość                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                                                                                                                                                                 | ID zamówienia.                                                                                                                                                                            |
| `offerId`, `offerNumber`, `number`, `orderNumber`, `date`                                                                                                                            | Powiązanie, numer oferty i zamówienia oraz data. W bazie powiązanie zapisuje się do kolumny `offerStudnieId`.                                                                             |
| `userId`, `userName`, `createdBy`, `organizationUnit`                                                                                                                                | Właściciel/opiekun i jednostka organizacyjna.                                                                                                                                             |
| `clientName`, `clientNip`, `clientNumber`, `clientAddress`, `clientContact`, `clientContacts`, `contactPerson`, `clientPhone`, `clientEmail`                                         | Dane klienta i kontaktów.                                                                                                                                                                 |
| `investName`, `investAddress`, `investContractor`, `investStreet`, `investPostalCode`, `investCity`, `investCountry`, `investLocationDescription`, `investContact`, `investContacts` | Dane inwestycji i kontaktów.                                                                                                                                                              |
| `notes`, `paymentTerms`, `validity`                                                                                                                                                  | Warunki i uwagi skopiowane z oferty.                                                                                                                                                      |
| `wells[]`                                                                                                                                                                            | Pełne studnie wraz z konfiguracją i przejściami — podstawowe źródło pozycji.                                                                                                              |
| `wellsExport[]`                                                                                                                                                                      | Płaska projekcja danych do list/eksportów, np. `name`, `dn`, `height`, `weight`, `zwienczenie`, `price`, `transportCost`, `totalPrice`. Nie zawiera pełnego `config[]` ani `przejscia[]`. |
| `totalWeight`, `totalNetto`, `originalTotalNetto`, `totalBrutto`, `wellDiscounts`                                                                                                    | Suma/waga i rabaty.                                                                                                                                                                       |
| `originalSnapshot`                                                                                                                                                                   | Migawka `slimWells` (streszczenie), `wellDiscounts` oraz parametrów transportu; nie jest drugą pełną kopią konfiguracji studni.                                                           |
| `transportKm`, `transportRate`, `transportMode`, `transportSeparate`, `kartaBudowy`, `createdAt`, `updatedAt`                                                                        | Transport, karta budowy i znaczniki czasu.                                                                                                                                                |
| `visiblePrzejsciaTypes`, `customPrzejsciaTypes`                                                                                                                                      | Ustawienia widoczności i typy własne przejść.                                                                                                                                             |

### Struktura studni i podpozycji

`wells[]` zawiera obiekty studni. DTO zapisuje tylko wskazane niżej pola z allowlisty; nazwy są polami JSON S.O.K.:

| Grupa                           | Pola                                                                                                                                                                                                                                                                             |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tożsamość i wymiary             | `id`, `ID_PZK`, `name`, `numer`, `dn`, `rzednaDna`, `rzednaWlazu`, `type`, `stycznaDn`                                                                                                                                                                                           |
| Magazyn i wariant               | `magazyn`, `magazynDennica`, `magazynNadbudowa`, `usytuowanie`, `psiaBuda`, `stycznaNadbudowa1200`, `stycznaVariant`, `zakonczenie`, `zakonczenieByDn`, `redukcjaDN1000`, `redukcjaMinH`, `redukcjaZakonczenie`, `redukcjaZakonczenieByDn`, `redukcjaTargetDN`, `redukcjaKinety` |
| Elementy i materiały studni     | `wkladkaDennica`, `wkladkaNadbudowa`, `wkladkaZwienczenie`, `wkladkaOsadnikPreco`, `wkladkaOsadnikH`, `kineta`, `spocznik`, `spocznikH`, `dennicaMaterial`, `material`, `nadbudowa`, `uszczelka`                                                                                 |
| Wykonanie i parametry           | `klasaBetonu`, `klasaNosnosci_korpus`, `klasaNosnosci_zwienczenie`, `stopnie`, `doplata`, `malowanieW`, `malowanieWewCena`, `malowanieZ`, `malowanieZewCena`, `powlokaNameW`, `powlokaNameZ`, `agresjaChemiczna`, `agresjaMrozowa`                                               |
| Ceny i zachowanie konfiguratora | `frozenPrecoSuma`, `frozenTransportCost`, `precoFullHeight`, `pehdDiscount`, `autoSelect`, `autoLocked`, `configSource`                                                                                                                                                          |
| Pola historyczne                | `uwagi`, `warehouse`, `wellHeight`, `wkladka`                                                                                                                                                                                                                                    |
| Zagnieżdżone podpozycje         | `config[]`, `przejscia[]`                                                                                                                                                                                                                                                        |

Każdy zachowany element `config[]` opisuje komponent/produkt konfiguracji i ma pola z allowlisty: `productId`, `quantity`, `frozenPrice`, `frozenPriceBase`, `frozenStandalonePrice`, `frozenName`, `disablePehd`, `disablePreco`, `isPsiaBuda`, `autoAdded`, `height`, `_addedAt`, `_elemId`. Puste elementy bez `productId` są pomijane; brak `quantity` jest zamieniany na `1`. `isPlaceholder` (chwilowy stan przeciągania) i `_xp` (cache) pozostają poza transportem.

Każdy zachowany element `przejscia[]` opisuje przejście rurowe albo własne i może mieć pola: `productId`, `dn`, `rzednaWlaczenia`, `angle`, `angleExecution`, `angleGony`, `flowType`, `doplata`, `frozenPrice`, `frozenPriceBase`, `frozenName`, `frozenDrillingPrice`, `frozenDrillingName`, `frozenDrillingDn`, `frozenTransitionPrice`, `katWlaczenia`, `isCustom`, `customName`, `customPrice`, `customWeight`, `customTypeId`, `zapasDol`, `zapasGora`, `zapasDolMin`, `zapasGoraMin`, `id`, `displayIndex`, `tempCategory`, `spadekKineta`, `spadekMufa`. DTO zachowuje przejście, jeżeli ma `productId` albo `isCustom: true` i `customName`; sam `tempCategory` nie tworzy pozycji zamówienia.

Powyższe allowlisty są zdefiniowane w [`orderDto.js`](../public/js/studnie/orderDto.js#L25), a relacyjne mapowanie pól `config[]` i `przejscia[]` w [`orderPositionSubitems.ts`](../src/services/orderPositionSubitems.ts#L10). Są to **podpozycje wewnątrz studni**: mają własne wiersze relacyjne i kolejność, ale nie dostają osobnego `ID_PZK`. `wellsExport[]` to projekcja pomocnicza; do odtworzenia produktu trzeba czytać `wells[]` wraz z projekcją relacyjną podpozycji.

Allowlista DTO opisuje aktualny transport, a nie wszystkie struktury historyczne. Archiwum audit ujawniło dodatkowe pola wymienione powyżej. `przejscia[].tempCategory` jest aktywnym polem biznesowym: służy do określania i walidowania kategorii przejścia, także dla wpisów bez `productId`; jest zachowywane w relacyjnej kolumnie tekstowej, bez niepotwierdzonego FK do katalogu. `well.wkladka` pozostaje nierozstrzygnięte w historycznym archiwum i nie jest utożsamiane z innymi polami `wkladka`. Implementacja relacyjnych podpozycji odwzorowuje pola dopuszczone przez aktualny serwis/DTO, ich kolejność oraz obecność; nie dowodzi kompletności względem nieudostępnionych historycznych baz.

### Klasyfikacja pól widocznych w lokalnym archiwum

Manifest `docs/plans/2026-12-02-audit-archive-json-inventory.json` obejmuje 226 rekordów archiwum audit i 1 407 znormalizowanych ścieżek; nie zapisuje wartości ani literalnych dynamicznych kluczy. To historyczne źródło rozszerza bieżący testowy wycinek, ale nie jest pełną kopią PostgreSQL ani kompletną populacją zamówień.

| Ścieżki                                                                                                                            | Klasyfikacja i działanie                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wells[*]` biznesowe wymiary, warianty, materiały i wykonanie; `uwagi`, `warehouse`, `wellHeight`                                  | Pozostają w payloadzie JSON zamówienia i są zachowywane przez DTO. `uwagi` jest widoczne dla użytkownika, a `warehouse`/`wellHeight` wpływają na wejście AI/ML.                                |
| `config[*]` pola produktu, ilości, zamrożonych cen/nazw i `_elemId`; `przejscia[*]` dane wykonania, produktu, cen i `tempCategory` | Przechowywane relacyjnie z `ID_PZK` rodzica i `ordinal`; mapa zachowuje obecność dozwolonych pól. `tempCategory` pozostaje zwykłym tekstem, bez niepotwierdzonego FK do katalogu.              |
| `config[*].isPlaceholder` oraz cache/diagnostyka solvera i UI                                                                      | Potwierdzony stan przejściowy lub wyliczany; nie migrować do biznesowych tabel pozycji. Zachować zachowanie edytora przez odtworzenie z pól domenowych; historię diagnostyczną oceniać osobno. |
| `wellsExport[*]`, `_xp`, `_xd`, `_xskip`                                                                                           | Projekcja/artefakty eksportu, a nie drugie źródło pozycji. Zachować lub odtwarzać do czasu wykazania parytetu legacy eksportu i wyszukiwania.                                                  |
| Starsze `_aiScore`, `_mlOnline`, `_modelVersion`, `well.wkladka` oraz zanonimizowane `<dynamic-key>`                               | Nierozstrzygnięte. Zachować jako uzasadnione wyjątki na etapie migracji; nie uznawać za zbędne ani nie mapować na podstawie podobnej nazwy.                                                    |

Aktualny kod implementuje relacyjne `config[]` i `przejscia[]`, ale sama implementacja i testy kontraktowe nie dowodzą parytetu na pełnej, historycznej bazie. Dostępne archiwum audit jest wycinkiem, a nie pełnym dumpem. Produkcyjny cutover ma osobne bramki: zachowanie lokalnego alokatora `ID_PZK`, restore i rollback zapisów po przełączeniu opisane w [runbooku](cutover/order-position-ids.md).

## Identyfikatory i ich ograniczenia

| Element              | Pole / przykład                      | Co można zakładać                                                                                                                                |
| -------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Zamówienie rur       | `id`, zwykle `order_rury_<czas>`     | Klucz główny nagłówka `orders_rury_rel.id`; niezależny od numeru handlowego i `ID_PZK`.                                                          |
| Zamówienie studni    | `id`, zwykle `order_studnie_<czas>`  | Klucz główny nagłówka `orders_studnie_rel.id`; niezależny od numeru handlowego i `ID_PZK`.                                                       |
| Pozycja rur          | `ID_PZK` oraz źródłowe `uid`         | `ID_PZK` jest globalnie unikalną tożsamością wiersza. `uid` jest kluczem dopasowania w obrębie nagłówka; nowy brakujący `uid` otrzymuje UUID.    |
| Studnia w zamówieniu | `ID_PZK` oraz źródłowe `wells[i].id` | `ID_PZK` jest globalnie unikalną tożsamością wiersza. `well.id` jest kluczem dopasowania w obrębie nagłówka; dla nowej pozycji może dostać UUID. |
| Komponent studni     | `wells[i].config[j]._elemId`         | Identyfikator elementu konfiguracji wykorzystywany m.in. przez produkcję; nie jest `ID_PZK` i nie tworzy osobnego biznesowego wiersza pozycji.   |
| Przejście studni     | pozycja w `przejscia[]`              | Relacyjna podpozycja z kluczem `(ID_PZK rodzica, ordinal)`; bez własnego `ID_PZK`.                                                               |

Backend dopasowuje edytowane pozycje po `uid`/`well.id` w obrębie tego samego nagłówka i nie pozwala nadpisać `ID_PZK` wartością klienta. Zmiana kolejności zachowuje ID, a brak pewnego dopasowania lub duplikat klucza odrzuca zapis; usunięcie pozycji i późniejsze dodanie tworzy nowy numer. Przy nowym nagłówku pozycje otrzymują nowe lokalne `ID_PZK`, nawet gdy plik transferowy zawiera obce numery. Zlecenie produkcyjne pozostaje osobnym rekordem z własnym `id`; gdy powstaje z pozycji zamówienia studni, jego `ID_PZK` wskazuje tę pozycję razem z `orderId` i `wellId`. Nie jest to nowa tożsamość ani nowy numer pozycji.

Źródła identyfikatorów studni i konfiguracji: [`wellElemId.js`](../public/js/studnie/wellElemId.js#L5); selekcja pól przejść i studni: [`orderDto.js`](../public/js/studnie/orderDto.js#L42), [`orderDto.js`](../public/js/studnie/orderDto.js#L75), [`orderDto.js`](../public/js/studnie/orderDto.js#L179).

## Przykładowe kształty JSON

Przykłady poglądowe i skrócone — pokazują zagnieżdżenie oraz nazwy kluczowych pól, nie pełen zestaw pól każdego produktu.

```json
{
    "data": [
        {
            "id": "order_rury_1760000000000",
            "offerId": "oferta-123",
            "orderNumber": "ZK/00001/2026",
            "items": [
                {
                    "uid": "rur_1760000000000_ab123",
                    "productId": "produkt-1",
                    "quantity": 10,
                    "orderedQuantity": 8,
                    "unitPrice": 125.5
                }
            ]
        }
    ]
}
```

```json
{
    "data": [
        {
            "id": "order_studnie_1760000000000",
            "offerId": "oferta-456",
            "orderNumber": "numer-zamowienia",
            "wells": [
                {
                    "id": "studnia-1",
                    "name": "S1",
                    "dn": 1000,
                    "config": [
                        {
                            "productId": "dennica-1",
                            "quantity": 1,
                            "_elemId": "e1"
                        }
                    ],
                    "przejscia": [
                        {
                            "productId": "przejscie-1",
                            "dn": 160,
                            "rzednaWlaczenia": 0.4
                        }
                    ]
                }
            ],
            "wellsExport": [
                {
                    "name": "S1",
                    "dn": 1000,
                    "weight": 850,
                    "price": 2400,
                    "totalPrice": 2600
                }
            ]
        }
    ]
}
```

## Uwagi do mapowania i wersjonowania

- Zodowe schematy zamówień wymagają tylko niewielkiego rdzenia (m.in. opcjonalne `id`, powiązanie z ofertą, `organizationUnit`, `status`) i używają `.passthrough()`. Nie traktuj listy aktualnie znanych pól jako zamkniętej lub wersjonowanej specyfikacji. Źródła: [`studnieOrderItemSchema`](../src/validators/orderSchemas.ts#L72) i [`ruryOrderItemSchema`](../src/validators/orderSchemas.ts#L324).
- DTO studni ma allowlistę dla studni, komponentów i przejść, ale format nadal ewoluuje. Dane historyczne mogą nie zawierać nowszych pól/identyfikatorów; import powinien obsługiwać brakujące pola.
- Kwoty są w PLN. S.O.K. zaokrągla kwoty do dwóch miejsc metodą handlową half-up, od zera; nie zaokrągla w ten sposób procentów, ilości, wag ani wymiarów. Zob. [`MONEY_ROUNDING.md`](./MONEY_ROUNDING.md).
- Repo zawiera JSON-owy transfer zamówień S.O.K. (`kind: "sok-order-transfer"`, obecnie wersja `1`) w [`jsonOfferTransfer.js`](../public/js/import-export/shared/jsonOfferTransfer.js#L1). To format transferu plikowego, nie dedykowany stabilny ERP endpoint.
- Integrację ERP należy wiązać z `id` zamówienia i odczytywać właściwy moduł. Nie używaj `orderNumber` jako jedynego klucza technicznego; nie spłaszczaj `wellsExport[]` jako substytutu danych studni; nie zakładaj stałej listy pól w `items[]`.

## Mapa kodu i testów istniejącego modelu

| Obszar                                            | Źródło                                                                                                                                                                                                                                       |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tabele i kolumny zamówień                         | [`prisma/schema.prisma`](../prisma/schema.prisma#L490)                                                                                                                                                                                       |
| Budowa zamówienia rur i wywołanie zapisu          | [`public/js/rury/orderCrud.js`](../public/js/rury/orderCrud.js#L153)                                                                                                                                                                         |
| Budowa zamówienia studni, sumy i `wellsExport`    | [`public/js/studnie/orderCrud.js`](../public/js/studnie/orderCrud.js#L176)                                                                                                                                                                   |
| DTO / allowlist studni, `config[]`, `przejscia[]` | [`public/js/studnie/orderDto.js`](../public/js/studnie/orderDto.js#L25)                                                                                                                                                                      |
| Walidacja wejścia zamówień                        | [`studnieOrderItemSchema`](../src/validators/orderSchemas.ts#L72), [`ruryOrderItemSchema`](../src/validators/orderSchemas.ts#L324)                                                                                                           |
| API, autoryzacja, zapis i odczyt                  | [`src/routes/orders/studnieOrders.crud.ts`](../src/routes/orders/studnieOrders.crud.ts#L79), [`src/routes/orders/ruryOrders.crud.ts`](../src/routes/orders/ruryOrders.crud.ts#L46)                                                           |
| Istniejące testy regresji modelu                  | `tests/orders/ruryOrders.crud.test.ts`, `tests/orders/studnieOrderBlobRoundtrip.test.ts`, `tests/orders/studnieSingleSave.test.ts`, `tests/orders/orderFkColumnWins.test.ts`, `tests/studnie/orderDto.test.ts`, `tests/orderSchemas.test.ts` |

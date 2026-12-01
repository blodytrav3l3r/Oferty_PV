# Model danych zamówień S.O.K.

Dokument opisuje strukturę zamówień zapisywaną obecnie przez S.O.K. — zarówno zamówienia rur, jak i studni. To opis aktualnego kodu, nie osobny kontrakt API dla systemu zewnętrznego. Pola i przykłady poniżej służą do mapowania danych; pola biznesowe nadal mogą być rozszerzane.

## Najważniejsze odpowiedzi

- Zamówienie jest jednym rekordem w tabeli odpowiedniego modułu. Większość jego treści jest przechowywana jako JSON w kolumnie `data`.
- **Rury:** pozycje są w `items[]`. Każdy element odpowiada pozycji skopiowanej z oferty i otrzymuje `orderedQuantity`; nie ma osobnej tabeli ani gwarantowanego klucza głównego pozycji zamówienia.
- **Studnie:** pozycje zamówienia są w `wells[]`. Każda studnia ma konfiguracyjne podpozycje `config[]` oraz przejścia `przejscia[]`. Te zagnieżdżone elementy także nie są osobnymi rekordami w tabeli zamówień.
- Zamówienie ma własne `id`. Studnia ma pole `id`; element `config[]` może mieć `_elemId`. Przejścia mają identyfikatory w modelu interfejsu, ale bieżący DTO zamówienia ich nie zapisuje. Nie należy traktować tych identyfikatorów jako kluczy obcych do osobnych tabel.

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
```

Trasy wymagają uwierzytelnienia. Listy pobiera `GET /api/orders-rury` lub `GET /api/orders-studnie`; pojedynczy dokument `GET /:id`. Zapis zbiorczy używa `PUT /` z ciałem `{ "data": [ ...zamówienia ] }`; dostępny jest też `PATCH /:id`. Przy zapisie serwer wyjmuje wybrane pola do kolumn, a pozostałe serializuje do `data`. Gdy brak `id`, serwer może nadać `crypto.randomUUID()`. Przy odczycie kolumny `id`, właściciela, powiązania z ofertą, statusu, daty, wersji i wersji cennika są źródłem prawdy względem ewentualnych kopii w JSON.

Źródła: [`schema.prisma`](../prisma/schema.prisma#L490), [`ruryOrders.crud.ts`](../src/routes/orders/ruryOrders.crud.ts#L46), [`studnieOrders.crud.ts`](../src/routes/orders/studnieOrders.crud.ts#L79), zapis rur w [`ruryOrders.crud.ts`](../src/routes/orders/ruryOrders.crud.ts#L183), zapis studni w [`studnieOrders.crud.ts`](../src/routes/orders/studnieOrders.crud.ts#L153), montowanie tras w [`mountRoutes.ts`](../src/mountRoutes.ts#L131).

## Schemat relacyjny bazy

| Tabela               | Kolumny                                                                                                             | Znaczenie                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `orders_rury_rel`    | `id` (PK), `userId`, `offerId`, `createdAt`, `status`, `data`, `version` (domyślnie 1), `pricelistVersionId`        | Nagłówek zamówienia rur i JSON całego dokumentu. Indeksy: właściciel, oferta i wersja cennika.    |
| `orders_studnie_rel` | `id` (PK), `userId`, `offerStudnieId`, `createdAt`, `status`, `data`, `version` (domyślnie 1), `pricelistVersionId` | Nagłówek zamówienia studni i JSON całego dokumentu. Indeksy: właściciel, oferta i wersja cennika. |

`data` jest opcjonalną kolumną tekstową zawierającą serializowany JSON, a nie relacyjną tabelą pozycji. Schemat nie deklaruje relacji/kluczy obcych między tymi tabelami a ofertami. `offerId` i `offerStudnieId` są kolumnami indeksowanymi, używanymi do powiązania dokumentu z ofertą.

Tabela [`production_orders_rel`](../prisma/schema.prisma#L548) jest odrębnym typem dokumentu produkcyjnego. Ma własny `id` oraz pola łączące `orderId`, `wellId`, `elementIndex` i `elementKey`; nie przechowuje podpozycji zamówienia w miejsce `items[]` lub `wells[].config[]`.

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
| Tożsamość i wymiary             | `id`, `name`, `numer`, `dn`, `rzednaDna`, `rzednaWlazu`, `type`, `stycznaDn`                                                                                                                                                                                                     |
| Magazyn i wariant               | `magazyn`, `magazynDennica`, `magazynNadbudowa`, `usytuowanie`, `psiaBuda`, `stycznaNadbudowa1200`, `stycznaVariant`, `zakonczenie`, `zakonczenieByDn`, `redukcjaDN1000`, `redukcjaMinH`, `redukcjaZakonczenie`, `redukcjaZakonczenieByDn`, `redukcjaTargetDN`, `redukcjaKinety` |
| Elementy i materiały studni     | `wkladkaDennica`, `wkladkaNadbudowa`, `wkladkaZwienczenie`, `wkladkaOsadnikPreco`, `wkladkaOsadnikH`, `kineta`, `spocznik`, `spocznikH`, `dennicaMaterial`, `material`, `nadbudowa`, `uszczelka`                                                                                 |
| Wykonanie i parametry           | `klasaBetonu`, `klasaNosnosci_korpus`, `klasaNosnosci_zwienczenie`, `stopnie`, `doplata`, `malowanieW`, `malowanieWewCena`, `malowanieZ`, `malowanieZewCena`, `powlokaNameW`, `powlokaNameZ`, `agresjaChemiczna`, `agresjaMrozowa`                                               |
| Ceny i zachowanie konfiguratora | `frozenPrecoSuma`, `frozenTransportCost`, `precoFullHeight`, `pehdDiscount`, `autoSelect`, `autoLocked`, `configSource`                                                                                                                                                          |
| Zagnieżdżone podpozycje         | `config[]`, `przejscia[]`                                                                                                                                                                                                                                                        |

Każdy zachowany element `config[]` opisuje komponent/produkt konfiguracji i ma pola z allowlisty: `productId`, `quantity`, `frozenPrice`, `frozenPriceBase`, `frozenStandalonePrice`, `frozenName`, `disablePehd`, `disablePreco`, `isPsiaBuda`, `_elemId`. Puste elementy bez `productId` są pomijane; brak `quantity` jest zamieniany na `1`.

Każdy zachowany element `przejscia[]` opisuje przejście rurowe albo własne i może mieć pola: `productId`, `dn`, `rzednaWlaczenia`, `angle`, `angleExecution`, `angleGony`, `flowType`, `doplata`, `frozenPrice`, `frozenPriceBase`, `frozenName`, `katWlaczenia`, `isCustom`, `customName`, `customPrice`, `customWeight`, `customTypeId`, `zapasDol`, `zapasGora`, `zapasDolMin`, `zapasGoraMin`. DTO zachowuje przejście, jeżeli ma `productId` albo `isCustom: true` i `customName`.

Powyższe allowlisty są zdefiniowane w [`orderDto.js`](../public/js/studnie/orderDto.js#L25). Między innymi `config[]` i `przejscia[]` są **podpozycjami wewnątrz studni**, a nie pozycjami z własnymi wierszami tabeli zamówień. `wellsExport[]` to projekcja pomocnicza; do odtworzenia produktu trzeba czytać `wells[]`.

## Identyfikatory i ich ograniczenia

| Element              | Pole / przykład                         | Co można zakładać                                                                                                                        |
| -------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Zamówienie rur       | `id`, zwykle `order_rury_<czas>`        | Klucz główny `orders_rury_rel.id`. Jeśli brakuje ID przy zapisie, backend może wygenerować UUID.                                         |
| Zamówienie studni    | `id`, zwykle `order_studnie_<czas>`     | Klucz główny `orders_studnie_rel.id`. Unikalność egzekwuje baza tylko w tabeli danego modułu.                                            |
| Pozycja rur          | czasem `uid`, np. `rur_<czas>_<losowe>` | UID elementu oferty, jeśli występuje; brak osobnego klucza głównego pozycji zamówienia i ograniczenia unikalności.                       |
| Studnia w zamówieniu | `wells[i].id`                           | Identyfikator obiektu studni w JSON. Nie jest osobnym rekordem tabeli zamówienia. Dane historyczne mogą mieć braki.                      |
| Komponent studni     | `wells[i].config[j]._elemId`            | Stabilny identyfikator elementu konfiguracji nadawany przez UI, gdy go brakuje; pole jest opcjonalne w danych historycznych.             |
| Przejście studni     | w UI `przejscia[j].id`                  | Interfejs generuje takie ID, lecz `toWellPrzejscieDTO()` go nie kopiuje. Bieżące zapisane zamówienie nie gwarantuje tego identyfikatora. |

ID zamówienia służy do aktualizacji całego dokumentu. Pozycję należy rozpoznawać przez zachowany identyfikator źródłowy, jeśli istnieje, albo przez własny klucz złożony/techniczny systemu odbiorcy. Nie opieraj trwałego mapowania na indeksie tablicy: kolejność i zawartość JSON mogą się zmienić. Baza nie egzekwuje unikalności `uid`, `wells[].id` ani `_elemId`.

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

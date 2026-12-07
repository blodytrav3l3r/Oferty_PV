# Środek poślizgowy w kalkulacji rur i studni

## Primary goal

Środek poślizgowy jest osobną pozycją oferty rur lub studni, domyślnie wyłączoną; po włączeniu liczy połączenia wymagające smarowania. Ilość końcowa zaokrągla się w górę do wielokrotności 5 kg, a cena wynika z liczby wiader po 225 zł. Każda oferta ma własny przełącznik.

## Stan i obliczenia wejściowe

- **FACT:** bieżący opis handlowy mówi o 5 kg na każdy transport studni i co drugi transport rur (`src/services/docx/studnie/content.ts:108`, `src/services/docx/rury/content.ts:90`, `src/services/pdf/ruryHtml.ts:339`).
- **FACT:** ilości uszczelek w studniach są wyliczane z konfiguracji kręgów, płyt i konusów (`public/js/studnie/actionsWellSync.js:77-185`). Typy to GSG, SDV, SDV PO, NBR i jawny wariant `brak`; katalog nie ma flagi samosmarowania.
- **FACT:** podane wartości interpretuję jako liczbę rur/połączeń obsługiwanych przez 1 kg. Wtedy `kg/połączenie = 1 / liczba na kg`, a koszt zużycia to `roundMoney(kg × 45)`. Wiadro 5 kg kosztuje `5 × 45 = 225 zł`.
- **DECYZJA UŻYTKOWNIKA:** końcową ilość zaokrąglać w górę do pełnych wiader: `liczba wiader = ceil(zużycie kg / 5)`, `ilość końcowa = liczba wiader × 5 kg`, `cena pozycji = liczba wiader × 225 zł`. Zaokrąglenie liczyć osobno dla każdej oferty rur i każdej oferty studni.
- **FACT:** poniższa tabela wylicza komplet podanych średnic. Wpis `1000/1500 = 2` powtarza się w danych wejściowych; w kalkulacji należy utrzymywać go jeden raz.

| DN / typ | Połączenia na 1 kg | kg na połączenie | zł na połączenie |
| --- | ---: | ---: | ---: |
| 200 | 15 | 0,0667 | 3,00 |
| 300 | 10 | 0,1000 | 4,50 |
| 400 | 7,6 | 0,1316 | 5,92 |
| 500 | 5,6 | 0,1786 | 8,04 |
| 600 | 5 | 0,2000 | 9,00 |
| 800 | 4,4 | 0,2273 | 10,23 |
| 1000 | 3,8 | 0,2632 | 11,84 |
| 1200 | 3,4 | 0,2941 | 13,24 |
| 1400 | 3,3 | 0,3030 | 13,64 |
| 1500 | 3,2 | 0,3125 | 14,06 |
| 1600 | 3,0969 | 0,3229 | 14,53 |
| 1800 | 3 | 0,3333 | 15,00 |
| 2000 | 3 | 0,3333 | 15,00 |
| 600/900 | 7 | 0,1429 | 6,43 |
| 800/1200 | 3 | 0,3333 | 15,00 |
| 1000/1500 | 2 | 0,5000 | 22,50 |

- **DECYZJA UŻYTKOWNIKA:** każda rura w ofercie oznacza jedno połączenie. W studni liczyć ilość uszczelek w tej studni wg DN; regułę, dla jakich rodzajów uszczelek naliczać środek, wybiera się checkboxami w cenniku środka poślizgowego. Lista wyboru ma pobierać rodzaje uszczelek z cennika ogólnego; dodanie tam nowego rodzaju ma automatycznie pokazać go na liście środka.
- **DECYZJA UŻYTKOWNIKA:** dla DN 1500/1600/1800 źródłowe zużycie podano bezpośrednio w kg/połączenie; DN 1600 = 0,3229 kg/połączenie jest wartością wejściową, nie należy odtwarzać jej z zaokrąglonego przelicznika prezentacyjnego.
- **INFERENCE DO POTWIERDZENIA W IMPLEMENTACJI:** zaznaczony rodzaj uszczelki podlega naliczeniu, odznaczony jest wyłączony; nowy rodzaj domyślnie zaznaczony, zgodnie z regułą „każde połączenie, chyba że uszczelka samosmarująca”. DN uszczelki mapuje się na odpowiednią stawkę z tabeli.

## Analiza promptu implementacyjnego

- **Do uwzględnienia:** przełącznik środka ma być niezależny dla każdej oferty i w nowej ofercie domyślnie wyłączony. Włączenie dodaje osobny wiersz; wyłączenie usuwa aktywną pozycję z sumy, eksportu i zamówienia, zachowując możliwość ponownego włączenia.
- **Do uwzględnienia:** ceny są netto: 45 zł/kg, 225 zł/wiadro 5 kg; pozycja nie podlega standardowemu rabatowi ani osobnemu doliczeniu VAT. Zaokrąglać dopiero sumę zużycia całej oferty do opakowań 5 kg; przy zerowym zużyciu nie dodawać płatnej pozycji.
- **Do uwzględnienia:** dla brakującego liczbowego DN interpolować/ekstrapolować liniowo na kg/połączenie. Złożone DN, np. `600/900`, dopasowywać dokładnie; nie interpolować ich bez zatwierdzonego mapowania. Zapisywać źródło stawki (`TABLE`, `INTERPOLATED`, `EXTRAPOLATED`) i sygnalizować oszacowanie.
- **Do uwzględnienia:** wspierać ręczną korektę ilości, automatyczne przeliczenie po zmianie danych oferty, snapshot historii i przekazanie pozycji do zamówienia. Historycznych ofert nie przeliczać po zmianie cennika.
- **Rozbieżność rozstrzygnięta treścią promptu:** wcześniejszy szkic zakładał domyślne włączenie pozycji i zmianę dawnych opisów transportowych. Prompt wskazuje domyślne OFF i pozostawienie dawnych opisów bez zmian; poniższy plan przyjmuje te nowsze reguły. Możliwa sprzeczność starego opisu z nową pozycją ma być zgłoszona, nie poprawiana bez osobnej decyzji.
- **DECYZJE UŻYTKOWNIKA:** ręczna korekta wyłącznie wielokrotnością 5 kg; po zmianie cennika zachować snapshot zapisanej oferty i przeliczać wyłącznie na żądanie; podejrzane wyniki interpolacji/ekstrapolacji pokazywać jako ostrzeżenie z możliwością zatwierdzenia przez administratora.

## Faza 0 — Odkrycie dokumentacji i kontraktów

**Jak służy celowi głównemu:** ustala istniejące przepływy kalkulacji i cenników, tak by nowa pozycja zachowywała się spójnie w ofercie i eksporcie.

- Przed zmianami przeczytać `docs/agents/frontend.md`, `docs/agents/database.md`, `docs/agents/testing.md`, `docs/agents/evidence.md`, `docs/SYSTEM_INVARIANTS.md`, `docs/business-logic/calculations-and-excel.md` oraz `docs/MONEY_ROUNDING.md`.
- Sprawdzić branch, HEAD, ostatnie commity i `git status`; zachować wszystkie istniejące zmiany użytkownika.
- Potwierdzić bieżące punkty wejścia w kodzie: Rury (`public/js/rury/offerItems.js`, `offerAddItems.js`, `offerCrud.js`, `offerRendering.js`, `offerExports.js`); Studnie (`public/js/studnie/actionsWellPricing.js`, `pricingCalculator.js`, `actionsWellSync.js`); cenniki (`src/validators/productSchemas.ts`, `src/services/pricelist/`, `data/pricelists/active-pricelists.json`).
- Dozwolone wzorce do ponownego użycia: istniejący model pozycji oferty, `roundMoney`, wersjonowanie/import/eksport cenników i snapshoty. Nie zakładać, że jeden katalog produktu jest już współdzielony przez oba moduły.
- Prześledzić ofertę od formularza i kalkulacji przez snapshot, duplikowanie i zamówienie do PDF/DOCX/eksportów. Seedy fabryczne nie dowodzą, że aktywne rekordy mają taki sam kształt.
- Prześledzić rabaty i agregowanie VAT, by pozycja pozostała w cenie netto bez własnego rabatu/VAT, bez zmieniania wspólnej reguły podatkowej.
- **Weryfikacja:** przed kodem sporządzić raport: stan repozytorium, potwierdzone pliki i mechanizmy, przepływ oferta → snapshot → zamówienie i dokumenty, testy, ryzyka, konflikty i decyzja o potrzebie migracji. Na tym etapie nie zmieniać kodu.
- **Ograniczenia:** nie zmieniać niezależnie istniejącej reguły transportowej ani sposobu naliczania uszczelek; nie dodawać migracji bazy bez dowodu, że obecny kontrakt cennika nie wystarcza.

## Faza 1 — Reguły zużycia i brakujące DN

**Jak służy celowi głównemu:** reguły powiążą ilość rur i uszczelek z odpowiednią stawką DN, a cennik pozwoli wskazać uszczelki wymagające środka.

- W rurach liczyć każdą rurę z ilości oferty jako jedno połączenie i używać DN rury oraz podanej liczby rur na 1 kg.
- W każdej studni sumować ilości uszczelek wg DN uszczelki i używać stawki z tabeli; liczyć tylko rodzaje zaznaczone w checkliście cennika środka.
- Umieścić checklistę rodzajów uszczelek w edycji cennika środka poślizgowego. Dynamicznie pobierać rodzaje z cennika ogólnego; każdy nowy rodzaj dodany do cennika ogólnego automatycznie pojawia się na liście i domyślnie jest zaznaczony. Zapisywać wybór przez stabilny ID/typ, nie nazwę wyświetlaną.
- Dla brakujących liczbowych DN interpolować/ekstrapolować liniowo na `kg/połączenie` z dwóch najbliższych punktów; wyniku nie obcinać do zakresu tabeli. Wynik zerowy, ujemny lub niefizyczny ma zgłosić błąd do weryfikacji, bez cichej korekty.
- Typy złożone (`600/900`, `800/1200`, `1000/1500`) obsługiwać przez dokładny wpis tabeli; brak dokładnego dopasowania zgłaszać bez liczbowej interpolacji.
- Dla każdej wybranej stawki zachować jej pochodzenie `TABLE`/`INTERPOLATED`/`EXTRAPOLATED`; każdą stawkę szacowaną oznaczyć ostrzeżeniem i wymagać zatwierdzenia przez administratora. To konserwatywna reguła dla podejrzanych interpolacji/ekstrapolacji, dopóki nie ma odrębnego progu podejrzaności. Wynik niepoprawny fizycznie (np. ≤ 0) jest błędem bez cichej korekty.
- **Weryfikacja:** przypadki zużycia 0, 0,1, 4,99, 5, 5,01 i 10,01 kg; DN dokładne, interpolowane, ekstrapolowane, złożone i niepoprawne; ostrzeżenie, zatwierdzenie administratora i odrzucenie niepoprawnego fizycznie wyniku.
- **Ograniczenia:** nie interpolować typów złożonych bez zatwierdzonej reguły mapowania.

## Faza 2 — Pozycja środka w cenniku

**Jak służy celowi głównemu:** wspólna, jawna cena zapewni te same stawki w rurach i studniach oraz pokaże opakowanie oferowane klientowi.

- Dodać pozycję „Środek poślizgowy”: 45 zł netto/kg, opakowanie 5 kg i 225 zł netto/wiadro; bez standardowego rabatu i bez osobnego doliczania VAT.
- W tym cenniku dodać checklistę kwalifikowanych rodzajów uszczelek pobieraną dynamicznie z cennika ogólnego. Nowy rodzaj domyślnie zaznaczyć; `brak` zawsze wykluczyć. Nie tworzyć drugiego katalogu uszczelek.
- Zapewnić trwały zapis, walidację, wersjonowanie i zgodność z importem/eksportem oraz aktywnym pakietem cenników; parametry cenowe muszą mieć jedno źródło prawdy.
- **Weryfikacja:** ustawienia przechodzą round-trip cennika i pakietu aktywnego; nowy rodzaj z cennika ogólnego pojawia się i zostaje domyślnie zaznaczony.
- **Ograniczenia:** bez zmian produkcyjnej bazy i migracji bez osobnego GO.

## Faza 3 — Naliczanie rur i studni

**Jak służy celowi głównemu:** każda oferta automatycznie pokaże ilość i koszt środka odpowiadające faktycznym połączeniom wymagającym smarowania.

- Rury: każda rura oznacza jedno połączenie. Studnie: dla każdej studni zliczyć istniejące w konfiguracji uszczelki per DN; kwalifikować tylko rodzaje zaznaczone w cenniku środka, a `brak` wykluczyć zawsze.
- Sumować rzeczywiste zużycie dla całej oferty, bez zaokrąglania rury/uszczelki/studni osobno. Wyliczyć `opakowania = ceil(zużycieKg / 5)`, `ilośćKg = opakowania × 5`, `cena = opakowania × 225 zł`; 0 kg oznacza brak płatnej pozycji.
- Dodać niezależny przełącznik w każdej ofercie rur i studni, domyślnie OFF. ON dodaje oddzielny wiersz; OFF usuwa go z aktywnej sumy i eksportu, ale nie kasuje nieodwracalnie zapisanej historii.
- Umożliwić ręczną korektę wyłącznie w wielokrotnościach 5 kg, oznaczać ją i nie nadpisywać po cichu. Zmiana rur/konfiguracji studni ma przeliczać pozycję ponownie i czytelnie poinformować, że automatyczny wynik zastąpił korektę ręczną.
- **Weryfikacja:** testy pokrywają liczbę rur, uszczelki per studnia/DN, kwalifikację w cenniku, `brak`, nowe rodzaje, zaokrąglenia, OFF/ON per oferta, ręczną korektę tylko co 5 kg i ponowne przeliczenie.
- **Ograniczenia:** wszystkie PLN przechodzą przez `roundMoney`; nie dublować pozycji po ponownym przeliczeniu.

## Faza 4 — Snapshoty, historia i zamówienia

**Jak służy celowi głównemu:** zapis, ponowne otwarcie i zamówienie zachowają dokładnie tę pozycję, którą użytkownik zaakceptował w ofercie.

- Utrwalić snapshot zgodny z istniejącym modelem: rzeczywiste i końcowe kg, opakowania, ceny, przełącznik, metoda i wejścia kalkulacji, użyte DN, źródło stawek, wersja cennika i ręczna korekta.
- Zmiana cennika nie może zmieniać zapisanych ofert ani ich snapshotów. Przeliczenie po zmianie cennika następuje wyłącznie na jawne żądanie użytkownika; ponowne otwarcie samo nie przelicza. Przy duplikowaniu zapytać o zachowanie snapshotu albo przeliczenie według aktualnego cennika.
- Przenieść środek do zamówienia jako jedną osobną pozycję z zachowaniem ilości, ceny i historii; zapobiec utracie, duplikacji i ponownemu wycenieniu.
- **Weryfikacja:** testy zmiany cennika po zapisaniu oferty, braku automatycznego przeliczenia, przeliczenia na żądanie, ponownego otwarcia, duplikowania z oboma wyborami, konwersji do zamówienia i braku podwójnego naliczenia.
- **Ograniczenia:** nie przepisywać ani nie backfillować historycznych snapshotów.

## Faza 5 — UI, dokumenty i eksporty

**Jak służy celowi głównemu:** oferta, dokumenty i zamówienie pokażą tę samą, zapisaną pozycję.

- Pokazać osobny wiersz w UI, PDF, DOCX, eksportach i zamówieniu, korzystając ze snapshotu, bez osobnego przeliczania w rendererach. Format: nazwa, końcowa ilość kg i cena.
- Pozostawić bez zmian istniejące teksty o środku na transport studni i co drugi transport rur. Ewentualną sprzeczność między tym opisem a osobną pozycją zgłosić do osobnej decyzji.
- **Weryfikacja:** porównać pozycję oraz sumę UI/PDF/DOCX/eksportu/zamówienia z zapisanym snapshotem.
- **Ograniczenia:** nie zmieniać istniejących warunków handlowych ani transportowych.

## Faza 6 — Weryfikacja końcowa

**Jak służy celowi głównemu:** testy i bramki potwierdzą, że naliczanie działa w całym cyklu oferty, a cennik pozostaje poprawny.

- Uruchomić najmniejsze testy obejmujące zmienione kalkulatory, pozycję oferty, eksporty i cennik; dodać test regresyjny w tym samym commicie co zmiana logiki.
- Uruchomić `npm run version:check` oraz odpowiednie kontrole z `docs/agents/testing.md`; sprawdzić diff, kodowanie UTF-8 bez BOM i testy powiązane z nowym zachowaniem.
- **Weryfikacja:** testy przechodzą, `git diff --check` jest czysty, a ręczne przykłady zatwierdzone w Fazie 1 zgadzają się w rurach, studniach i eksporcie.
- **Ograniczenia:** pełne `npm run validate` tylko jeśli zakres okaże się przekrojowy/wysokiego ryzyka albo wymaga go plan/release.

## Poza zakresem

- Zmiana innych cen lub sposobu liczenia transportu.
- Zmiany produkcyjnej bazy, migracje i push bez odrębnych zgód z `docs/AUTONOMY_CONTRACT.md`.

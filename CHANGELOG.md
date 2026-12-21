# CHANGELOG

Wszystkie znaczące zmiany w tym projekcie są dokumentowane w tym pliku.

---

### [1.69.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.69.2...v1.69.3) (2026-12-14)

### Bug Fixes

- **studnie:** zabezpiecz brak dataset stopki ([0f6ddd5](https://github.com/blodytrav3l3r/Oferty_PV/commit/0f6ddd5f9660b3f2e1833a0076b87ecd6f8ef2b1))

### [1.69.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.69.1...v1.69.2) (2026-12-14)

### Bug Fixes

- **orders:** obsłuż brak dokumentu w podglądzie ([f19ebad](https://github.com/blodytrav3l3r/Oferty_PV/commit/f19ebad0fd397536cfdab47bf557525c6e36709b))

### [1.69.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.69.0...v1.69.1) (2026-12-14)

### Bug Fixes

- **orders:** zachowaj granice zależności preview ([f76d980](https://github.com/blodytrav3l3r/Oferty_PV/commit/f76d980bcf177659389af9011ec0675388dec77b))

## [1.69.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.68.7...v1.69.0) (2026-12-14)

### Features

- **studnie:** dodaj eksperymentalny model domyslny ([c4df63d](https://github.com/blodytrav3l3r/Oferty_PV/commit/c4df63dc24818f40120da815f230752c7a20e5f8))

### Bug Fixes

- **orders:** przeliczaj środek poślizgowy automatycznie ([ac8d877](https://github.com/blodytrav3l3r/Oferty_PV/commit/ac8d8777448d72302d9e159fc8e3c4035077871d))
- **studnie:** usun baner kontekstu oferty ([4c3d4da](https://github.com/blodytrav3l3r/Oferty_PV/commit/4c3d4dabfc7645fe4d542459baf4ba6c72097310))
- **ui:** unikaj błędów ai i niespójnego snapshotu rur ([c8d0490](https://github.com/blodytrav3l3r/Oferty_PV/commit/c8d04901f44e1921d1fb55c1d42ac96231939017))

### [1.68.7](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.68.6...v1.68.7) (2026-12-11)

### [1.68.6](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.68.5...v1.68.6) (2026-12-08)

### Features

- **offers:** dodaj kalkulator środka poślizgowego ([d390ceb](https://github.com/blodytrav3l3r/Oferty_PV/commit/d390ceb37d9f7602de346db5338272c619db494c))
- **offers:** dodaj środek poślizgowy do ofert ([8915bd8](https://github.com/blodytrav3l3r/Oferty_PV/commit/8915bd8dfd2e2f1be27d3e05ca89803aefc721e1))
- **offers:** uzupełnij cennik i wydruki środka ([b00dba0](https://github.com/blodytrav3l3r/Oferty_PV/commit/b00dba07a0fea9e104970276d6e1213a636b1395))
- **orders:** add lubricant order identity ([271c47b](https://github.com/blodytrav3l3r/Oferty_PV/commit/271c47b9dc402c756a02bbb76523d3937a204368))
- **seed:** uzupelnij stawki srodka w pakiecie ([ace38da](https://github.com/blodytrav3l3r/Oferty_PV/commit/ace38dac5abdc2b200ec98a91b9f40df734efe35))
- **ui:** dodaj domyślny cennik środka poślizgowego ([76e9718](https://github.com/blodytrav3l3r/Oferty_PV/commit/76e9718e6797640ffbcd480bfe36463b4b9e20c3))
- **ui:** przenieś środek poślizgowy na stronę cennika ([00aa978](https://github.com/blodytrav3l3r/Oferty_PV/commit/00aa97842af6d219eb121dfd02d4289a364171db))
- **ui:** rozbuduj cennik i oferty środka poślizgowego ([f3013f5](https://github.com/blodytrav3l3r/Oferty_PV/commit/f3013f51e35cfd13854ca3db4eab74b0c2682820))
- **ui:** rozbuduj cennik i oferty środka poślizgowego ([1912e38](https://github.com/blodytrav3l3r/Oferty_PV/commit/1912e383b0916ac2d97f92807e3fd032100588ce))
- **ui:** wydziel cennik środka poślizgowego ([c6eef09](https://github.com/blodytrav3l3r/Oferty_PV/commit/c6eef099fbba57ed48b1841ae3127e6941752002))

### Bug Fixes

- **config:** wybierz wolny port postgresql na windows ([3bc9732](https://github.com/blodytrav3l3r/Oferty_PV/commit/3bc97327d5ce455dea7ba15572efd74763e20d40))
- **docker:** bundle lubricant seed ([6212e6b](https://github.com/blodytrav3l3r/Oferty_PV/commit/6212e6bdd57428334053a3899a0d9a0b80ccc224))
- **offers:** popraw format środka poślizgowego ([ae3b641](https://github.com/blodytrav3l3r/Oferty_PV/commit/ae3b64187963287d5ee851593393298b7bb356b0))
- **offers:** ujednolic sekcje srodka na wydruku rur ([24bc550](https://github.com/blodytrav3l3r/Oferty_PV/commit/24bc550ff8ed79c4a2b32da124309ffa0ffd64f9))
- **seed:** zaokrąglij stawki środka poślizgowego do dwóch miejsc ([aab40d0](https://github.com/blodytrav3l3r/Oferty_PV/commit/aab40d004cdf48b633af01a98603a327e3f2404e))
- **studnie:** dopasuj wiersz środka na wydruku ([755ac34](https://github.com/blodytrav3l3r/Oferty_PV/commit/755ac347ed9aef1380d3ea9069aabcf869ff5590))
- **ui:** ładuj konfigurację środka niezależnie od wersji ([ab6fa44](https://github.com/blodytrav3l3r/Oferty_PV/commit/ab6fa441ab8c3b0feb3f503d3881840325082830))
- **ui:** napraw edycję środka poślizgowego ([e338e8a](https://github.com/blodytrav3l3r/Oferty_PV/commit/e338e8aa2f6d7a396ba235852a962e9f5ed79f52))
- **ui:** napraw edycję środka poślizgowego ([9afa821](https://github.com/blodytrav3l3r/Oferty_PV/commit/9afa821f77d9be3d3cd2d376217392d8e4686a7f))
- **ui:** ujednolić zapis cennika środka ([c27a508](https://github.com/blodytrav3l3r/Oferty_PV/commit/c27a508de8eeb428de9378e6200b94abb799324a))
- **ui:** uporządkuj edycję cennika środka ([168b023](https://github.com/blodytrav3l3r/Oferty_PV/commit/168b023040559637cff9a020ed0b70ed4d74963d))

### [1.68.5](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.68.4...v1.68.5) (2026-12-06)

### Bug Fixes

- **orders:** rezerwuj lokalnie id-pzk batchami ([1f0659f](https://github.com/blodytrav3l3r/Oferty_PV/commit/1f0659f719d368390a526a73df23208557c74554))
- **studnie:** popraw clipboard i drafty legacy ([9184645](https://github.com/blodytrav3l3r/Oferty_PV/commit/9184645f9a52e2d9db30c710573763991b871ec2))

### [1.68.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.68.3...v1.68.4) (2026-12-05)

### Bug Fixes

- **studnie:** kopiuj duże zakresy excela ([1a0f81b](https://github.com/blodytrav3l3r/Oferty_PV/commit/1a0f81bae962c868f28d7628e6f86938bf98a304))
- **studnie:** napraw duże wklejanie ([0ef4609](https://github.com/blodytrav3l3r/Oferty_PV/commit/0ef460976d3c10d0c851def1a0ead80ecba6d15a))
- **studnie:** napraw wklejanie dużych zakresów ([a81e6f6](https://github.com/blodytrav3l3r/Oferty_PV/commit/a81e6f66e5c5618d6ffae3acb92751a68ab89a1e))
- **studnie:** ogranicz undo wklejanych rzędnych ([1487386](https://github.com/blodytrav3l3r/Oferty_PV/commit/1487386a164b7357e5bf19067eb04dfb054b6284))
- **studnie:** wklejanie dużych zakresów ([e1b4eae](https://github.com/blodytrav3l3r/Oferty_PV/commit/e1b4eaeb479ada1b5f9e0425b78c59a32107806a))
- **studnie:** zachowaj granicę undo dużego wklejania ([a44c1d3](https://github.com/blodytrav3l3r/Oferty_PV/commit/a44c1d348a9720d228fcd2c282c5644aad622e6c))
- **ui:** popraw okno potwierdzenia i nazwę firmy ([dbd8bb3](https://github.com/blodytrav3l3r/Oferty_PV/commit/dbd8bb332ddcd1acd669f80237e685e89b36cceb))

### [1.68.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.68.2...v1.68.3) (2026-12-04)

### [1.68.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.68.1...v1.68.2) (2026-12-04)

### Bug Fixes

- **ci:** configure id pzk allocator in e2e d0537cf
- **orders:** guard position ids with durable high-water 4c88f12
- **orders:** zabezpiecz identyfikatory pozycji 02b1fa1
- **orders:** zabezpiecz powiazania i eksport id-pzk 86a0d75

### [1.68.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.68.0...v1.68.1) (2026-12-03)

### Features

- **orders:** dodaj identyfikatory pozycji do eksportów zamówień 42f981a
- **orders:** domknij integracje id_pzk fa9809a

### Bug Fixes

- **ci:** initialize id_pzk allocator in postgres smoke 6693262
- **deploy:** przenies log postgres do katalogu uzytkownika b027e9d
- **orders:** napraw testy id_pzk i job migracyjny 106a36b

## [1.68.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.67.0...v1.68.0) (2026-12-03)

### Features

- **orders:** relacyjna tozsamosc pozycji zamowien 6b0cd3c
- **orders:** zapisz podpozycje studni relacyjnie bbade12
- **prisma:** dodaj relacyjne powiązania użytkowników 43dd055

### Bug Fixes

- **deploy:** odrzucaj stare markery sqlite 8c81ace
- **offers:** utrzymaj poprawne wartości cen w eksporcie 8486a75
- **offers:** zachowaj precyzję transportu w eksporcie 4e85a39
- **offers:** zaokrąglaj kwoty przy zapisie i eksporcie 8aaa4d0
- **orders:** zabezpiecz inwentarz backfillu f324bef
- **studnie:** synchronizuj magazyn w konfiguratorze 7e8a7e1
- **studnie:** zachowaj id pozycji zamowienia 6535f7c
- **studnie:** zapewnij unikalne id studni fe449d5
- **ui:** ujednolicić pola filtrów ai/ml e6bd76c

## [1.67.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.66.1...v1.67.0) (2026-11-29)

### Features

- **telemetry:** dodaj statystyki grup technologicznych ([878c499](https://github.com/blodytrav3l3r/Oferty_PV/commit/878c49955ab886c1432dc8d035351c5de4c9161e))
- **telemetry:** rozszerz statystyki grup technologicznych ([51517bf](https://github.com/blodytrav3l3r/Oferty_PV/commit/51517bfeac5b1f04ef7f4f503ea65fb8eeff3fb6))

### Bug Fixes

- **api:** handle concurrent package imports ([4f35a2b](https://github.com/blodytrav3l3r/Oferty_PV/commit/4f35a2b4838e6c0e2323966a12651399448d2a7a))

### [1.66.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.66.0...v1.66.1) (2026-11-28)

### Features

- **telemetry:** dodaj status ai danych studni w ofercie ([d9a77c8](https://github.com/blodytrav3l3r/Oferty_PV/commit/d9a77c8f5be082ad1d27c7a711b306edc2d99429))

### Bug Fixes

- **auth:** report temporary session verification outages ([23873ca](https://github.com/blodytrav3l3r/Oferty_PV/commit/23873cabc5439657c86c3fec368c47d5772fcf24))
- **security:** ogranicz status ai do listy uczenia ([67a5683](https://github.com/blodytrav3l3r/Oferty_PV/commit/67a5683f91abdae7ff7443ceaab6b2719a4edb8a))
- **telemetry:** zabezpiecz podział danych treningowych ([96c09f0](https://github.com/blodytrav3l3r/Oferty_PV/commit/96c09f010bf86d76a03044dfa1ea8f3f5e1355ae))
- **test:** report measured excel benchmark gains ([d6ca24d](https://github.com/blodytrav3l3r/Oferty_PV/commit/d6ca24d8bce84f903fc042ba17e78319c9f306a9))
- **ui:** zawijaj akcje uczenia na małych ekranach ([f49c5cf](https://github.com/blodytrav3l3r/Oferty_PV/commit/f49c5cffb59cc4814cb02a15e75595a0e9bca4c0))

## [1.66.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.65.0...v1.66.0) (2026-11-28)

### Features

- **studnie:** rozróżnij brak kinety w ai ([0340e01](https://github.com/blodytrav3l3r/Oferty_PV/commit/0340e015e20731ae25639f68893bbbc8605110c7))
- **telemetry:** diagnozuj przecieki grup treningowych ([3d23fb0](https://github.com/blodytrav3l3r/Oferty_PV/commit/3d23fb03bc617fd2885d4fd708f53e6eba87252b))
- **telemetry:** utrwal metryki operacyjne ai ([661a8a7](https://github.com/blodytrav3l3r/Oferty_PV/commit/661a8a79d9b64b7989228cba7e36279411433aa5))

### Bug Fixes

- **deploy:** migrate postgres before app startup ([08e824a](https://github.com/blodytrav3l3r/Oferty_PV/commit/08e824a045ecba0edbde4a80188f2562024495f7))
- **studnie:** avoid double-counting partial totals ([32e38ec](https://github.com/blodytrav3l3r/Oferty_PV/commit/32e38ece85f47389cde90f1dac0930bd72da5375))
- **studnie:** naprawa timerów i parytetu uszczelek ([d387666](https://github.com/blodytrav3l3r/Oferty_PV/commit/d387666a748a65c0f5cf5c7feef0c745d65f902d))
- **telemetry:** disable online auc rollback ([7e0a011](https://github.com/blodytrav3l3r/Oferty_PV/commit/7e0a0110ca95bee2f78a055b738bde7b6018a6cc))
- **telemetry:** guard ai feedback and scan training data ([c1429f5](https://github.com/blodytrav3l3r/Oferty_PV/commit/c1429f576620ed932c7ef8b6e6933ad5fd79cccd))
- **telemetry:** popraw metryki ai i cykl modeli ([5952858](https://github.com/blodytrav3l3r/Oferty_PV/commit/5952858a8bccc7c63ccd84837ee0e36da24b7d5a))
- **telemetry:** popraw stabilnosc pr-auc i dostepnosc panelu ([acf3b8a](https://github.com/blodytrav3l3r/Oferty_PV/commit/acf3b8a0d52679a57017f68fe5a845b08621ba43))
- **telemetry:** wiąż metryki predykcji z proofem ([17154c9](https://github.com/blodytrav3l3r/Oferty_PV/commit/17154c99b0f0fd5edcb483e5656cd3b1cf9686d0))
- **ui:** uporządkuj dashboard ai i metryki api ([564df17](https://github.com/blodytrav3l3r/Oferty_PV/commit/564df17b3b198ee53252464b71d348bac32d7cb6))

## [1.65.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.28...v1.65.0) (2026-11-27)

### Features

- **telemetry:** dodaj p99 i ogranicz dane w logach ([d004919](https://github.com/blodytrav3l3r/Oferty_PV/commit/d0049192c54c9058800984588f9449ed8f58d1dc))
- **telemetry:** dodaj statystyki akcji predykcji ([be06aa9](https://github.com/blodytrav3l3r/Oferty_PV/commit/be06aa903f553ffa4cef26c65cefd159560a891a))
- **telemetry:** dodaj sygnaly zdrowia ai ([528a99e](https://github.com/blodytrav3l3r/Oferty_PV/commit/528a99e9731c88ea54977cba58c580cf1dcdfc8d))
- **telemetry:** mierz inferencje i feedback ai ([e20c83a](https://github.com/blodytrav3l3r/Oferty_PV/commit/e20c83a83211f0fc3e9ed4d1489ae0bbe287b69c))
- **telemetry:** utrwal reprodukowalność i lineage ml ([3be06cf](https://github.com/blodytrav3l3r/Oferty_PV/commit/3be06cf1f3955fa568d70079f019103f6a5db45d))
- **telemetry:** wyjaśnij metryki i utwardź akcje dashboardu ([4cef54f](https://github.com/blodytrav3l3r/Oferty_PV/commit/4cef54f785ef8c335aca12f493974325dc815a38))

### Bug Fixes

- **security:** ogranicz współbieżny import transferu ([8e192d5](https://github.com/blodytrav3l3r/Oferty_PV/commit/8e192d5014ca5b1676012a465265eff0861c3ca4))
- **telemetry:** enforce training eligibility across ai ([f25bcea](https://github.com/blodytrav3l3r/Oferty_PV/commit/f25bceab67526b1cbcd19dfb4a90855857602af8))
- **telemetry:** fail closed ai training user scope ([3dcde98](https://github.com/blodytrav3l3r/Oferty_PV/commit/3dcde98db36c2564cace845c269c59beee8c45ad))
- **telemetry:** fit ml scaler on train data ([f05f45b](https://github.com/blodytrav3l3r/Oferty_PV/commit/f05f45bc098750de7178c16b63efb78b79d842c0))
- **telemetry:** ogranicz identyfikatory w logach ([53ce1d8](https://github.com/blodytrav3l3r/Oferty_PV/commit/53ce1d8178e3b7b9cee48360a9b67b8eaee68394))
- **telemetry:** scope ai transfer data to allowed users ([fccf343](https://github.com/blodytrav3l3r/Oferty_PV/commit/fccf3435351a8993fcfd6ddb7c4be81cb415eaeb))
- **telemetry:** uczyń zapis feedbacku atomowym ([aa171ee](https://github.com/blodytrav3l3r/Oferty_PV/commit/aa171ee817d589e4ec8d638ad672b75436b88c96))
- **telemetry:** wyklucz usuniete konta z ai ([cd065be](https://github.com/blodytrav3l3r/Oferty_PV/commit/cd065be14ad1b789f54b23d4b49f36993aeb8684))
- **telemetry:** zabezpiecz współbieżność treningu ml ([37fe2de](https://github.com/blodytrav3l3r/Oferty_PV/commit/37fe2de75bce901e04c5128afaebcf5233f65795))
- **ui:** popraw responsywność dashboardu ai ([5d3d992](https://github.com/blodytrav3l3r/Oferty_PV/commit/5d3d992e25cecd35caa06831877e95a9b7f86889))

### [1.64.28](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.27...v1.64.28) (2026-11-26)

### [1.64.27](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.26...v1.64.27) (2026-11-26)

### Bug Fixes

- **api:** popraw zapis, paginację i loader ([dd6c18e](https://github.com/blodytrav3l3r/Oferty_PV/commit/dd6c18ea1042813c12c93d740126b6114378ad50))
- **offers:** dodaj bezpieczny start nowej oferty ([541c28e](https://github.com/blodytrav3l3r/Oferty_PV/commit/541c28e87009cb5a201f994908958973d9edd158))
- **offers:** resetuj kontekst nowej oferty ([f81a3f4](https://github.com/blodytrav3l3r/Oferty_PV/commit/f81a3f4b0b588d51f32f95e9d08ef2c8f14bb05f))
- **offers:** resetuj trasę po starcie nowej oferty ([c5bc298](https://github.com/blodytrav3l3r/Oferty_PV/commit/c5bc29815f04ba0b551c303281384adea471e22d))
- **studnie:** animuj slot wstawiania przy drag and drop ([9df17f2](https://github.com/blodytrav3l3r/Oferty_PV/commit/9df17f2581c545255672e13b35bfacfc2d1c7c7b))
- **studnie:** dobieraj najbliższą cenę kinety ([e3a1da3](https://github.com/blodytrav3l3r/Oferty_PV/commit/e3a1da365284242caf5b92cea6f7c1b13aaa7a8f))
- **studnie:** izoluj reset selekcji excela ([c0576b2](https://github.com/blodytrav3l3r/Oferty_PV/commit/c0576b21bab1d1ad9db6cf497e26a2295a78f295))
- **studnie:** ogranicz kolorowanie cen kinet ([e971a64](https://github.com/blodytrav3l3r/Oferty_PV/commit/e971a645f2234a17a1e1eca41716891b01c77290))
- **studnie:** oznacz zakresy cen kinet ([204c7a8](https://github.com/blodytrav3l3r/Oferty_PV/commit/204c7a8ac50d79830b194ba41542e0ff591e715e))
- **studnie:** pokaż miejsce upuszczenia na diagramie ([3a2f376](https://github.com/blodytrav3l3r/Oferty_PV/commit/3a2f37652d284b490dde6eb476ba9cd5f671eeca))
- **studnie:** popraw responsywny układ konfiguracji ([c8bc1da](https://github.com/blodytrav3l3r/Oferty_PV/commit/c8bc1daa4ec52da10813df4cca476857df296342))
- **studnie:** przywróć układ karty i usuń linię ([3684e98](https://github.com/blodytrav3l3r/Oferty_PV/commit/3684e985bb18898dab764bc19e7722ab3598f648))
- **studnie:** usuń baner blokady przy nowej ofercie ([5c8c030](https://github.com/blodytrav3l3r/Oferty_PV/commit/5c8c0302a094822ce0613a81dd3d68e033dcd674))
- **studnie:** usuwaj porzucony pusty szkic ([6f9a4eb](https://github.com/blodytrav3l3r/Oferty_PV/commit/6f9a4ebd50556ca5c0a1e6cac9f12286277bb2cb))
- **studnie:** wyceniaj kinetę według dolnej dennicy ([643d40a](https://github.com/blodytrav3l3r/Oferty_PV/commit/643d40a12a814a21172da813a0256cdb8af14187))
- **studnie:** zapisuj draft lokalnie bez przerwy ([f6d4120](https://github.com/blodytrav3l3r/Oferty_PV/commit/f6d4120d271029b8eaceaf59fa65ba9e7a9fabde))
- **ui:** pokazuj pasek przewijania cennika ([610f073](https://github.com/blodytrav3l3r/Oferty_PV/commit/610f07386910df95afbc1ea5847e0657b3682b22))
- **ui:** tolerate slow dashboard iframe startup ([dc97357](https://github.com/blodytrav3l3r/Oferty_PV/commit/dc973579f809e8e876971b3ec4dcefb2970d7080))
- **ui:** zawijaj długie nazwy użytkowników ([f6b25f8](https://github.com/blodytrav3l3r/Oferty_PV/commit/f6b25f8b10367813ba40ccbb4490f2247d60b6fe))

### [1.64.26](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.25...v1.64.26) (2026-11-24)

### Bug Fixes

- **deploy:** zachowaj przenośną instalację i uporządkuj repozytorium ([bd3f5b0](https://github.com/blodytrav3l3r/Oferty_PV/commit/bd3f5b0a661c135535101f0955ae29958c0149cc))

### [1.64.25](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.24...v1.64.25) (2026-11-24)

### Bug Fixes

- **docker:** osadzaj sha commita w obrazie ([7341776](https://github.com/blodytrav3l3r/Oferty_PV/commit/73417762e038bf3b0f953f60d3fe51bf30c67d2b))
- **offers:** aktualizuj kartoteke bez ponownego wyszukania ([12c4fc9](https://github.com/blodytrav3l3r/Oferty_PV/commit/12c4fc93a407313656c46332e67f27f8b165a57a))
- **studnie:** popraw kontrast i mock auth limiter ([ebd9c61](https://github.com/blodytrav3l3r/Oferty_PV/commit/ebd9c6167ef7ee411a0f5d82ef7119571b124934))
- **studnie:** popraw undo wklejania w excelu ([7d2bd16](https://github.com/blodytrav3l3r/Oferty_PV/commit/7d2bd166c17ba335fb1e0483a7dc27ecf3e83336))
- **studnie:** zachowaj puste pozycje w excelu ([1135be1](https://github.com/blodytrav3l3r/Oferty_PV/commit/1135be13f866b857f36494c46ba61b6d5e1dfec6))
- **ui:** dopracuj pulpit, szkice i komunikaty pz ([0aa625c](https://github.com/blodytrav3l3r/Oferty_PV/commit/0aa625c2738b64d97f2cd24016bc599cd3f4afd6))
- **ui:** grupuj użytkowników według roli ([9d0bf55](https://github.com/blodytrav3l3r/Oferty_PV/commit/9d0bf55e4f26244093973c8dfaaac4f48787da99))

### [1.64.24](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.23...v1.64.24) (2026-11-23)

### Bug Fixes

- **offers:** nadawaj numery ofert atomowo ([46bfd07](https://github.com/blodytrav3l3r/Oferty_PV/commit/46bfd07bfe932470d1e467f4a328e1e13829936f))
- **studnie:** użyj opiekuna do numeracji pz ([53ceab3](https://github.com/blodytrav3l3r/Oferty_PV/commit/53ceab3e5d47a194577c63f5cf76dbb22665b4e1))
- **ui:** popraw nawigację, oferty i wydruki ([811ec99](https://github.com/blodytrav3l3r/Oferty_PV/commit/811ec994ce6461bf023b8af59a8fdbefeef3f286))
- **ui:** popraw okno przypisywania opiekuna ([ba55580](https://github.com/blodytrav3l3r/Oferty_PV/commit/ba555801fb9c6a8c4adbed3ede1b73ac1f86dc77))
- **ui:** synchronizuj podgląd i pokazuj hash commita ([f017d3c](https://github.com/blodytrav3l3r/Oferty_PV/commit/f017d3cbe7091a40b13c0129d10eaaf8a0daeceb))

### [1.64.23](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.22...v1.64.23) (2026-11-22)

### Bug Fixes

- **studnie:** ukrywaj puste pozycje w excelu ([ffb03ee](https://github.com/blodytrav3l3r/Oferty_PV/commit/ffb03eec556075d25e09ce2f74a5f2936dca2001))

### [1.64.22](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.21...v1.64.22) (2026-11-22)

### Bug Fixes

- **studnie:** ukrywaj puste pozycje studni ([cdfb340](https://github.com/blodytrav3l3r/Oferty_PV/commit/cdfb340bb9e0b0b54ed457d911d2cbe019aa7e6d))

### [1.64.21](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.20...v1.64.21) (2026-11-22)

### Bug Fixes

- **rury:** zapewnij działające odnośniki do zamówień ([85143c3](https://github.com/blodytrav3l3r/Oferty_PV/commit/85143c3de2b80abf9750b6a041d12e5a9fd97445))

### [1.64.20](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.19...v1.64.20) (2026-11-22)

### Bug Fixes

- **rury:** pokazuj jedna cene transportu ([66905db](https://github.com/blodytrav3l3r/Oferty_PV/commit/66905db6cf768d6886886c8bf45eef192e807c2b))
- **rury:** popraw kolejność grup w tabeli ([d5f20e4](https://github.com/blodytrav3l3r/Oferty_PV/commit/d5f20e4736af695ee66423ea3288397777b75301))
- **rury:** usprawnij obsługę zamówień rur ([ce28e43](https://github.com/blodytrav3l3r/Oferty_PV/commit/ce28e43c33c464fbeea89692c6edb4b9dcc9b69c))
- **studnie:** drukuj magazyn ze zlecenia ([d3f22c0](https://github.com/blodytrav3l3r/Oferty_PV/commit/d3f22c0804dbac848ed0bc4809ace639b3fe62e6))
- **ui:** poszerz modal kolejności generowania ([c88c073](https://github.com/blodytrav3l3r/Oferty_PV/commit/c88c073e53c180c63da12d821194767aa82280d8))

### [1.64.19](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.18...v1.64.19) (2026-11-22)

### Bug Fixes

- **studnie:** ponawiaj zapis po konflikcie numeru ([d0da459](https://github.com/blodytrav3l3r/Oferty_PV/commit/d0da45916af26cd7e61bd1d5ff3fbb3b76887f32))

### [1.64.18](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.17...v1.64.18) (2026-11-22)

### Features

- **studnie:** dodaj wybór magazynu w zleceniach ([b47bac9](https://github.com/blodytrav3l3r/Oferty_PV/commit/b47bac9b66f9c8738218e1923d48e1fef88a281d))
- **studnie:** pokaż magazyny w kafelkach pz ([b8592f0](https://github.com/blodytrav3l3r/Oferty_PV/commit/b8592f0425412b2f20192385c5769c9bf89e8338))

### [1.64.17](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.16...v1.64.17) (2026-11-22)

### Bug Fixes

- **ui:** popraw wczytywanie zakładki rur ([6a6e151](https://github.com/blodytrav3l3r/Oferty_PV/commit/6a6e151d64801e0f84db9763afe21afa8398f206))

### [1.64.16](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.14...v1.64.16) (2026-11-21)

### Features

- **ui:** pokazuj commit pod wersją ([44006a9](https://github.com/blodytrav3l3r/Oferty_PV/commit/44006a94ed3af34a8d2f32de3d359899a4eeb657))

### Bug Fixes

- **docker:** weryfikuj lokalny commit kontenera ([6e788aa](https://github.com/blodytrav3l3r/Oferty_PV/commit/6e788aa3f82a3eeb44de3088b18332e4a7e50068))
- **orders:** nadaj nazwy plikom wydruków zleceń ([b782abc](https://github.com/blodytrav3l3r/Oferty_PV/commit/b782abcc7d89a528d61d1501f77f5454975ef15a))
- **orders:** odświeżaj studnię po usunięciu zleceń ([5f28b64](https://github.com/blodytrav3l3r/Oferty_PV/commit/5f28b641c44a8e156a5b31514d7c1208910ed1e4))
- **orders:** usuń stare numery wydrukowe ([b5817e6](https://github.com/blodytrav3l3r/Oferty_PV/commit/b5817e6c1835b45dd81195195a0c6631aab82385))
- **studnie:** popraw wydruk ślepej kinety i zakres powłoki ([1243596](https://github.com/blodytrav3l3r/Oferty_PV/commit/12435969abe2f00a75d8594ac60a75da0198f6c7))
- **studnie:** zabezpiecz wybór dolnej dennicy ([1fe0544](https://github.com/blodytrav3l3r/Oferty_PV/commit/1fe0544e4d932f738321877610bd8e26f862d327))
- **ui:** czekaj na gotowość iframe modułów ([d6a1dc9](https://github.com/blodytrav3l3r/Oferty_PV/commit/d6a1dc9a7113bc2e80d9738943876f7748a4a65b))
- **ui:** uporządkuj cykl życia ramek spa ([18c20c6](https://github.com/blodytrav3l3r/Oferty_PV/commit/18c20c6dc7fe45aee91bd74a340c4d57532eb9d8))

### [1.64.15](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.14...v1.64.15) (2026-11-21)

### Bug Fixes

- **ui:** uporządkować ładowanie i odzyskiwanie widoków iframe SPA
- **print:** sprzątać ramkę wydruku po błędach i przywracać tytuł strony
- **security:** ograniczyć komunikaty motywu do tego samego originu

### [1.64.14](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.13...v1.64.14) (2026-11-21)

### [1.64.13](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.10...v1.64.13) (2026-11-21)

### Bug Fixes

- **orders:** restore related well references in prints ([cd67f5e](https://github.com/blodytrav3l3r/Oferty_PV/commit/cd67f5ecfefa2f3f9ddbe7d25eb0468fee1bc4f4))
- **orders:** ujednolicenie wydruków pz ([71e4e54](https://github.com/blodytrav3l3r/Oferty_PV/commit/71e4e543812b8c95475fd252ce8a0e4e93c25ebb))
- **orders:** ujednolicić dane wydruków ([1712843](https://github.com/blodytrav3l3r/Oferty_PV/commit/171284362228eea8d71f1491cd0367ba133a4987))
- **studnie:** napraw kinety, wydruki i limit kąta ([133f37d](https://github.com/blodytrav3l3r/Oferty_PV/commit/133f37d2e8e92e1fdd8895ae50061d1b44d75965))

### [1.64.12](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.11...v1.64.12) (2026-11-21)

### Bug Fixes

- **orders:** ujednolicenie wydruków z zapisanym zleceniem produkcyjnym

### [1.64.11](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.10...v1.64.11) (2026-11-20)

### Bug Fixes

- **orders:** drukuj wysokość przejścia względem przypisanego elementu

### [1.64.10](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.9...v1.64.10) (2026-11-20)

### Bug Fixes

- **config:** pokazuj wersje aplikacji przy starcie ([71d7451](https://github.com/blodytrav3l3r/Oferty_PV/commit/71d745197a1e5db1aaa7f63b645ceff4fc0a46dd))

### [1.64.9](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.8...v1.64.9) (2026-11-20)

### Bug Fixes

- **studnie:** popraw podgląd przejść ([84d59e0](https://github.com/blodytrav3l3r/Oferty_PV/commit/84d59e0fd3ad78c58d85f2d5d5062fee4050ab9d))
- **studnie:** przypisz kinetę i transport do dolnego elementu ([eab8651](https://github.com/blodytrav3l3r/Oferty_PV/commit/eab8651fed29fcba79be4c0321a69ffaab165341))

### [1.64.8](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.7...v1.64.8) (2026-11-19)

### Bug Fixes

- **telemetry:** popraw wiarygodność panelu operacji i ml ([57a097a](https://github.com/blodytrav3l3r/Oferty_PV/commit/57a097a556b647535fb70835f7abec3be8161a8d))

### [1.64.7](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.59.0...v1.64.7) (2026-11-19)

### Features

- **orders:** numer zlecenia na wydruku z symbolem opiekuna ([a35a1af](https://github.com/blodytrav3l3r/Oferty_PV/commit/a35a1af20b1b1a98b1cfd09ff3e64d93f345a52f))
- **orders:** per-user production number ranges ([108d7b3](https://github.com/blodytrav3l3r/Oferty_PV/commit/108d7b391caaf949ad418975b7b87c378c328b17))
- **orders:** shared yearly order number pool per module ([3e8d3e2](https://github.com/blodytrav3l3r/Oferty_PV/commit/3e8d3e2f3844a9824de23fb955281b2cf504c9d4))
- **studnie:** niestandardowe przejścia szczelne w ofercie ([4a9afc5](https://github.com/blodytrav3l3r/Oferty_PV/commit/4a9afc56a7f576a75abcf6834b3df889d9d7a604))
- **studnie:** popup średnic typu custom i adnotacja pod średnicą ([485f7c9](https://github.com/blodytrav3l3r/Oferty_PV/commit/485f7c9c7201227356fdd67be97b06067254f77c))
- **studnie:** typy przejść niestandardowych z wariantami średnic ([0510d0e](https://github.com/blodytrav3l3r/Oferty_PV/commit/0510d0eed8c69a224716b1a9ffdb5f18624b9b64))

### Bug Fixes

- **deploy:** przypiecie digestow obrazow i licencje systemowe ([c2324aa](https://github.com/blodytrav3l3r/Oferty_PV/commit/c2324aa85d2db8c195474cf6e7de6f7de7bc80c3))
- **deploy:** wydłuż timeout startu postgres ([2bc3cc1](https://github.com/blodytrav3l3r/Oferty_PV/commit/2bc3cc108995f3510496f1cf9361eac4f395d53d))
- **orders:** keep print version in sync with editor state ([fdbcb5a](https://github.com/blodytrav3l3r/Oferty_PV/commit/fdbcb5a33537907e51cc1316e3d0dd7b366a374f))
- **orders:** numer z symbolem opiekuna na wydruku z panelu studnie ([35064e7](https://github.com/blodytrav3l3r/Oferty_PV/commit/35064e77310dccd739adfa597c270123e4b99a12))
- **orders:** reload print version fix for cached clients ([805c6cd](https://github.com/blodytrav3l3r/Oferty_PV/commit/805c6cdb3890cf435ed96f7ef7e3fca68f60aa4a))
- **orders:** wydruk z kartoteki używa świeżych danych z serwera ([9f6df71](https://github.com/blodytrav3l3r/Oferty_PV/commit/9f6df71b2813649dfdd14d0f529b74749100ef09))
- **orders:** zapisuj tylko zmienione zlecenia produkcyjne ([d89ec69](https://github.com/blodytrav3l3r/Oferty_PV/commit/d89ec69b0fede7028d9dd169906e497715cfb000))
- **orders:** zapisz i zamknij utrwala niezapisane zmiany zlecen ([af7a1f1](https://github.com/blodytrav3l3r/Oferty_PV/commit/af7a1f166cd9c9df73e2281f2f41428a148f246f))
- **orders:** zwracaj wersję w indeksie zleceń ([b9b9999](https://github.com/blodytrav3l3r/Oferty_PV/commit/b9b9999e4b6ad6b6f56d2c1ddf6767d7059bc68c))
- **seed:** zsynchronizować cenniki z bazą i nie ucinać dn ([f2ff035](https://github.com/blodytrav3l3r/Oferty_PV/commit/f2ff035a0fe21bff9531ead53c0c39d1212e81fa))
- **studnie:** dopasuj custom przejścia w excelu ([8529863](https://github.com/blodytrav3l3r/Oferty_PV/commit/85298637d246de016a6ca640257a0b4a73294e34))
- **studnie:** edycja elementow przy szkicu pz i ot dla custom ([6e1592f](https://github.com/blodytrav3l3r/Oferty_PV/commit/6e1592f0378a187246baa7df2a90d527e0b7039f))
- **studnie:** kineta w zleceniu aktualizuje parametry i cenę ([480a26d](https://github.com/blodytrav3l3r/Oferty_PV/commit/480a26d8b2a425285363f5d52dea94933c48d4cb))
- **studnie:** parametry studni propaguja sie do zlecen i excela ([7e246fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/7e246fa9a6e074472fb1f80eb38414abc80ef834))
- **studnie:** pokazuj custom w szczegółach karty ([eba482d](https://github.com/blodytrav3l3r/Oferty_PV/commit/eba482dcebec4b000cadf4dbb34301849a244caf))
- **studnie:** pomijaj pola pochodne w komparatorze draftu ([dd80fe6](https://github.com/blodytrav3l3r/Oferty_PV/commit/dd80fe6a72a92fb0fbb12eb77206ada7343a256f))
- **studnie:** popup rodzaju custom i średnica na schemacie ([5ad3245](https://github.com/blodytrav3l3r/Oferty_PV/commit/5ad3245e91e629c824f8ce72f201565d49e441de))
- **studnie:** powieksz checkboxy zaznaczania studni do zamowienia ([27b0d0b](https://github.com/blodytrav3l3r/Oferty_PV/commit/27b0d0b442e3670bc01cd7345aaa4ca942b8f0f8))
- **studnie:** powieksz pole klikniecia checkboxa studni ([083bdc0](https://github.com/blodytrav3l3r/Oferty_PV/commit/083bdc02443a97775b504d57f0e517e6af864b2e))
- **studnie:** przejścia niestandardowe jak katalogowe ([66c6dfe](https://github.com/blodytrav3l3r/Oferty_PV/commit/66c6dfec1be4c321b44299515463dd959aa229fb))
- **studnie:** rodzaj studni w zleceniu zmienia denn i nadbudowe ([66ecb65](https://github.com/blodytrav3l3r/Oferty_PV/commit/66ecb6543e94f21b4de2b302c00ebe1970e9a256))
- **studnie:** rozdziel custom od katalogowych na karcie ([4d4bedc](https://github.com/blodytrav3l3r/Oferty_PV/commit/4d4bedcf0cc922bde0d67647018c3989bb3e225b))
- **studnie:** równe szerokości pól średnic w modalu typu ([fc8bb34](https://github.com/blodytrav3l3r/Oferty_PV/commit/fc8bb34fbc28bc79faa7046aebb9fa0af546013b))
- **studnie:** sortowanie średnic i wygląd modala typu przejścia ([4e0cc78](https://github.com/blodytrav3l3r/Oferty_PV/commit/4e0cc78cb706c36f4913298fae55ab5872116640))
- **studnie:** ukryj panel podgladu przy szerokosci do 1200 px ([3e91d13](https://github.com/blodytrav3l3r/Oferty_PV/commit/3e91d13c4336143a66e576c08382d555d17e4370))
- **studnie:** usuń akcję nowego typu z dropdownu ([15ae3c1](https://github.com/blodytrav3l3r/Oferty_PV/commit/15ae3c1f09cef8dbcddd62ad742d136bcd4c2581))
- **studnie:** zapamiętane niestandardowe przejścia jako kafelki wyboru ([6f208af](https://github.com/blodytrav3l3r/Oferty_PV/commit/6f208af698b0497818450d368955d6478a344bd0))
- **studnie:** zapisuj stawkę pehd przy wersji cennika ([469c4da](https://github.com/blodytrav3l3r/Oferty_PV/commit/469c4da02843c421d347eda1e7d15829653a447b))
- **ui:** pokaz dane kontaktowe uzytkownika w pasku profilu ([e3ee7c7](https://github.com/blodytrav3l3r/Oferty_PV/commit/e3ee7c7e6773ef1045798716f882a2063c528bfa))
- **ui:** ujednolic przyciski zamykania okien ([842eae8](https://github.com/blodytrav3l3r/Oferty_PV/commit/842eae8e08fd60abc79f7254000f79db905886fe))
- **ui:** ujednolic przyciski zamykania w popupach ([916bde1](https://github.com/blodytrav3l3r/Oferty_PV/commit/916bde1ed8f8c4a7336d94cc152e85e1d3c93404))

## [1.64.6](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.5...v1.64.6) (2026-11-18)

### Fixes

- **ui:** import cennika studni nie ucina już DN `"x/y"` do pierwszej liczby — `dn` nie przechodzi przez `coerceNumerics`, a ta funkcja waliduje pełny tekst liczby zamiast `parseFloat` (nie-liczba → `invalid-number` zamiast cichego obcięcia, także dla cen)
- **pricelist:** pakiet instalacyjny i `data/seed_*.json` odtwarzają aktywne cenniki z bazy aplikacji (`Rv4-20261030`, `Sv7-20261109`, `Pv2-20261027`); `prices:verify` porównuje seed ↔ pakiet ↔ ACTIVE, loguje bazę i kończy `exit 1` przy dryfie (`--strict`)
- **api:** `stableJson` pomija `undefined` jak `JSON.stringify`, więc hash pakietu policzony w pamięci zgadza się z hashem pliku; pakiet nie ujawnia loginów (`createdBy`/`approvedBy` = `null`)
- **studnie:** `scripts/fix-studnie-dn-slashes.ts` przywraca `dn` `"x/y"` z najnowszej wcześniejszej wersji (dry-run domyślnie, `--apply` przez `replaceVersionRows`); naprawiono 5 przejść `Jajowa-*` w `Sv7-20261109`

## [1.64.5](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.4...v1.64.5) (2026-11-18)

### Fixes

- **ui:** pasek profilu na pulpicie pokazuje obok nazwy i roli login, e-mail i telefon użytkownika (wcześniej tylko awatar, nazwa i przyciski „Hasło”/„Wyloguj”)

## [1.64.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.3...v1.64.4) (2026-11-18)

### Fixes

- **ui:** przyciski zamykania w popupach wydruku, przejść w Excelu, „Kolejności generowania” i transportu rur korzystają z jednej geometrii `btn-icon` (31,5×31,5, ikona 16px); ciemny modal wydruku zachowuje tylko własną paletę, a przyciski z samą ikoną X mają `aria-label`

## [1.64.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.2...v1.64.3) (2026-11-18)

### Fixes

- **ui:** przyciski X we wszystkich oknach mają jedną geometrię — bazowy `.btn-icon` wymusza ikonę 16px, a warianty `fu-modal-close`, `unit-popup-close`, `om-close` i `admin-action-btn` wraz z nadpisaniami 14/18px zostały usunięte
- **studnie:** checkboxy zaznaczania studni do zamówienia w „Zestawieniu ofertowym” mają 22px, a klikalne jest całe pole komórki (wcześniej natywne ~13px), w tym „zaznacz wszystkie”
- **test:** harness E2E nazwy aplikacji mockuje `GET /api/orders-rury` przez `page.route`; zapis do globalnej tablicy przegrywał wyścig z `loadOrdersRury()` i dawał fałszywy `T5 enter title`

## [1.64.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.1...v1.64.2) (2026-11-18)

### Fixes

- **studnie:** parametry studni są jednym źródłem prawdy dla kalkulatora, Excela i zleceń — zmiana kinety, spocznika, jego wysokości, klasy betonu, usytuowania, redukcji, stopni lub materiału propaguje się do roboczych PZ (zaakceptowane pozostają zamrożone), a wybór w zleceniu wraca do studni; puste pola legacy nie nadpisują zapisanych wartości PZ
- **studnie:** `RODZAJ STUDNI` w zleceniu ustawia jednocześnie dennicę i nadbudowę studni (wcześniej tylko jedno z pól, więc w „Parametry tej studni” zostawał Beton); klasa nośności E600/F900 wymusza żelbet, a zmiana unieważnia zamrożone ceny
- **studnie:** wybór kinety w zleceniu aktualizuje parametry i cenę studni tak jak w konfiguratorze — brak domyślnego `spocznikH` cofał kinetę na „brak”; wybór wysokości spocznika przy „Brak” włącza kinetę Beton
- **studnie:** szkic PZ nie blokuje już edycji elementów studni, a przejście dodane ręcznie trafia do kręgu wierconego; zamknięcie modala uwag nie zamyka Excela
- **zlecenia:** „Zapisz i zamknij” utrwala także edycje, których nikt nie zapisał wcześniej — kafle i pola formularza modyfikowały tylko wpis PZ w RAM, więc zmiany ginęły przy zamknięciu
- **zlecenia:** wydruk z kartoteki (`#/zlecenia`) pobiera świeży rekord z serwera przed drukiem — lista odświeżana co 60 s drukowała stan sprzed zmiany zapisanej w edytorze (np. kąt stopni)

## [1.64.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.64.0...v1.64.1) (2026-11-17)

### Fixes

- **zlecenia:** wydruk z modułu Studnie (`Zlecenie`) pokazywał numer z literą roku — `saveProductionOrder()` przebudowuje wpis PZ z formularza i gubił `productionOrderPrintNumber`; PUT zwraca teraz numer wydrukowy w `saved` (symbol opiekuna liczy serwer), a front merguje go do RAM jak `version` (także po tworzeniu wsadowym); modal potwierdzenia wydruku pokazuje ten sam numer co wydruk

## [1.64.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.63.3...v1.64.0) (2026-11-17)

### Features

- **zlecenia:** wydruk zlecenia produkcyjnego pokazuje numer z symbolem opiekuna zamiast litery roku (`N/00002/26` → `SA/00002/26`); symbol pochodzi z `users.symbol` właściciela PZ, brak symbolu lub numer bez separatorów → numer bez zmian; numer w bazie, na liście zleceń i na etykiecie pozostaje w formacie roku

## [1.63.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.63.2...v1.63.3) (2026-11-17)

### Bug Fixes

- **drafty:** modal odzysku nie wyskakuje już bez realnej zmiany — komparator pomija pola pochodne, które nigdy nie trafiają do zapisanej oferty: zamrożone ceny pozycji (`frozenPrice*`, `frozenName`, `frozenTransitionPrice`, `frozenDrilling*`), pieczątka solvera (`_solverErrorsGen`) i krok kreatora (`wizardStep`); wcześniej draft był zapisywany po każdym wejściu w ofertę, a przy następnym otwarciu zgłaszany jako „różni się od zapisanej wersji”
- **drafty:** `clearContext` po udanym zapisie anuluje też zaplanowany push kopii serwerowej (L2), więc nie odtwarza ghost-draftu po SAVED

## [1.63.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.63.1...v1.63.2) (2026-11-17)

### Bug Fixes

- **studnie:** podgląd studni nie wchodzi już w siatkę 2-kolumnową przy szerokości ≤1200 px — reguła ukrywająca panel była nadpisana kolejnością CSS, przez co panel dzielił wysokość z listą studni i przewijał się, a schemat (kotwiczony do dołu) wypadał poza widok

## [1.63.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.63.0...v1.63.1) (2026-11-17)

### Bug Fixes

- **zlecenia:** nowy cache-bust po poprawce wersji przy wydruku — przeglądarka pobiera świeży `printManager.js` zamiast kopii z `?v=1.63.0`

## [1.63.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.62.0...v1.63.0) (2026-11-17)

### Features

- **numeracja:** każdy opiekun ma stały zakres numerów zleceń produkcyjnych (`users.productionRangeFrom`/`productionRangeTo`) — numery PZ generowane z zakresu opiekuna zamówienia/oferty, ten sam zakres co roku, zmienia się tylko litera roku; najniższe wolne numery z zakresu, zwrócone numery wracają do obiegu
- **numeracja:** blokada nakładających się zakresów między użytkownikami przy zapisie (400 `RANGE_OVERLAP`), walidacja niepełnego/odwróconego zakresu (400 `RANGE_INCOMPLETE`/`RANGE_INVALID`)
- **users:** formularz użytkownika w Pulpicie ma pola „Zakres numerów zleceń produkcyjnych — od/do” w miejsce „Nr Zamówień (start)”

### Bug Fixes

- **numeracja:** wyczerpany zakres lub brak zakresu opiekuna zwraca jawne 409 (`PRODUCTION_RANGE_EXHAUSTED` / `PRODUCTION_RANGE_MISSING`) zamiast cichego 500
- **zlecenia:** wydruk z edytora zlecenia nie blokuje kolejnego zapisu fałszywym 409 — `print-count` zwraca świeżą wersję dokumentu, a edytor i lista PZ scali ją do RAM
- **pulpit:** kafelek użytkownika pokazuje zakres numerów PZ („Zakres PZ”) bezpośrednio przy telefonie i e-mailu

### Removed

- **pulpit:** karta „Globalny start numeracji zleceń” i endpointy `GET/PUT /api/settings/production-start-number` — numeracja PZ nie jest już globalna

## [1.62.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.61.3...v1.62.0) (2026-11-17)

### Features

- **zamówienia:** jedna wspólna pula numerów na rok dla wszystkich użytkowników (`order_global_counters`, per moduł) — studnie `ZS/00001/2026`, rury `ZK/00001/2026`, reset automatyczny z rokiem kalendarzowym (Europe/Warsaw); podgląd numeru z serwera, bez rezerwacji
- **zamówienia:** prefiks zamówień rur `ZR` → `ZK` (stare numery `…/ZR/…` nadal rozpoznawane w imporcie/eksporcie)

### Bug Fixes

- **numeracja:** rok numeracji liczony w strefie Europe/Warsaw także dla zamówień i zleceń produkcyjnych (wcześniej strefa serwera — numer zmieniał się o innej godzinie niż kalendarz)
- **users:** `GET /api/users` nie zwraca już per-user `nextOrderNumber` (numeracja nie jest już per użytkownik)

## [1.61.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.61.2...v1.61.3) (2026-11-16)

### Features

- **studnie:** klik w nazwę przejścia niestandardowego otwiera popup „Zmień rodzaj przejścia" z katalogiem i typami custom; podmiana typu zachowuje pierwszy wariant średnicy i czyści zamrożenia

### Bug Fixes

- **studnie:** schemat studni pokazuje rzeczywistą średnicę przejścia niestandardowego (dotąd domyślne 160) — `parseTransitionGeometry` czyta `dn` pozycji custom

## [1.61.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.61.1...v1.61.2) (2026-11-16)

### Bug Fixes

- **studnie:** kafelek przejścia niestandardowego — klik w DN otwiera popup wyboru średnic typu (jak PVC-lite), adnotacja „poza cennikiem” jako tekst pod średnicą bez ramki; panel dodawania nie pokazuje wagi

## [1.61.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.61.0...v1.61.1) (2026-11-16)

### Bug Fixes

- **studnie:** średnice przejść niestandardowych sortowane rosnąco (modal typu, walidacja, normalizacja) oraz estetyka modala typu na klasach `.cp-*` zgodnych z S.O.K. — bez stylów inline

## [1.61.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.60.1...v1.61.0) (2026-11-16)

### Features

- **studnie:** typy przejść niestandardowych z wieloma średnicami DN — nazwa i warianty (DN, waga, cena netto) zapisywane na ofercie i zamówieniu, kafelek typu w panelu dodawania z edycją średnic, auto-waga dla ścianki 15 cm, rabat studni bez wiercenia

## [1.60.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.60.0...v1.60.1) (2026-11-16)

### Bug Fixes

- **studnie:** przycisk „Niestandardowe" przeniesiony do popupu „Pokaż / Ukryj przejścia" (ostatni kafelek, inny kolor) — był niewidoczny przy domyślnie ukrytych typach

### Features

- **studnie:** zapamiętane niestandardowe przejścia oferty jako kafelki wyboru w panelu „Rodzaj materiału" — klik dodaje kopię z zapamiętaną nazwą, DN i ceną, bez zapisu w bazie

## [1.60.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.59.0...v1.60.0) (2026-11-16)

### Features

- **studnie:** przejścia szczelne spoza cennika (custom) w ofercie, zleceniu, karcie budowy i Excelu — cena netto, rabat studni, bez wiercenia i bez zapamiętywania szablonów

## [1.59.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.57.0...v1.59.0) (2026-11-15)

### Features

- **studnie:** uwzględnij masę kinety w wycenie ([ef8a585](https://github.com/blodytrav3l3r/Oferty_PV/commit/ef8a5855fd5036a12f96516f09b131966fc67468))

### Bug Fixes

- **audit:** poprawa eksportów, logowania i dostępności ([9576be7](https://github.com/blodytrav3l3r/Oferty_PV/commit/9576be7d925e4429ad47c9e93fb2366653ecbb94))
- **ci:** napraw walidację i testy transportu ([43d96c5](https://github.com/blodytrav3l3r/Oferty_PV/commit/43d96c5d732bc1140d39cbfb4c8b123c176659cc))
- **offers:** stabilizuj jednostke bazowa nowej oferty ([f94fabf](https://github.com/blodytrav3l3r/Oferty_PV/commit/f94fabfadac32055833b9bff68dcaece1b3414a2))
- **offers:** zaokrąglaj ceny do groszy ([ce319ad](https://github.com/blodytrav3l3r/Oferty_PV/commit/ce319add54846e008bd46c7d62c389456036e3d6))
- **orders:** popraw walidację i testy numerów pz ([67a6cd0](https://github.com/blodytrav3l3r/Oferty_PV/commit/67a6cd05351fd31a04d1501445d7a299434d0b3c))
- **orders:** zabezpiecz zapis pz i wdrozenia ([92e876f](https://github.com/blodytrav3l3r/Oferty_PV/commit/92e876fc36a936238e3ab7eb47c58dc752261882))
- **rury:** rozdziel grosze transportu bez strat ([15043ff](https://github.com/blodytrav3l3r/Oferty_PV/commit/15043ffdd845741e81edc103552268b346d8112a))
- **seed:** anonimizuj autorów pakietu cenników ([4debf1a](https://github.com/blodytrav3l3r/Oferty_PV/commit/4debf1a69bbc0c041a8464a692b63be034612ec7))
- **studnie:** aktywuj kinetę po wyborze wysokości ([c14f81c](https://github.com/blodytrav3l3r/Oferty_PV/commit/c14f81c1b521344c80e42845a2a35c945b92cf4c))
- **studnie:** wyjaśnij zakres malowania dennicy ([f484c3e](https://github.com/blodytrav3l3r/Oferty_PV/commit/f484c3e4dd22ad4e018ddc40400a40bea487c8a1))
- **ui:** ujednolic nagłówek zalogowanej aplikacji ([0773f7b](https://github.com/blodytrav3l3r/Oferty_PV/commit/0773f7b8a326dc5aa1122afdd92dd1ed860c38f5))

## [1.59.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.57.0...v1.59.0) (2026-11-15)

### Features

- **studnie:** uwzględnij masę kinety w wycenie ([ef8a585](https://github.com/blodytrav3l3r/Oferty_PV/commit/ef8a5855fd5036a12f96516f09b131966fc67468))

### Bug Fixes

- **audit:** poprawa eksportów, logowania i dostępności ([9576be7](https://github.com/blodytrav3l3r/Oferty_PV/commit/9576be7d925e4429ad47c9e93fb2366653ecbb94))
- **ci:** napraw walidację i testy transportu ([43d96c5](https://github.com/blodytrav3l3r/Oferty_PV/commit/43d96c5d732bc1140d39cbfb4c8b123c176659cc))
- **offers:** stabilizuj jednostke bazowa nowej oferty ([f94fabf](https://github.com/blodytrav3l3r/Oferty_PV/commit/f94fabfadac32055833b9bff68dcaece1b3414a2))
- **offers:** zaokrąglaj ceny do groszy ([ce319ad](https://github.com/blodytrav3l3r/Oferty_PV/commit/ce319add54846e008bd46c7d62c389456036e3d6))
- **orders:** popraw walidację i testy numerów pz ([67a6cd0](https://github.com/blodytrav3l3r/Oferty_PV/commit/67a6cd05351fd31a04d1501445d7a299434d0b3c))
- **orders:** zabezpiecz zapis pz i wdrozenia ([92e876f](https://github.com/blodytrav3l3r/Oferty_PV/commit/92e876fc36a936238e3ab7eb47c58dc752261882))
- **rury:** rozdziel grosze transportu bez strat ([15043ff](https://github.com/blodytrav3l3r/Oferty_PV/commit/15043ffdd845741e81edc103552268b346d8112a))
- **seed:** anonimizuj autorów pakietu cenników ([4debf1a](https://github.com/blodytrav3l3r/Oferty_PV/commit/4debf1a69bbc0c041a8464a692b63be034612ec7))
- **studnie:** aktywuj kinetę po wyborze wysokości ([c14f81c](https://github.com/blodytrav3l3r/Oferty_PV/commit/c14f81c1b521344c80e42845a2a35c945b92cf4c))
- **studnie:** wyjaśnij zakres malowania dennicy ([f484c3e](https://github.com/blodytrav3l3r/Oferty_PV/commit/f484c3e4dd22ad4e018ddc40400a40bea487c8a1))
- **ui:** ujednolic nagłówek zalogowanej aplikacji ([0773f7b](https://github.com/blodytrav3l3r/Oferty_PV/commit/0773f7b8a326dc5aa1122afdd92dd1ed860c38f5))

## [1.58.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.58.0...v1.58.1) (2026-11-15)

### Bug Fixes

- **ui:** ujednolic nagłówek zalogowanej aplikacji i zachowaj trasę po logowaniu

## [1.58.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.57.0...v1.58.0) (2026-11-14)

### Features

- **orders:** globalna numeracja zleceń produkcyjnych bez inicjałów oraz wspólna pula recyklingu
- **ui:** menedżer cenników widoczny wyłącznie dla administratorów

### Bug Fixes

- **orders:** blokuj ponowne użycie numeru podczas równoległego zapisu i zwrotu
- **prisma:** odtwórz rezerwacje numerów historycznych bez ryzyka przepełnienia sekwencji

## [1.57.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.56.8...v1.57.0) (2026-11-12)

### Features

- **clients:** osoba pomijana w ofercie ([f73f0db](https://github.com/blodytrav3l3r/Oferty_PV/commit/f73f0db93116c2a686778a75bcf8c92e34ea543f))
- **ui:** domyślny zakres panelu opieki 7 dni ([ea0ed2e](https://github.com/blodytrav3l3r/Oferty_PV/commit/ea0ed2ebae3cdf678eb8c46b74a980d8adcc8181))
- **ui:** filtruj kolejkę opieki według statusu ([5cbef61](https://github.com/blodytrav3l3r/Oferty_PV/commit/5cbef61ad599ac12ffb959490ca0415c750db5da))
- **ui:** karta oferty w kartotece jak wpis papierowy ([9c2bd5d](https://github.com/blodytrav3l3r/Oferty_PV/commit/9c2bd5d1d1e3ca38b567b7ec952c8657d6f6280f))
- **ui:** usprawnij filtry i terminy kolejki opieki ([24112f3](https://github.com/blodytrav3l3r/Oferty_PV/commit/24112f3969f900519555359cc5eeecceb43f40c8))

### Bug Fixes

- **ci:** golden dom bez atrybutow autofill ([8569c49](https://github.com/blodytrav3l3r/Oferty_PV/commit/8569c49b75761ee1b2ff2a4bf1fe50af0c9ef872))
- **clients:** przycisk anuluj zamiast ikony x ([4df6651](https://github.com/blodytrav3l3r/Oferty_PV/commit/4df66517bf68b0ce6cb1eb8832f417ab8f4d76f3))
- **config:** uzyj postgres_test_url w prices verify poza dockerem ([647c58d](https://github.com/blodytrav3l3r/Oferty_PV/commit/647c58d23b798365d43d60cca3ac1908b676121c))
- **offers:** numeracja według jednostki i roku ([329ff39](https://github.com/blodytrav3l3r/Oferty_PV/commit/329ff39d39b9702d9c3fba8c52d93735adabedcd))
- **studnie:** dostępność w siatce i podgląd bez utraty edycji ([1a95dbd](https://github.com/blodytrav3l3r/Oferty_PV/commit/1a95dbde9b64103d2d9fd3a0c701ef8eb91f144f))
- **studnie:** napraw odczyt wyliczonego transportu i pol karty budowy ([156ad9c](https://github.com/blodytrav3l3r/Oferty_PV/commit/156ad9c0885cb08a1ffa9f84ff0fa8af1908bd90))
- **studnie:** nie ucinaj dołu diagramu i zablokuj scroll strony ([ade93d0](https://github.com/blodytrav3l3r/Oferty_PV/commit/ade93d0d96a09c2f903768e5b66fe35bd977b003))
- **studnie:** zachowaj dostępność w wersjach cennika ([c731ac3](https://github.com/blodytrav3l3r/Oferty_PV/commit/c731ac3939b6e41dddb51d583806b98b44bac7d6))
- **ui:** checkboxy kategorii w kolumnach tabeli cennika studni ([f35d703](https://github.com/blodytrav3l3r/Oferty_PV/commit/f35d7031f87b76036cb75ae182302ef96702d2ee))
- **ui:** jedna strefa przewijania w cenniku ([ca6c854](https://github.com/blodytrav3l3r/Oferty_PV/commit/ca6c8542404f7adcb98a523cc3a5ffa27e35ec60))
- **ui:** pokaż termin odłożenia w kolejce ([5d51f4a](https://github.com/blodytrav3l3r/Oferty_PV/commit/5d51f4a780b9c4d993e0f0c91b68235ac9731365))
- **ui:** przyciski edytora kontaktów w prawej szynie ([a494899](https://github.com/blodytrav3l3r/Oferty_PV/commit/a49489960dae168d71063d053687fee876e34e34))
- **ui:** rail wersji dochodzi do dolu okna w cenniku ([9e4c16c](https://github.com/blodytrav3l3r/Oferty_PV/commit/9e4c16ce19523024c02b3853cdafb3aba73edb00))
- **ui:** ustal rozmiar pola kątów i dodaj zakres dat od-do ([6ad1d18](https://github.com/blodytrav3l3r/Oferty_PV/commit/6ad1d18b1e7b7ae391497eed37e1a95184dec99f))

### 1.56.18 (2026-11-11)

### Features

- **ui:** pasek zakładek cennika pokazuje tylko aktywną oś — PRECO nie jest już 12. zakładką w pasku studni (dostępne z listwy Rury/Studnie/PRECO)
- **ui:** pasek wersji nad siatką ma równe odstępy między tytułem, statusem i podpowiedzią (`.pv-version-bar__title`)
- **ui:** `#/cennik` ma jedną strefę przewijania — poziomy pasek jest zawsze na dole okna, pionowy przy prawej krawędzi (bez przerwy od paddingu), a nie na końcu długiej tabeli; dotyczy Rury, Studnie i PRECO
- **ui:** studnie - checkboxy kategorii (M.WL/M.KLB/FS.WL/FS.KLB) są w prawdziwych kolumnach tabeli i stoją w jednej linii z checkboxami elementów
- **ui:** `#/cennik` - rail wersji dochodzi do dolnej krawędzi okna (ukryty pasek kreatora nie ucina go już o 60px)
- **ui:** kartoteka - karty ofert w jednym rzędzie (ikona, numer z cennikiem, klient, status, cena, akcje), srebrna powierzchnia, zamówienie jako zielony pasek z kwotą i „Edytuj zamówienie"; wszystkie zamówienia widoczne od razu (bez „+N więcej"), cennik jako sam tekst bez ramki i typu, autor oraz opiekun przy statusie opieki
- **pdf:** karta budowy - „KARTA BUDOWY" i „Nr zamówienia" w jednej linii (tytuł z lewej, numer z prawej); osoby do kontaktu (budowa i zamawiający) w jednej linii na osobę: imię i nazwisko, telefon, e-mail (PDF i DOCX)
- **pdf:** karta budowy - pola łączone w pary w jednej linii: kod pocztowy | miejscowość | ulica i numer, kod kontrahenta | firma, nr powiązanej oferty | data zamówienia, warunki płatności | ilość dni, rodzaj transportu | koszt transportu
- **ui:** pulpit i kartoteka - wybrany zakres panelu opieki ma akcent, terminy w formacie `DD.MM.RRRR`, a „Data kontaktu" korzysta z kalendarza SOK z wierszem „Godzina"
- **ui:** kartoteka - modal kontaktu zwrotnego ma przycisk zamknięcia `×`

### 1.56.16 (2026-11-11)

### Tests

- **config:** kontrakt testowy commita (`docs/agents/testing.md`) — zmiana logiki wymaga testu w tym samym commicie, zmiana czysto wizualna nie; wskaźnik w `AGENTS.md`
- **config:** pre-commit blokuje `migration.sql` bez pliku `tests/**` (`scripts/check-migration-tests.mjs`, test w `test:docs`)

### 1.56.15 (2026-11-10)

### Tests

- **ui:** E2E panelu opieki pod domyślny zakres 7d — `aria-pressed` na pillu zamiast promptu o wybór zakresu, skeleton przy auto-loadzie, błąd panelu bez klikania zakresu

### 1.56.14 (2026-11-10)

### Bug Fixes

- **clients:** stopka edycji klienta ma jawny przycisk „Anuluj” (secondary) obok „Zapisz” (primary) zamiast samej ikony `×`

### 1.56.13 (2026-11-10)

### Features

- **clients:** checkbox „Do oferty” przy każdej osobie katalogu — odznaczona nie wczytuje się domyślnie do oferty; picker startuje bez niej i oznacza ją jako pomijaną (kolumna `client_contacts_rel.excluded`, migracja `0004`)

### Bug Fixes

- **ui:** kompaktowe przyciski edytora kontaktów klienta i checkbox „Do oferty” 15 px w kolorze akcentu

### 1.56.12 (2026-11-10)

### Features

- **ui:** panel opieki i KPI pulpitu startują z zakresem 7 dni; zapis legacy `all` migruje do `7d` przy odczycie stanu

### Bug Fixes

- **ui:** przyciski edytora kontaktów klienta w jednej prawej szynie — `Dodaj osobę` wyrównany do krawędzi sekcji, usunięty podwójny odstęp między kartami osób

### 1.56.11 (2026-11-10)

### Bug Fixes

- **ci:** golden DOM Excela odporny na politykę autouzupełniania — hash zmieniał się tylko dla pierwszej zakładki (1000), bo `autocomplete` nadaje `MutationObserver` po odczycie DOM

### Refactors

- **config:** `build.bat` deleguje do `npm run build` (jedno źródło prawdy); `start.bat` pokazuje nazwę procesu na porcie 3000 i nie zabija obcych procesów domyślnym Enterem; `prod.bat` niezależny od katalogu roboczego
- **config:** `setup-ai.bat` usunięty (duplikat `npm run ai:setup`); liczba plików BAT 15 → 14

### Tests

- **config:** guard `docs/DELETION_LOG.md` jako `npm run test:docs` w `test:quick` i `test:quick:lite`

### Documentation

- **config:** kontrakt skryptów BAT (warstwy L1/L2/L3, nagłówek, kody wyjścia) w `docs/agents/commands.md`; listy `.bat` w `RELEASE_PROCESS.md`, `VERSIONING.md` i `CONTRIBUTING.md` wskazują `scripts/bat-files.mjs`

### 1.56.10 (2026-11-10)

### Bug Fixes

- **studnie:** diagram studni nie jest już ucinany na dole (dennica, etykieta DN)
- **studnie:** jeden kontener przewijania; pasek strony nie zwęża siatki
- **studnie:** `scrollbar-gutter: stable` eliminuje przeskok szerokości po pojawieniu się paska

### 1.56.9 (2026-11-09)

### Features

- **studnie:** pola dostępności (DOST., M.WL, M.KLB, FS.WL, FS.KLB) w siatce cennika
- **studnie:** kontrolka kategorii zaznacza widoczne elementy grupy

### Bug Fixes

- **studnie:** podgląd zapisanej wersji nie gubi roboczej siatki i trybu edycji
- **studnie:** odczyt osi nie nadpisuje wierszy podczas podglądu wersji
- **studnie:** pomiń nieaktualne wczytania wersji i blokuj edycję pól poza trybem edycji
- **studnie:** zgłoś brak potwierdzenia zapisu cennika zamiast cichego sukcesu

### [1.56.8](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.56.5...v1.56.8) (2026-11-08)

### Features

- **docs:** uporządkuj launchery windows ([e8f1307](https://github.com/blodytrav3l3r/Oferty_PV/commit/e8f13079e1bf416c3fa1e5bf3ee907d0587c29d4))
- **ui:** dodaj jednostki i ujednolic etykiety ofert ([309cae3](https://github.com/blodytrav3l3r/Oferty_PV/commit/309cae33db47de9fbe4c52d09856c69b3cae52f5))
- **ui:** ujednolicenie formularzy i filtrów dat ([50f4d89](https://github.com/blodytrav3l3r/Oferty_PV/commit/50f4d89fb6f9f613798c4d2cd7b15bf1b77e5944))
- **ui:** ujednolicić formularz danych klienta ([23fd16c](https://github.com/blodytrav3l3r/Oferty_PV/commit/23fd16ce86504e6f59dbfd6582705551ba456a61))
- **ui:** ujednolicić kartę budowy i workflow dev ([73e84b4](https://github.com/blodytrav3l3r/Oferty_PV/commit/73e84b4fbbff23364024d6b54e2f9b16b64ad024))

### Bug Fixes

- **auth:** popraw stabilność testów preferencji ([1035045](https://github.com/blodytrav3l3r/Oferty_PV/commit/103504513c1675b693a649c746d137816f1c0af4))
- **ci:** napraw testy postgresql 18 ([84f9a80](https://github.com/blodytrav3l3r/Oferty_PV/commit/84f9a805015d3436bb976508c85785389d871652))
- **ci:** stabilize load measurement phases ([1785a44](https://github.com/blodytrav3l3r/Oferty_PV/commit/1785a4471fc01aa99b62d3c2afc97baa57b0ff3a))
- **ci:** typuj parametry postgres format ([5ab15ac](https://github.com/blodytrav3l3r/Oferty_PV/commit/5ab15ac077d8eb94e66bcb08bac9d3c19d09f53f))
- **offers:** stabilize care range polling and tests ([40a976f](https://github.com/blodytrav3l3r/Oferty_PV/commit/40a976f61d759836a6d75c4185e2d618e600c707))
- **offers:** ustaw domyślny filtr na dziś ([a4987c3](https://github.com/blodytrav3l3r/Oferty_PV/commit/a4987c33304f3ace8f5294457bb9112513328775))
- **studnie:** nie twórz szkicu przy odczycie ([2e24998](https://github.com/blodytrav3l3r/Oferty_PV/commit/2e24998995731ba057b2026d9679618d7247f43b))
- **studnie:** ujednolić zaokrąglenie rabatu pehd ([65de7ae](https://github.com/blodytrav3l3r/Oferty_PV/commit/65de7ae8406dea4957b32e6c4e70b44d602a4dda))
- **studnie:** usuń powracający konflikt szkicu ([8267e33](https://github.com/blodytrav3l3r/Oferty_PV/commit/8267e33365adfc8300dfe096ff0960a98f958f08))
- **studnie:** utrwalaj ceny komponentów w zamówieniu ([eae0208](https://github.com/blodytrav3l3r/Oferty_PV/commit/eae0208e5e25c2e3f4c207b741f8dbb32ede70da))
- **studnie:** uzgodnić ceny eksportu i podglądu ([4040258](https://github.com/blodytrav3l3r/Oferty_PV/commit/404025849ee1008afd72e998947938d0ba4bc7f6))
- **studnie:** zgłaszaj braki metadanych ręcznie ([0c64351](https://github.com/blodytrav3l3r/Oferty_PV/commit/0c64351b6cb2817e01ad488e006668de97e3df67))
- **test:** izolować skrzynkę powiadomień e2e ([8e760f9](https://github.com/blodytrav3l3r/Oferty_PV/commit/8e760f9b0d5b07283ec009494f768af6372ff3c7))
- **test:** ustabilizuj postgresql pre-push ([2915922](https://github.com/blodytrav3l3r/Oferty_PV/commit/2915922d14eae0b7739b1017b745b00c69f68ef8))
- **ui:** ogranicz autouzupełnianie przeglądarki ([e7448be](https://github.com/blodytrav3l3r/Oferty_PV/commit/e7448be147a09877d65d2e1959be776ca3092049))
- **ui:** ogranicz podpowiedzi adresowe ([9b631eb](https://github.com/blodytrav3l3r/Oferty_PV/commit/9b631ebcb8f83083471c2c153c23190a802e1831))
- **ui:** popraw rabaty ofert i publikację cennika ([18aef45](https://github.com/blodytrav3l3r/Oferty_PV/commit/18aef4514ac3b19891b889f6b9f1c48c25c1b9c4))

### 1.56.7 (2026-11-07)

### Features

- **windows:** automatyczny start bazy testowej i wybór wolnego portu w launcherze developerskim

### 1.56.6 (2026-11-06)

### Features

- **windows:** osobne launchery instalacji, Dockera i trybów natywnych

### 1.56.5 (2026-11-05)

### Bug Fixes

- **clients:** ochrona kartoteki klientów i kontaktów przed zapisem ze starszej sesji
- **offers:** stabilna paginacja PostgreSQL i zakres dat wydruku łącznego
- **security:** uszczelnienie blokad edycji, autoryzacji dużych żądań i kontekstu Docker

### Maintenance

- **prisma:** usunięcie kolejki wyszukiwania i weryfikacja indeksów GIN PostgreSQL
- **test:** izolacja schematu PostgreSQL raz na worker Jest oraz weryfikacja dostępności zalogowanej Kartoteki

### [1.56.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.56.3...v1.56.4) (2026-11-05)

### Features

- **prisma:** migracja runtime i schematu aplikacji na PostgreSQL 18
- **deploy:** instalatory PostgreSQL dla Windows i Linux oraz uruchamianie S.O.K. przez Docker Compose
- **pricelist:** eksport i import wyłącznie aktywnych cenników podczas cutoveru

### Bug Fixes

- **security:** jednorazowy bootstrap konta administratora bez przekazywania jego sekretu do runtime aplikacji
- **docker:** generowanie minifikowanego CSS podczas budowania obrazu i uruchamianie kontenera jako użytkownik nieuprzywilejowany
- **pricelist:** stabilne porównywanie kwot PostgreSQL podczas weryfikacji importu

### [1.56.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.56.2...v1.56.3) (2026-11-04)

### Bug Fixes

- **offers:** cichy heartbeat po usunieciu dokumentu ([85d4462](https://github.com/blodytrav3l3r/Oferty_PV/commit/85d446268b09656ad8347cf686d6d62be4a2c92e))
- **offers:** usuwanie skopiowanych ofert studni ([c77b0e7](https://github.com/blodytrav3l3r/Oferty_PV/commit/c77b0e7cc49deeaeffc13c13384961a7d7b2bac3))

### [1.56.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.56.1...v1.56.2) (2026-11-03)

### Bug Fixes

- **auth:** pojedynczy request /me na dokument i guard bufora perf ([db12501](https://github.com/blodytrav3l3r/Oferty_PV/commit/db1250180c3b5512e0fb9da6fc99466fa77405bf))

### [1.56.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.56.0...v1.56.1) (2026-11-03)

## [1.56.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.21...v1.56.0) (2026-11-03)

### Features

- **ui:** osadzony pulpit z powrotem do logowania z iframe ([a10aff0](https://github.com/blodytrav3l3r/Oferty_PV/commit/a10aff0f78eb7267aece887251eaa429c6924a1d))

### Bug Fixes

- **auth:** nie loguj bledu przy kasowaniu nieistniejacej sesji ([e6a8d0e](https://github.com/blodytrav3l3r/Oferty_PV/commit/e6a8d0ecf198c93e36065ef10383052c71079224))
- **ui:** nazwa dostepna kafli nawigacji i stabilny pomiar axe ([62fa82a](https://github.com/blodytrav3l3r/Oferty_PV/commit/62fa82a451c0d221f09ed110da849509b82ce8e6))
- **ui:** scalanie query modułów spa i trasa pulpit ([7e03860](https://github.com/blodytrav3l3r/Oferty_PV/commit/7e038607704b475786f66bc726951e0c47a9aa2c))
- **ui:** stabilizacja osadzonego pulpitu i nawigacji shell ([0fe78c0](https://github.com/blodytrav3l3r/Oferty_PV/commit/0fe78c036918339a0939b38f8eafa86064a583e5))

### [1.55.21](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.20...v1.55.21) (2026-11-03)

### [1.55.20](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.19...v1.55.20) (2026-11-03)

### Bug Fixes

- **release:** postbump stageuje propagację wersji ([c7f09c8](https://github.com/blodytrav3l3r/Oferty_PV/commit/c7f09c80440704f1e45f92c61bda00a2e3a14ae3))

### [1.55.19](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.18...v1.55.19) (2026-11-02)

### [1.55.18](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.17...v1.55.18) (2026-11-02)

### Bug Fixes

- **studnie:** czerwona dopłata ujemna bez inline color ([42df552](https://github.com/blodytrav3l3r/Oferty_PV/commit/42df55211a47eb1aa70e06273acc162cbe4182c5))
- **ui:** draft nowej oferty bez serwera; opiekun po walidacji ([a432b48](https://github.com/blodytrav3l3r/Oferty_PV/commit/a432b48b8e7f270adaf080de9409ff8c1bb59837))
- **ui:** ograniczony self-heal konfliktu draftu ([3213acf](https://github.com/blodytrav3l3r/Oferty_PV/commit/3213acf0990b4548f1305790359c5409f1469af8))

## [1.55.17](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.16...v1.55.17) (2026-11-02)

### Bug Fixes

- **release:** `npm run version:patch|minor|major` sam propaguje numer do wszystkich źródeł (`?v=` w HTML, markery w README/docs, `APP_VERSION` w `.bat`, `package-lock.json`) — koniec z ręcznym uruchamianiem skryptów po bumpie; ten sam `version:propagate` działa jako hook `postbump` w `standard-version`
- **docs:** runbook `docs/DEPLOY_HTTPS_IT.md` nie zawiera już zaszytego numeru wersji — komendy używają placeholdera `vX.Y.Z`, zgodnie z resztą dokumentacji deployu
- **release:** `npm run version:check` blokuje zaszyty numer w komendach runbooków (`deploy.mjs … vX.Y.Z`, `git checkout v…`, `git tag -a v…`) — nowy wiersz raportu „Runbooki deploy (X.Y.Z)”
- **docs:** `docs/VERSIONING.md` opisuje kanoniczną ścieżkę `npm run version:*` i automatyczną propagację zamiast wyłącznie historycznego `release:*`

---

## [1.55.16](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.15...v1.55.16) (2026-11-02)

### Bug Fixes

- **ui:** animacja hover kafli nawigacji (`translateY(-2px)`) nie jest już przycinana — kontenery przewijające `.nav` i `.nav-apps` mają 4 px zapasu u góry (cofnięte marginesem), a `.header-center` nie przycina pionowo; górna krawędź przycisku zostaje w pełni widoczna

---

## [1.55.15](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.14...v1.55.15) (2026-11-02)

### Bug Fixes

- **ui:** trzy sekcje modułu (Konfiguracja, Oferta, Cennik) są wyśrodkowane w wolnym miejscu paska nagłówka zamiast dosunięte do lewej
- **ui:** kafel aplikacji „Cennik" nazywa się teraz „Menadżer cenników" (widoczna etykieta i `aria-label`)
- **ui:** progi zwijania diagnostyki dopasowane do szerszej etykiety — aktywne cenniki ≤1850 px, etykiety kafli ≤1700 px, nazwa użytkownika ≤1500 px, status AI ≤1000 px, wersja ≤1199 px, rola ≤1150 px, logo ≤600 px

---

## [1.55.14](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.13...v1.55.14) (2026-11-02)

### Bug Fixes

- **ui:** pasek nagłówka wrócił do jednego wiersza — logo, kafle aplikacji, nawigacja sekcji i diagnostyka w jednej linii; brak miejsca odbiera przewijanie nawigacji w poziomie, nie zawijanie ani nachodzenie elementów
- **ui:** wskaźnik AI pokazuje w stanie zwiniętym wartość procentową (`40%`, `100%`, `Offline`) i mieści pełne `100%`; pełny opis `AI 40% · model · data` rozwija się po najechaniu lub fokusie klawiatury
- **ui:** diagnostyka znika stopniowo — aktywne cenniki ≤1700 px, nazwa użytkownika i etykiety kafli ≤1500 px, status AI ≤1000 px, wersja ≤1199 px, rola ≤1150 px, logo ≤600 px

---

## [1.55.13](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.12...v1.55.13) (2026-11-02)

### Bug Fixes

- **ui:** badge cennika w nagłówku edytora pokazuje tylko numer wersji (`Sv6-20261031`) — bez prefiksu „Cennik:", bez „(aktywny)" i bez nazwy modułu; kontekst przeniesiony do atrybutu `title`

---

## [1.55.12](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.11...v1.55.12) (2026-11-02)

### Bug Fixes

- **ui:** wskaźnik AI w nagłówku to teraz mała kwadratowa ikona (kropka statusu) — pełny opis `AI 40% · model · data` rozwija się po najechaniu lub fokusie klawiatury (`:hover`/`:focus-within`), bez zajmowania miejsca w pasku na stałe

---

## [1.55.11](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.10...v1.55.11) (2026-11-02)

### Bug Fixes

- **ui:** pasek nawigacji nie nachodzi już na siebie i nie zawija etykiet — kafle aplikacji i diagnostyka zajmują pierwszy wiersz, nawigacja sekcji zawsze drugi (pełna szerokość, przewijana w poziomie bez widocznego scrollbara)
- **ui:** etykiety kafli mają `white-space: nowrap` + `text-overflow: ellipsis` (skracanie zamiast zawijania), a brakujące miejsce odbiera przewijanie kontenera, nie sąsiednie elementy
- **ui:** diagnostyka w nagłówku znika stopniowo zanim zabraknie miejsca — status AI ≤1700 px, aktywne cenniki ≤1400 px, nazwa użytkownika ≤1300 px, wersja ≤1199 px, rola ≤1150 px, etykiety kafli ≤1000 px, logo ≤600 px

---

## [1.55.10](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.9...v1.55.10) (2026-11-02)

### Features

- **config:** flaga `HTTPS_ENABLED` z jawnym trybem awaryjnym HTTP dla LAN/VPN (ADR-017) — przy `false` brak przekierowania 302 na HTTPS, brak HSTS, CSP bez `upgrade-insecure-requests` i cookie sesji bez flagi `Secure`; pozostałe zabezpieczenia Helmeta (CSP, nosniff, Referrer-Policy, Permissions-Policy) zostają aktywne
- **config:** konfiguracja Helmeta przeniesiona do `buildHelmetOptions()` w `src/middleware/security.ts` — tryb transportu testowalny bez bootowania aplikacji

### Bug Fixes

- **security:** `upgrade-insecure-requests` z domyślnej polityki Helmeta przepisywał `fetch('/api/...')` na HTTPS po HTTP i blokował zapis ofert (`ERR_SSL_PROTOCOL_ERROR`)

---

## [1.55.9](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.8...v1.55.9) (2026-11-02)

### Bug Fixes

- **release:** domknięcie linii 1.55.x — tagi `v1.55.7` i `v1.55.8` nadrobione, numeracja `VERSION`/`package.json`/docs zgodna; brak zmian funkcjonalnych

---

## [1.55.8](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.7...v1.55.8) (2026-11-02)

### Bug Fixes

- **preco:** błędne wartości cennika PRECO są kolorowane od razu przy edycji — puste/ujemne pole, zakres `max <= 0`, `max < min` oraz nachodzenie kolejnych wierszy `uniesienie`/`redukcja` (oba końce kolizji); zapis blokowany z opisem wiersza, bez czekania na 422 z backendu
- **preco:** `collectPrecoFromUI` wyeksponowane na `window` — sprawdzenie w `pricelistVersions.js` wreszcie trafia w funkcję

---

## [1.55.7](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.6...v1.55.7) (2026-11-02)

### Bug Fixes

- **preco:** DN1200 → uniesienie wiersz 36 ma zakres 301–400 zamiast 301–600 (nachodził na 401–500 i liczył złą cenę); żywy cennik Pv2-20261027 poprawiony w miejscu przez `replaceVersionRows` (audyt `EDIT_APPROVED`, nowy SHA)
- **preco:** seed fabryczny zsynchronizowany z aktywnym cennikiem — naprawione zakresy DN1200 (401–500, 501–600, 601–700, 701–800), DN2000 redukcja 901–1000, DN2500 uniesienie 401–500, DN2500 redukcja 50–100; test `pricelistSeedData` pilnuje `max > 0`, `max >= min` i braku nakładania

---

## [1.55.6](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.5...v1.55.6) (2026-11-01)

### Bug Fixes

- **offers:** opieka startuje z poprawnymi progami SLA — wiersz `care_sla_config.global` tworzony przy starcie, a nieczytelne wartości (globalne i per zespół/user) resetowane pole po polu do 24/7/72, więc `INVALID_SLA_CONFIG` nie utrzymuje się po restarcie; brak wiersza logowany jako DEBUG zamiast WARN

---

## [1.55.5](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.4...v1.55.5) (2026-11-01)

### Bug Fixes

- **studnie:** wydruk z edytora wstrzymany, gdy auto-zapis zlecenia się nie powiedzie — brak rozjazdu między papierem a licznikiem
- **ui:** konflikt wersji (409) przy liczniku wydruków pokazuje toast zamiast cichego rollbacku (edycja i lista zleceń)

---

## [1.55.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.3...v1.55.4) (2026-11-01)

### Bug Fixes

- **studnie:** wydruki zlecenia i etykiety wykonane z edytora doliczają się do liczników „Wydruki” w kartotece zleceń (ten sam endpoint co wydruki z listy, po potwierdzeniu [Drukuj])
- **studnie:** numer studni klienta i numer zlecenia producenta na etykiecie opraw są widoczne — dopasowanie fontu do komórki przeniesione do `silentPrint` (inline skrypt szablonu blokował CSP w iframe wydruku)

---

## [1.55.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.2...v1.55.3) (2026-11-01)

### Bug Fixes

- **a11y:** usunięty `aria-expanded` z pól daty kalendarza S.O.K. — axe `aria-allowed-attr` blokował CI dla studnie/rury

---

## [1.55.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.1...v1.55.2) (2026-11-01)

### Bug Fixes

- **ui:** podświetlanie aktywnych filtrów w kartotece (LOS, „Bez wstrzymanych”) i zleceniach (presety dat, hover statusów) oraz kafelki podsumowania przeniesione obok przycisków statusu
- **kartoteka:** preset „30 dni” w pasku filtrów

---

## [1.55.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.55.0...v1.55.1) (2026-11-01)

### Features

- **ui:** pasek filtrów w kartotece i zleceniach wedle jednolitego układu S.O.K., współdzielony kalendarz dla pól daty oraz automatyczne wygaszanie sesji po bezczynności

---

## [1.55.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.54.0...v1.55.0) (2026-10-31)

### Features

- **api:** cennik tylko z wersji i seeda — usunięcie tabel LIVE, `*_Default` i snapshotu JSON ([544c58b](https://github.com/blodytrav3l3r/Oferty_PV/commit/544c58b))

### Documentation

- **docs:** etap 2 — cennik wyłącznie z wersji i seeda ([fe7e054](https://github.com/blodytrav3l3r/Oferty_PV/commit/fe7e054))

---

## [1.54.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.53.0...v1.54.0) (2026-10-29)

### Features

- **ui:** wskaźnik trybu wirtualizacji excel w toolbarze tabeli ([e604d19](https://github.com/blodytrav3l3r/Oferty_PV/commit/e604d19))

### Bug Fixes

- **preco:** panel wersji otwiera się przy zimnym starcie (deep-link) ([99b5c06](https://github.com/blodytrav3l3r/Oferty_PV/commit/99b5c06))

### Tests

- **ci:** harnessy Playwright bez zaszytych ścieżek przeglądarki + guard w CI i nightly ([99b5c06](https://github.com/blodytrav3l3r/Oferty_PV/commit/99b5c06))

---

## [1.53.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.52.0...v1.53.0) (2026-10-27)

### Features

- **preco:** osobny import i eksport excela dla studni i preco ([01cf9a5](https://github.com/blodytrav3l3r/Oferty_PV/commit/01cf9a5b16e908113baeaa7cdd4eb1fb2a4b2676))
- **ui:** edycja opublikowanej wersji cennika w miejscu z ostrzezeniem ([195cb50](https://github.com/blodytrav3l3r/Oferty_PV/commit/195cb50a76a7e252c143ee3f7840044d0619d335))
- **ui:** jeden panel cenników i responsywne tabele ([01fbc7e](https://github.com/blodytrav3l3r/Oferty_PV/commit/01fbc7e12215854ce4accf289e1e2b8370eca8af))
- **ui:** kafelki wersji po roku i jeden pasek akcji ([b7ba262](https://github.com/blodytrav3l3r/Oferty_PV/commit/b7ba2629c231370efa119f87880b846c772907b6))
- **ui:** popup publikacji nowej wersji cennika i czytelne zapisy ([ee88e52](https://github.com/blodytrav3l3r/Oferty_PV/commit/ee88e52469181ee640f260854ee3158788bd8eb1))
- **ui:** reczny wybor obowiazujacego cennika i usuwanie bez ofert ([28ac75b](https://github.com/blodytrav3l3r/Oferty_PV/commit/28ac75b9ae9a1c31210121c99038b446d377e00a))
- **ui:** uporzadkowanie panelu wersji, transferu i resetow cennika ([3493429](https://github.com/blodytrav3l3r/Oferty_PV/commit/34934295b9032c069284693592c1d493809252cc))
- **ui:** wersja cennika w siatce edytora zamiast osobnego podgladu ([59a4065](https://github.com/blodytrav3l3r/Oferty_PV/commit/59a40655915e44e9c2e950cb8b0273bd396cc210))
- **ui:** zaznaczenie kafelka laduje podglad wersji w prawej kolumnie ([a680af8](https://github.com/blodytrav3l3r/Oferty_PV/commit/a680af85578b7f3e38c59b65990449f9b33e9d32))

### Bug Fixes

- **studnie:** zmiana zakladki dn zostaje w trybie wersji cennika ([ee692e3](https://github.com/blodytrav3l3r/Oferty_PV/commit/ee692e3d72f243a36b6f18730147c86220e7c01a))
- **test:** separator path w harnessie qe dla linux ([84688be](https://github.com/blodytrav3l3r/Oferty_PV/commit/84688beb6ca6a4443475c9e54e4ab9e4f0bba92b))
- **ui:** etykieta zapisu preco w railu jak w innych osiach ([cc90acb](https://github.com/blodytrav3l3r/Oferty_PV/commit/cc90acb925858476c46cde77ca596792470f045c))
- **ui:** modale sesji i wersji oraz akcje panelu cennika ([53f6361](https://github.com/blodytrav3l3r/Oferty_PV/commit/53f63615ac3c88c0368e487e39a85baa9c2a0bef))
- **ui:** publikacja roboczej przez popup z data i godzina ([a88088a](https://github.com/blodytrav3l3r/Oferty_PV/commit/a88088ad0d7a10b6874bd890fb0c03ef98448669))
- **ui:** spojny uklad cennikow, odstepy od raila i etykieta zapisu ([1326e5a](https://github.com/blodytrav3l3r/Oferty_PV/commit/1326e5a59925f35e74379599f019de7136001124))

## [1.52.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.51.0...v1.52.0) (2026-10-26)

### Features

- **api:** reczna korekta etykiety wersji cennika ([22be124](https://github.com/blodytrav3l3r/Oferty_PV/commit/22be124f8c8c871a711568dae634b05975096ebf))
- **ui:** firma obiekt i przyczyna przerwania w popupie wznow prace ([c1097e4](https://github.com/blodytrav3l3r/Oferty_PV/commit/c1097e416cb333fe8cd9e88a433e9ebda4b34799))
- **ui:** kafelek i popup wznow pracy z usuwaniem szkicow ([1116d05](https://github.com/blodytrav3l3r/Oferty_PV/commit/1116d050e9bfaf3ad69332debadd188ceb913752))
- **ui:** kafelek wznow pracy obok kartoteki zlecen ([9c3f6fe](https://github.com/blodytrav3l3r/Oferty_PV/commit/9c3f6fe7833910e4a24cda82e9042700bb5d0253))

### Bug Fixes

- **ci:** deploy tylko przy jawnej zmiennej ([b95f19f](https://github.com/blodytrav3l3r/Oferty_PV/commit/b95f19f1c776dfe1ffd1a0d7e4412b640ac32094))
- **ui:** szerszy modal wznowienia pracy ([0fdb0bd](https://github.com/blodytrav3l3r/Oferty_PV/commit/0fdb0bde4ecb7632bf12710e330786b354b4d7cb))

## [1.51.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.50.0...v1.51.0) (2026-10-25)

### Features

- **api:** serwerowy draft l2 z cas i ttl ([e3e516b](https://github.com/blodytrav3l3r/Oferty_PV/commit/e3e516b402ee9934e06f9e5432d309fa9ae43c92))
- **ui:** klient l2 synchronizacji draftu z serwerem ([ba22944](https://github.com/blodytrav3l3r/Oferty_PV/commit/ba22944110b576609240ba0ac245841605611387))
- **ui:** powrot do ostatniej trasy z pulpitu ([edc44a1](https://github.com/blodytrav3l3r/Oferty_PV/commit/edc44a1f7812e59b256718e79260825b22c76af7))

### Bug Fixes

- **api:** naprawa komentarza w loggerze żądań ([d087c0b](https://github.com/blodytrav3l3r/Oferty_PV/commit/d087c0b4951b43fc978bd13916f7b63c139f06ba))
- **auth:** relogin zastępuje sesję z tego samego cookie ([c907357](https://github.com/blodytrav3l3r/Oferty_PV/commit/c907357eca77257c95a90dc23c295baf56e1e7ae))
- **ui:** draft nie ginie przy braku miejsca i widoczny stan zapisu ([73eef61](https://github.com/blodytrav3l3r/Oferty_PV/commit/73eef6173ea6481db2a264e5bea607b3c7d88db0))
- **ui:** kafle użytkowników w jednej kolumnie akcji ([72507de](https://github.com/blodytrav3l3r/Oferty_PV/commit/72507de2c161ddede1f5b244739562a40c89a8a2))
- **ui:** modal bez id zamyka tylko wierzchni widoczny overlay ([88ce6b5](https://github.com/blodytrav3l3r/Oferty_PV/commit/88ce6b5b0606f34fdf150ec89fd92313da3d9f3c))

## [1.50.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.49.2...v1.50.0) (2026-10-24)

### Features

- **audit:** archiwizacja duzych wpisow audit_logs ([e7e179a](https://github.com/blodytrav3l3r/Oferty_PV/commit/e7e179a475ad3004f315877c90a7998c8f85aa1c))
- **audit:** limit 64 kb na payload wpisu audytu ([98e7b31](https://github.com/blodytrav3l3r/Oferty_PV/commit/98e7b31893547553bf582224f32fe28074417dc1))
- **config:** automatyzacja backupu i monitoring swiezosci ([ce57851](https://github.com/blodytrav3l3r/Oferty_PV/commit/ce578519083549c960739b0824c570cbc8a0b4e7))

### Bug Fixes

- **ci:** normalizacja separatorow w basename + smoke pdf ([aa4714f](https://github.com/blodytrav3l3r/Oferty_PV/commit/aa4714f200c33317cfc7b2a768aaa1d289fd7c0c))
- **telemetry:** usuniecie sondy batch (400 w konsoli) ([b1c1802](https://github.com/blodytrav3l3r/Oferty_PV/commit/b1c18024ec70a8a79daa4edc93b93ea765af99b1))

### [1.49.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.49.1...v1.49.2) (2026-10-24)

### Bug Fixes

- **studnie:** podglad cennika preco rozwijal accordiony ([6e11da8](https://github.com/blodytrav3l3r/Oferty_PV/commit/6e11da88cf7e66ba3c2b6302c7b62bb5157ca3b8))

### [1.49.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.49.0...v1.49.1) (2026-10-24)

### Bug Fixes

- **ui:** wyrazny kafel nowego uzytkownika i stale kolumny ([c3b2202](https://github.com/blodytrav3l3r/Oferty_PV/commit/c3b22023d65aaea2a247bde2206fa2eef6aad7bc))

## [1.49.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.48.1...v1.49.0) (2026-10-24)

### Features

- **auth:** podglad i wymuszone wylogowanie sesji ([f6b648a](https://github.com/blodytrav3l3r/Oferty_PV/commit/f6b648af38623808717923be7fba87e97a80044d))
- **ui:** akcje kafla w kolejnosci edytuj-usun-status-wyloguj ([294d0be](https://github.com/blodytrav3l3r/Oferty_PV/commit/294d0be60883cc0d238d7d5d0ce8c6a52077abb7))
- **ui:** kafel nowy uzytkownik i modal dodawania konta ([9fb232d](https://github.com/blodytrav3l3r/Oferty_PV/commit/9fb232d3548c841631c33958bb91dea10d04b737))
- **ui:** kafle uzytkownikow i grupowanie powiadomien ([f008388](https://github.com/blodytrav3l3r/Oferty_PV/commit/f00838829fc55a8c3e9dd94eb8a2c29d1b70545e))

### Bug Fixes

- **ui:** kafle uzytkownikow jako poziome wiersze ([382797c](https://github.com/blodytrav3l3r/Oferty_PV/commit/382797c150efbb9898ed7e7922b7df3276c33842))
- **ui:** port status-bar do pluginów opencode 2 ([f83005b](https://github.com/blodytrav3l3r/Oferty_PV/commit/f83005b5335faa49a11b44d1506346b51e03d187))
- **ui:** powiazani handlowcy w osobnej linii kafelka ([cdbab5d](https://github.com/blodytrav3l3r/Oferty_PV/commit/cdbab5daf973f5a23825197cdabd98494089bbf0))

### [1.48.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.48.0...v1.48.1) (2026-10-23)

### Features

- **offers:** prefiks osi w etykietach wersji cennika ([7292829](https://github.com/blodytrav3l3r/Oferty_PV/commit/72928292d816f00743e05687417b86779683b146))
- **offers:** przycisk edycji szkicu w panelu wersji cennika ([0997c08](https://github.com/blodytrav3l3r/Oferty_PV/commit/0997c081b0b149c6fe47cdb6b68ff7e3c23aa16f))
- **ui:** cennik — kopia jako szkic, edycja i publikacja z datą ([17ecf4e](https://github.com/blodytrav3l3r/Oferty_PV/commit/17ecf4e0af468cd0e49852121ba4bdcfa75c60f6))
- **ui:** historia cennikow jako kafelki wersji ([754f5a8](https://github.com/blodytrav3l3r/Oferty_PV/commit/754f5a82e224e75fde8643cb0681a1ef476b2261))
- **ui:** panel cennikow admin-only z kafelkami osi ([f14e706](https://github.com/blodytrav3l3r/Oferty_PV/commit/f14e706b74a030dd670a08b6bcaa382d6e0562c3))
- **ui:** pasek stanu cennika w edytorach ([144311a](https://github.com/blodytrav3l3r/Oferty_PV/commit/144311ab52862343f78bf2b243702f387825d460))
- **ui:** warstwa 2 panelu cennikow z kafelkami sekcji ([bdcd16e](https://github.com/blodytrav3l3r/Oferty_PV/commit/bdcd16e2da00c8f43a9baed36ca44619e9509d6f))

### Bug Fixes

- **api:** liczba wersji archiwalnych zgodna ze stanem ([c01a13f](https://github.com/blodytrav3l3r/Oferty_PV/commit/c01a13f52cb91fd9fa1923cc0233384ed60ed2c9))
- **auth:** 200 zamiast 304 na /me i brak cache'owania bledow ([e7fedb7](https://github.com/blodytrav3l3r/Oferty_PV/commit/e7fedb75c54716aa63c88919f245ce6291d753d7))
- **auth:** no-store na /me i bramka sesji przed requestami ([f45dc46](https://github.com/blodytrav3l3r/Oferty_PV/commit/f45dc46cc46ed3bb09c89e03f91ca1302050d4ba))
- **offers:** blad api w opiece widoczny, nie pusty panel ([f899303](https://github.com/blodytrav3l3r/Oferty_PV/commit/f899303ce78ebdca1aa6b02aad5ede4c5299e01f))
- **offers:** log i cooldown panelu opieki przy 5xx ([3eaeb44](https://github.com/blodytrav3l3r/Oferty_PV/commit/3eaeb44e9054b99b7d0f1f1ddd566d89c612616d))
- **preco:** jeden szkic na typ, if-match i widocznosc trybu zapisu ([e67b101](https://github.com/blodytrav3l3r/Oferty_PV/commit/e67b1011e140f183b2f90ee3bfece1f1949e59e4))
- **ui:** podgląd wersji cennika — profesjonalny układ ([585c9e8](https://github.com/blodytrav3l3r/Oferty_PV/commit/585c9e8a4838d968b3e44b1c5a73e4c9d584441f))
- **ui:** publikacja cennika przez approve z kontrola ([c7d94a5](https://github.com/blodytrav3l3r/Oferty_PV/commit/c7d94a53fc740383a5dc25a2cd11075325aeb5b5))

## [1.48.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.47.0...v1.48.0) (2026-10-21)

### Features

- **api:** cenniki s4 shadow sum, indeksy i budzety ([9640a3c](https://github.com/blodytrav3l3r/Oferty_PV/commit/9640a3cbe72e071cae0705eaa3168ddba720525e))
- **api:** cenniki s5 close health check i sygnal szkicu ([2000f0a](https://github.com/blodytrav3l3r/Oferty_PV/commit/2000f0a83ebf8955e3ce97a26bcb1bae5898af5b))
- **api:** cenniki s5 draft default i live read-only ([fe1fb66](https://github.com/blodytrav3l3r/Oferty_PV/commit/fe1fb66cb02cb3b29379031ddce1cf2c7747b27b))
- **api:** centrum cennikow s0-s3 ([e510611](https://github.com/blodytrav3l3r/Oferty_PV/commit/e510611c04f763f843dffcf31f72e4183c02e3e4))

### Bug Fixes

- **config:** cache bust dla wszystkich plikow public html ([5031db4](https://github.com/blodytrav3l3r/Oferty_PV/commit/5031db4de822513ea754faae14eb0a11e17c48b7))

## [1.47.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.46.5...v1.47.0) (2026-10-20)

### Features

- **api:** podgląd wersji cennika ([82aa0a4](https://github.com/blodytrav3l3r/Oferty_PV/commit/82aa0a461a2e2cee930816b318a590bb59d5f184))
- **api:** podsumowanie wersji cennikow ([111c596](https://github.com/blodytrav3l3r/Oferty_PV/commit/111c596fbd1892f7348097133db6a8a8d4f84afe))
- **api:** porownanie dowolnych wersji ([5cfa477](https://github.com/blodytrav3l3r/Oferty_PV/commit/5cfa477adb93b1826a910988bd68e6f9c68c3d2e))
- **preco:** pelny parytet wersji w panelu cennika ([3b8f96f](https://github.com/blodytrav3l3r/Oferty_PV/commit/3b8f96f417793c78714ba45f267ba73d5f7a7ebc))
- **ui:** kafelki cennikow na pulpicie admina ([f72d4c1](https://github.com/blodytrav3l3r/Oferty_PV/commit/f72d4c1d6e959be745b81426a7602c6eb217bbc5))
- **ui:** podglad i porownanie wersji cennika ([4adbf91](https://github.com/blodytrav3l3r/Oferty_PV/commit/4adbf91d822811103f41329d046606be69d2a7d0))

### Bug Fixes

- **preco:** guard usuwania wersji ([1a4b562](https://github.com/blodytrav3l3r/Oferty_PV/commit/1a4b5622d512921ef61a190ad7d56c7e94756579))
- **preco:** resolver statusow eksportu studni ([be727c1](https://github.com/blodytrav3l3r/Oferty_PV/commit/be727c19e474d318240f5bfbe6b19acf6504b73e))
- **rury:** poprawny thead tabeli oferty i wysrodkowane kolumny ([9528812](https://github.com/blodytrav3l3r/Oferty_PV/commit/9528812a2665084d97acb42804020ca81099789f))
- **security:** redirect z public base url i sanityzacja logow ([76d53f3](https://github.com/blodytrav3l3r/Oferty_PV/commit/76d53f328f7cdced4b060d2bccc9389cf955e30d))
- **ui:** a11y p3 - aria-pressed, etykiety pol i nazwa logo ([0cc0983](https://github.com/blodytrav3l3r/Oferty_PV/commit/0cc0983da078166d8146050b89406b21b6dc29d1))
- **ui:** dedup preco i odporny deep-link panelu ([969c0fc](https://github.com/blodytrav3l3r/Oferty_PV/commit/969c0fc75d5cd5ae4102ec76cbd1ddb22a084c72))
- **ui:** deep-link czeka na load iframe ([58393c6](https://github.com/blodytrav3l3r/Oferty_PV/commit/58393c64ebf3f41eb4744ecc6191243873e99b02))
- **ui:** przyciski krokowe modalu rury 48px z ikona 22px ([1bf42cd](https://github.com/blodytrav3l3r/Oferty_PV/commit/1bf42cd40e2cb0eafafe5dcdeb1fadfb1b69427e))
- **ui:** szerszy modal dlugosci i koniec banera nowej oferty ([c057ef9](https://github.com/blodytrav3l3r/Oferty_PV/commit/c057ef9b729f3eae07ff61820b8e4b4b3a11f16b))

### [1.46.5](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.46.4...v1.46.5) (2026-10-19)

### Bug Fixes

- **ci:** odblokowanie bram test:quick i test:e2e ([0628325](https://github.com/blodytrav3l3r/Oferty_PV/commit/06283258d842aaf12f2d1c2bd6df3383e45dbe02))
- **offers:** audit w tx i brama spa-guard ([b65d338](https://github.com/blodytrav3l3r/Oferty_PV/commit/b65d33810cbbfa56b118f17f476e3a07fee272ad))
- **prisma:** unikalny numer oferty i historia zapisu ([7a35ca7](https://github.com/blodytrav3l3r/Oferty_PV/commit/7a35ca79c8baa35acb793912bdbd65891bb60dec))
- **ui:** escape pdf, thead, mobile nav i zaznaczanie excel ([44578d4](https://github.com/blodytrav3l3r/Oferty_PV/commit/44578d4aa221bb46cab23df39c343c137d2bd5cf))

### [1.46.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.46.3...v1.46.4) (2026-10-18)

### Bug Fixes

- **studnie:** tint duplikatu nie ginie po dodaniu studni ([37d0fb2](https://github.com/blodytrav3l3r/Oferty_PV/commit/37d0fb205bf438ec6b6c7071e43be0ee26784cac))

### [1.46.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.46.2...v1.46.3) (2026-10-18)

### Bug Fixes

- **studnie:** czytelne oznaczenie aktywnej zakladki dn w excelu ([2d26ac1](https://github.com/blodytrav3l3r/Oferty_PV/commit/2d26ac1afe9507ee675e2ef7a4addedfee1161be))

### [1.46.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.46.1...v1.46.2) (2026-10-18)

### Bug Fixes

- **ui:** pasek cenników nie wypycha iframe poza viewport ([4ddb22f](https://github.com/blodytrav3l3r/Oferty_PV/commit/4ddb22fbdf3fc9f1eb0dea78a42a174e6915a49c))

### [1.46.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.46.0...v1.46.1) (2026-10-18)

### Features

- **api:** publikacja roboczej wersji cennika i diff cen ([c687f2e](https://github.com/blodytrav3l3r/Oferty_PV/commit/c687f2e8ef6fd203122a7ded38ea1c260961dce6))
- **studnie:** wskaznik ladowania wiersza excel ([bc965c0](https://github.com/blodytrav3l3r/Oferty_PV/commit/bc965c04a9262dee29f0aa873360106373a6c87f))
- **telemetry:** batch acceptance 1 post zamiast 50 ([4c7b371](https://github.com/blodytrav3l3r/Oferty_PV/commit/4c7b3716bab7d6cd7ab4d66f92ed82a5f47d4579))
- **telemetry:** batch config 1 post zamiast 50 ([6b3a762](https://github.com/blodytrav3l3r/Oferty_PV/commit/6b3a762a30999e6a1003175e38b8f24e8b09f29e))
- **ui:** archiwalna badge jako kafelek z ramka ([71b8daf](https://github.com/blodytrav3l3r/Oferty_PV/commit/71b8daf17e02fb402ade9f04f0552cb206ec83a6))
- **ui:** czytelniejszy panel wersji cennikow ([d49377c](https://github.com/blodytrav3l3r/Oferty_PV/commit/d49377c5c69f43fc5af1409109dc71d9068a0fdc))
- **ui:** ikony i kolory badge statusow w palecie sok ([7d9e1cf](https://github.com/blodytrav3l3r/Oferty_PV/commit/7d9e1cff03a8b474e8ced44885555430ede1abb2))

### Bug Fixes

- **ci:** guard chrome path i excel-gates w deploy needs ([a929531](https://github.com/blodytrav3l3r/Oferty_PV/commit/a929531d4cdf1a0560831e47a70b802ec10ced1e))
- **ci:** haslo testowe w jobie e2e-appname ([3826ed0](https://github.com/blodytrav3l3r/Oferty_PV/commit/3826ed09ea36d482dc9f40fe2cb03cfef4d5d203))
- **security:** limity tablic ofert przeciw naduzyciom ([88c9462](https://github.com/blodytrav3l3r/Oferty_PV/commit/88c9462c3e04b24906faee33a2396ea55b25ed11))
- **security:** wykluczenie pol osobowych z zapisu draftu ([4e29f07](https://github.com/blodytrav3l3r/Oferty_PV/commit/4e29f07fda8aa184e29cf9d5296a914e67b5c7b8))
- **studnie:** debounce preview i solvera w excel ([e66f7af](https://github.com/blodytrav3l3r/Oferty_PV/commit/e66f7afc3fead055c7f29111a864800bce1b5047))
- **studnie:** escapehtmlattr w tytule bledu excel ([c49c6fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/c49c6fa20c8305570c79c536069d502800d47b82))
- **studnie:** gate klona otwarcia excel do 100 studni ([5a330df](https://github.com/blodytrav3l3r/Oferty_PV/commit/5a330dfacdacf9f76774c4db44922475171af6c5))
- **studnie:** guardy snapshot undo w trakcie paste ([975e36e](https://github.com/blodytrav3l3r/Oferty_PV/commit/975e36ecd5ebcaa486b97f90abbb24646c04b7f6))
- **studnie:** lokalny escaper atrybutu w tytule bledu ([854dc3e](https://github.com/blodytrav3l3r/Oferty_PV/commit/854dc3e852a64dc4afdc6a137b3eed76eaba3fc6))
- **studnie:** mikro-opt switch-select-autofit ([1d1dc3e](https://github.com/blodytrav3l3r/Oferty_PV/commit/1d1dc3e01a90057446aa7d65dec1810858460590))
- **studnie:** naprawa podswietlania poprzednich wierszy w excelu ([86198fb](https://github.com/blodytrav3l3r/Oferty_PV/commit/86198fb4f57bc6dbdc62e9a2afb469172d127be2))
- **studnie:** nie gub niezapisanych zmian przy 409 bez draftu ([c7da92e](https://github.com/blodytrav3l3r/Oferty_PV/commit/c7da92ef14d0ce0c53a9396abb2b5782acf03816))
- **studnie:** paste jeden tick i cache podsumowania ([20bfc26](https://github.com/blodytrav3l3r/Oferty_PV/commit/20bfc26591d4270767d246574b8a907b41292690))
- **studnie:** raportuj pominięte wiersze bez nazwy ([ad979e0](https://github.com/blodytrav3l3r/Oferty_PV/commit/ad979e00516597b8211f5d4fc41ad631b682acfb))
- **studnie:** usuniecie martwego fast-path duplikatow ([aced0a0](https://github.com/blodytrav3l3r/Oferty_PV/commit/aced0a00f174f9ffb52d1e92ccbd7f4f77862121))
- **test:** golden dom po synchronizacji seed ([89a2c2b](https://github.com/blodytrav3l3r/Oferty_PV/commit/89a2c2b1dcf7ee02affc97fdba9bcb53e21edd44))
- **test:** golden excel bez szerokosci z pomiaru ([4e14ec8](https://github.com/blodytrav3l3r/Oferty_PV/commit/4e14ec8d75a4952ef4416430badec760ad033cbe))
- **test:** golden excel niezależny od danych ([1a5cd3b](https://github.com/blodytrav3l3r/Oferty_PV/commit/1a5cd3b9520dad3eaa7464b27b5c709d5ab13e4f))

## [1.46.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.45.0...v1.46.0) (2026-10-15)

### Features

- **offers:** cli import ofert xlsx/csv dla duzych plikow ([f159fe5](https://github.com/blodytrav3l3r/Oferty_PV/commit/f159fe5769225fcc5f6abbeb185b231b49321204))
- **offers:** guard limitow xlsx w ui importu ([ac23b52](https://github.com/blodytrav3l3r/Oferty_PV/commit/ac23b52ab57e23d3fc23ce6d8c9449918122cd71))
- **offers:** scisle liczby importu xlsx bez cichego 0 ([5ed206c](https://github.com/blodytrav3l3r/Oferty_PV/commit/5ed206c5bc53566343e34b1e34e59a20092ede6b))
- **offers:** wyszukiwanie w kolejce opieki i znajdz w kolejce z centrum ([ceb0601](https://github.com/blodytrav3l3r/Oferty_PV/commit/ceb0601a7f294adafff3d00528a22b89e7c49891))

### Bug Fixes

- **studnie:** backfill pieczatki solvera dla starych ofert ([385c4f7](https://github.com/blodytrav3l3r/Oferty_PV/commit/385c4f712e1c9837638b913682620b58d67ecec8))
- **studnie:** stale notki tolerancji solvera po recznej edycji ([b083626](https://github.com/blodytrav3l3r/Oferty_PV/commit/b0836266d3edae7f8e0b51bc1405a787267aee3c))
- **studnie:** zwijanie highlightu komorek przy strzalkach ([f962772](https://github.com/blodytrav3l3r/Oferty_PV/commit/f96277292128a9b362b891c8ff615275600403f1))
- **telemetry:** pre-check dedup reward przed transakcja ([5fa63e0](https://github.com/blodytrav3l3r/Oferty_PV/commit/5fa63e0c32edcca6b94248bcb59cae6507cd9dce))
- **ui:** szukaj obok wszystkie i zwarty odstep w centrum ([b13511c](https://github.com/blodytrav3l3r/Oferty_PV/commit/b13511c3381d47d2daf8725c89229b38d3aab7a1))
- **ui:** szukaj w linii z 7d 30d 90d wszystko ([c966bfd](https://github.com/blodytrav3l3r/Oferty_PV/commit/c966bfdcdfbce7ce3cc84cae1d1c375242c0b72b))

## [1.45.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.44.1...v1.45.0) (2026-10-14)

### Features

- **security:** ostrzezenie o publicznym bindzie ([300e180](https://github.com/blodytrav3l3r/Oferty_PV/commit/300e18044f82a93e9fe00a53c1501266f1e73fea))

### Bug Fixes

- **auth:** odrzucenie fallbacku w kazdym srodowisku ([7d3ba59](https://github.com/blodytrav3l3r/Oferty_PV/commit/7d3ba592521e895b50d63b75bb7fce3342e9aeb5))

### [1.44.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.44.0...v1.44.1) (2026-10-14)

### Bug Fixes

- **deploy:** parzystosc prod i readiness w ci ([0789139](https://github.com/blodytrav3l3r/Oferty_PV/commit/078913903821d36308e3135a36cd3b58525189b8))
- **deploy:** pre-flight martwych serwerow w ensure-db ([5ef090c](https://github.com/blodytrav3l3r/Oferty_PV/commit/5ef090c279b4605050b0c20b4e81e34ac06eec51))
- **deploy:** pre-flight zombie plus retry i wal ([fd4c1b6](https://github.com/blodytrav3l3r/Oferty_PV/commit/fd4c1b6a6fa6ab1a6582b57c83d069b5c130d132))
- **security:** sekrety ze skryptow plus straznik ([ebbf440](https://github.com/blodytrav3l3r/Oferty_PV/commit/ebbf440327f4b826e8d161628d94da62d2205df3))
- **studnie:** parity excel manual paste ceny naglowki xss ([6fdb3a0](https://github.com/blodytrav3l3r/Oferty_PV/commit/6fdb3a0209dafa8c700ebd0bb6ef9277221d4778))

## [1.44.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.43.0...v1.44.0) (2026-10-14)

> Aktualizacja wymaga migracji schematu: `npm run backup`, `git pull`,
> `npx prisma migrate deploy` (migracja `20261014000000_care_latest_followup`:
> tabela + triggery + backfill; bazy legacy `db push` healuje start serwera).

### Features

- **offers:** count kolejki bez cte latest p0.4 ([4c3d600](https://github.com/blodytrav3l3r/Oferty_PV/commit/4c3d600176c710e7fd685bd30026cc46a5a31ae8))
- **offers:** materializacja latest follow-up p1 ([ac09a47](https://github.com/blodytrav3l3r/Oferty_PV/commit/ac09a474e95f91079997957c3edc901e34352361))
- **offers:** throttle syncu opieki p0.3 ([e9c3f7c](https://github.com/blodytrav3l3r/Oferty_PV/commit/e9c3f7ceb171108d3e3b938e75ada6bc245ef8da))

## [1.43.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.42.1...v1.43.0) (2026-10-13)

### Features

- **offers:** modal opieki z kafelka kolejki w miejscu ([45e7a9d](https://github.com/blodytrav3l3r/Oferty_PV/commit/45e7a9d2bcee6daef1d055a49e99f5dc2a1f82f8))
- **offers:** obiekt-adres-kontakt w kolejce i powiadomienia ([c88b94a](https://github.com/blodytrav3l3r/Oferty_PV/commit/c88b94af3120738682ee4e34fe85dfac76b57c52))
- **offers:** presety snooze +3/+6/+9d, custom 1-28d ([5cf788b](https://github.com/blodytrav3l3r/Oferty_PV/commit/5cf788ba8cb4d5d48e4662b879c1caac853e3e78))
- **ui:** kafelek wyczysc wszystko w centrum powiadomien ([c85fbf6](https://github.com/blodytrav3l3r/Oferty_PV/commit/c85fbf6ede4ccb683434c4fd27678cc80c08ba8f))
- **ui:** karty opieki z obiektem i klikalnym kontaktem ([2816b8f](https://github.com/blodytrav3l3r/Oferty_PV/commit/2816b8f77744cfb4da7d5828d3b3a05c101d7509))

### Bug Fixes

- **clients:** doklejanie oferty do katalogu zamiast replace ([b07a352](https://github.com/blodytrav3l3r/Oferty_PV/commit/b07a352523dbe648c2a0a247d29e726f3f6766e0))
- **clients:** fail-closed zapisu katalogu po failed-load ([23d5e5c](https://github.com/blodytrav3l3r/Oferty_PV/commit/23d5e5cb27481ba757ba0eb0091e83f8d21f992d))
- **preco:** koercja tekstowych komorek arkusza w imporcie ([19f475a](https://github.com/blodytrav3l3r/Oferty_PV/commit/19f475a67ce09329c9cd48af9a8f2d4d3d7fe738))
- **ui:** ikona layout-grid w iconslim ([714fdb2](https://github.com/blodytrav3l3r/Oferty_PV/commit/714fdb214b1a1dbcc4ffab7d77d551725f8fb18d))
- **ui:** mniejszy banner skrzynki w powiadomieniach ([65a69b3](https://github.com/blodytrav3l3r/Oferty_PV/commit/65a69b312da956ee84235c07e989946ce8e7ced3))
- **ui:** przelacznik widoku kolejki w stylu kafli ([825ea9b](https://github.com/blodytrav3l3r/Oferty_PV/commit/825ea9b0d7adf12ad3377e1efa6659fbf9ccd7fd))
- **ui:** wyrownanie kafli licznikow przy tytulach ([393bcc8](https://github.com/blodytrav3l3r/Oferty_PV/commit/393bcc834732111fd4c0a01e8af447ffed5f072e))

### [1.42.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.42.0...v1.42.1) (2026-10-12)

### Bug Fixes

- **test:** kolumna updated-at w tescie migracji follow-ups ([3ec4ff5](https://github.com/blodytrav3l3r/Oferty_PV/commit/3ec4ff521977635374d8fd1ca1b71c0e2714286a))
- **ui:** filtry kolejki w stylu kontakt ([6888a2a](https://github.com/blodytrav3l3r/Oferty_PV/commit/6888a2a38263cce0a7427b61d811d4b6a86d6e33))
- **ui:** hierarchia typo w kokpicie opieki ([9e3b6df](https://github.com/blodytrav3l3r/Oferty_PV/commit/9e3b6df3d37313198b87502f4e1dbe41621f0889))

## [1.42.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.41.2...v1.42.0) (2026-10-12)

### Features

- **api:** opieka nad oferta analityka i kpi ([6dd276e](https://github.com/blodytrav3l3r/Oferty_PV/commit/6dd276ee81cb2ebeb787e9287e7828d54272f080))
- **api:** pakiet panelu opieki z etag i backoff ([e94f4b4](https://github.com/blodytrav3l3r/Oferty_PV/commit/e94f4b4932864375f94daba078eb59cac82d3aa7))
- **api:** progi sla per zespol i user ([9d30f2a](https://github.com/blodytrav3l3r/Oferty_PV/commit/9d30f2a5fe73f705b1e83549802eac27d80226f5))
- **api:** set-based sync powiadomien i bulk-read ([64c02b1](https://github.com/blodytrav3l3r/Oferty_PV/commit/64c02b1190f16b11c64e92b96ca601f6f3a3cf99))
- **clients:** 3 kolumny kontaktow i edycja bez wczytywania ([58f107b](https://github.com/blodytrav3l3r/Oferty_PV/commit/58f107b06277c2ddc610eb520bc91c6c88ad1061))
- **clients:** jawne pola kontaktu z labelami ([5a82fdf](https://github.com/blodytrav3l3r/Oferty_PV/commit/5a82fdf47c697011c8e6de38da26395f3ff02907))
- **clients:** katalog wielu osob kontaktowych per firma ([de55901](https://github.com/blodytrav3l3r/Oferty_PV/commit/de559014151dbcf0912b70333f44621bc4a8b163))
- **offers:** edycja i usuwanie wpisow historii opieki ([9aea3fc](https://github.com/blodytrav3l3r/Oferty_PV/commit/9aea3fca28241e081be39c8916f7d0523b35bb00))
- **offers:** filtr bez wstrzymanych w kartotece ([030f995](https://github.com/blodytrav3l3r/Oferty_PV/commit/030f995cf0e88358dc5467588d1962b78c4ed00c))
- **offers:** kokpit faza1 2 kontakt deeplink liczniki filtrów ([9296b0b](https://github.com/blodytrav3l3r/Oferty_PV/commit/9296b0b66e1ad23bcec2c4b10350840ed306529a))
- **offers:** kokpit karty kolejki w stylu sok ([1e36c4e](https://github.com/blodytrav3l3r/Oferty_PV/commit/1e36c4e472ba879787a055b8a0ba8414ef30e135))
- **offers:** kokpit opieki siatka kolejka z akcjami sla details ([a1e0f4d](https://github.com/blodytrav3l3r/Oferty_PV/commit/a1e0f4dccec6483bcaf6a5ca0e676543998ff9b9))
- **offers:** kontakt deeplink hash fallback handoff ([7ccbb24](https://github.com/blodytrav3l3r/Oferty_PV/commit/7ccbb24bcd57f3268c689ac02c3d2eb980cfa63c))
- **offers:** marker etag edycji, overflow i testy pokrycia ([76904fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/76904fa3621c7027d3db817dca48523dbcdd64f2))
- **offers:** monitoring opieki p0 read-only summary queue ([163d7a4](https://github.com/blodytrav3l3r/Oferty_PV/commit/163d7a4b0754cb2a39e1347c40b8f8d2ea5f6b40))
- **offers:** notyfikacje z klientem spojny nocontact decyzje ([9bd0749](https://github.com/blodytrav3l3r/Oferty_PV/commit/9bd0749a5c9b75bba75315e01499e280af1c7b92))
- **offers:** opieka nad oferta filtry los w search ([703f380](https://github.com/blodytrav3l3r/Oferty_PV/commit/703f3809c99357d86759132c54f8f637d94960ab))
- **offers:** opieka nad oferta zapis i odczyt kontaktu ([c7f8f8a](https://github.com/blodytrav3l3r/Oferty_PV/commit/c7f8f8abdebc586a97601763550e0be7af9d24ab))
- **offers:** opieka p1 snooze done sla idempotencja audyt ([7d4a669](https://github.com/blodytrav3l3r/Oferty_PV/commit/7d4a669a9ce721e93938ff2b435944d2f699c47c))
- **offers:** opieka p2 centrum powiadomien eskalacje filtry ([b461700](https://github.com/blodytrav3l3r/Oferty_PV/commit/b4617002bc2320d89aad3bf5a5b75a35c9e5d7c7))
- **offers:** opieka zakresy ról i select handlowca ([ed5f373](https://github.com/blodytrav3l3r/Oferty_PV/commit/ed5f37316a08d70e83dced9b4c6bbb7aec231035))
- **offers:** opt-lock progow sla ([88333b8](https://github.com/blodytrav3l3r/Oferty_PV/commit/88333b8609398444fc6c9e4692c05f25d8ea4a07))
- **offers:** osoby do kontaktu per-oferta (snapshot + popup) ([e4d23ee](https://github.com/blodytrav3l3r/Oferty_PV/commit/e4d23eebd5a1d3c9fc741ee2fe90130970776d4b))
- **offers:** przyciski odloz done w modalu opieki ([95db8c6](https://github.com/blodytrav3l3r/Oferty_PV/commit/95db8c6b5c5ffc70c82e5d4e87863da0d4645046))
- **offers:** scena karty menu licznik naglowek box info ([f0587c2](https://github.com/blodytrav3l3r/Oferty_PV/commit/f0587c2ee081a00d86bd8c2d475cdbc07b8ca6fa))
- **offers:** ui wznow sla eskalacje kolejka opieki ([8a91e14](https://github.com/blodytrav3l3r/Oferty_PV/commit/8a91e14c002d761bde0e25889d9206d2526802d3))
- **prisma:** opieka nad oferta tabela follow-up ([093b6b2](https://github.com/blodytrav3l3r/Oferty_PV/commit/093b6b28567bdfc79f0776190da5cf8e1969de03))
- **prisma:** opieka terminalny tylko raz na oferte ([95b1d88](https://github.com/blodytrav3l3r/Oferty_PV/commit/95b1d882ca7a07da1206728f92d2a86e299493b4))
- **studnie:** rabaty dn live z debounce ([f87e553](https://github.com/blodytrav3l3r/Oferty_PV/commit/f87e553034b860bcd1ae82d6b01c3ba46c152e0e))
- **ui:** centrum powiadomien pokazuje skrzynke wybranego repa ([8850b64](https://github.com/blodytrav3l3r/Oferty_PV/commit/8850b64c9e021661de5ca0ec066365b099d5a662))
- **ui:** kafelki wartosci i filtr dat opieki ([2f8435f](https://github.com/blodytrav3l3r/Oferty_PV/commit/2f8435fab038b91ce281a3c5a1867024c0d53320))
- **ui:** nowy kafelek oferty z zamowieniem ([407795f](https://github.com/blodytrav3l3r/Oferty_PV/commit/407795f8fa949a4d4b03f53cbf4230cd5bd41df8))
- **ui:** opieka nad oferta w kartotece ([e645d4f](https://github.com/blodytrav3l3r/Oferty_PV/commit/e645d4fb26106665142b53e0cf224136a9416a58))
- **ui:** opieka nad ofertami widget i twarde zamkniecie ([a3e2a9c](https://github.com/blodytrav3l3r/Oferty_PV/commit/a3e2a9c6bf6b736fb594b02ec7886f2d4d1ca700))
- **ui:** sortowanie widok i dopaginowanie kolejki ([ca1f2fc](https://github.com/blodytrav3l3r/Oferty_PV/commit/ca1f2fc52f127ae83ecb41ccacbebdc5668f6f9f))

### Bug Fixes

- **api:** opieka wygrane z latest nie z wpisow ([b980a4c](https://github.com/blodytrav3l3r/Oferty_PV/commit/b980a4ca5f326965fc5b26489275e247a1b9936a))
- **ci:** pricelistchunk osobno z runinband w pre-push ([bda98fb](https://github.com/blodytrav3l3r/Oferty_PV/commit/bda98fb20f0cfe088735596797f57b6f4d68aa86))
- **clients:** bezpieczenstwo i spojnosc katalogu po audycie ([33147af](https://github.com/blodytrav3l3r/Oferty_PV/commit/33147afbf7c55a14ed65a7e3f1db6e84cc9e779a))
- **clients:** jeden split laczonego mirroru wszedzie ([938e42b](https://github.com/blodytrav3l3r/Oferty_PV/commit/938e42b6eea6a252b8615d36771910648bddb9a6))
- **clients:** re-split verbatim w katalogu i ui ([5bd409e](https://github.com/blodytrav3l3r/Oferty_PV/commit/5bd409ed0acb78df67c89a04a33ced7f2a4e5e5d))
- **clients:** rozcinanie laczonego mirroru kontaktu ([8c0f97c](https://github.com/blodytrav3l3r/Oferty_PV/commit/8c0f97c3b4243f40e4b79615a78c311a52dbbd00))
- **clients:** sync kontaktow po zapisie firmy + diagnoza 404 ([b6eadbc](https://github.com/blodytrav3l3r/Oferty_PV/commit/b6eadbc0e7cedbef393e2b35096ee6577eff6f95))
- **config:** usuniecie lokalnej sciezki python z hookow graphify ([5f32465](https://github.com/blodytrav3l3r/Oferty_PV/commit/5f324652a77cd04e2b32b252e1054e4b0a9665ef))
- **deploy:** migrate deploy takze dla zdrowej bazy w ensure-db ([9d1411e](https://github.com/blodytrav3l3r/Oferty_PV/commit/9d1411ec3d61603d27cbb88795927dc756a7b14e))
- **offers:** audyt opieki faza a p0 ([d8e0581](https://github.com/blodytrav3l3r/Oferty_PV/commit/d8e05811706824d9feda84442cef7749b24b2463))
- **offers:** audyt opieki faza b p0 ([3a120a9](https://github.com/blodytrav3l3r/Oferty_PV/commit/3a120a91d973011effe3d883a235b1763245bb97))
- **offers:** audyt opieki faza c p1 ([a706c03](https://github.com/blodytrav3l3r/Oferty_PV/commit/a706c032bf94ec176f9032ec3940479e639857e8))
- **offers:** audyt opieki faza d p2 ([ab4e4f7](https://github.com/blodytrav3l3r/Oferty_PV/commit/ab4e4f72d3e335b81c06b3f12a9f01b4c184c492))
- **offers:** bump updatedat odporny na legacy db ([981677e](https://github.com/blodytrav3l3r/Oferty_PV/commit/981677e42d844da37a18460c2fd63c7cfffb3b6a))
- **offers:** cursor 400 oraz perrep bez null i lost jawne ([b9c52cd](https://github.com/blodytrav3l3r/Oferty_PV/commit/b9c52cde09318fb2713b21a2703739e17558e7e0))
- **offers:** cykle reopen terminali i scisla walidacja dat ([ee2681d](https://github.com/blodytrav3l3r/Oferty_PV/commit/ee2681d9872383f6caa00812a19484d0af9ec22c))
- **offers:** daty testow wzgledem now ([48c29d4](https://github.com/blodytrav3l3r/Oferty_PV/commit/48c29d45eb4a0aef4909d0fa18aa5e6ded276163))
- **offers:** decyzje f1 f5 f8 ([cae673f](https://github.com/blodytrav3l3r/Oferty_PV/commit/cae673f993e3caf3d8192aee66f35869848540bc))
- **offers:** etag opieki po zmianie opiekuna ([0295984](https://github.com/blodytrav3l3r/Oferty_PV/commit/0295984c810272c570d6e027b6a52743f5555673))
- **offers:** etag shares, loading centrum i mailbox w docs ([89f890d](https://github.com/blodytrav3l3r/Oferty_PV/commit/89f890d3f317b32a1645638b254d899454edad76))
- **offers:** faza ab liczby guardy retencja jeden pisarz ([86bb87c](https://github.com/blodytrav3l3r/Oferty_PV/commit/86bb87ce008f54b299144f34fc3f0c8f1d1d53a2))
- **offers:** guard select i 409 http plus fallback ([aca0395](https://github.com/blodytrav3l3r/Oferty_PV/commit/aca0395f6f11bee1a2266f5e827eae53adbec4cd))
- **offers:** hidepaused w sql wygasly snooze testy panelu adr ([99854ae](https://github.com/blodytrav3l3r/Oferty_PV/commit/99854ae3d6af96ed0a88f8e101e8fe681b6cefa4))
- **offers:** mocki limiterow po audycie opieki ([ddff226](https://github.com/blodytrav3l3r/Oferty_PV/commit/ddff226804b93460597743a5b736f465391c782f))
- **offers:** narrow scope and oraz audyt prev-przed-write ([80e7ef6](https://github.com/blodytrav3l3r/Oferty_PV/commit/80e7ef645382877125952a11efa9801e436642a4))
- **offers:** null guard stopki i docs po pushu ([e549be9](https://github.com/blodytrav3l3r/Oferty_PV/commit/e549be9a6941a0c314d44879fecc5c67be227e1b))
- **offers:** opieka uczciwe hasmore bez paginacji ([5ed0d25](https://github.com/blodytrav3l3r/Oferty_PV/commit/5ed0d255e9b597b06bfd26d918244f3be5471967))
- **offers:** pilnoc kolejek legenda plus pasek flex ([2077dfc](https://github.com/blodytrav3l3r/Oferty_PV/commit/2077dfca11781b60f631c5a6e8d719c2866f92e5))
- **offers:** pilnoc kolejek wykres bez kropek pelny pasek ([ea2c2ac](https://github.com/blodytrav3l3r/Oferty_PV/commit/ea2c2ac1f1fc6e721e86abb74ece38bf56f97cdd))
- **offers:** pilnosc kolejek wykres wierszowy zamiast kropek ([fe5dfef](https://github.com/blodytrav3l3r/Oferty_PV/commit/fe5dfefca8ad3cdc8e5a6e607ea0aea5335e02b7))
- **offers:** prefill kontaktu opieki z bloba oferty ([02387c3](https://github.com/blodytrav3l3r/Oferty_PV/commit/02387c3039317fd9256a897e80bb981839e98e47))
- **offers:** preview repa bez zapisu do skrzynki i banner ([f5ea612](https://github.com/blodytrav3l3r/Oferty_PV/commit/f5ea612d1eb8c8060826b19d8acd082615b1b9d4))
- **offers:** przyciski formularza opieki do prawej ([2493953](https://github.com/blodytrav3l3r/Oferty_PV/commit/24939532049ddd004f23716a186cb8955cd6af30))
- **offers:** przyciski kontaktu opieki do prawej ([de9649c](https://github.com/blodytrav3l3r/Oferty_PV/commit/de9649c1fbfe8aa52afba8dfe44577541af3dc3a))
- **offers:** przyciski kontaktu opieki w jednym rzedzie ([a078032](https://github.com/blodytrav3l3r/Oferty_PV/commit/a078032899c09717c3047d84812624bb4841694e))
- **offers:** review fali 3 i docs opieki ([1187098](https://github.com/blodytrav3l3r/Oferty_PV/commit/11870983b148cad3e41aaaec4a6a573793d85e34))
- **offers:** search 500 po filtrach losu oferty ([2c83a3f](https://github.com/blodytrav3l3r/Oferty_PV/commit/2c83a3fcd854a06c8b4d379a81abb8a57587b20a))
- **offers:** sync liczniki, guard klikow i e2e opieki ([b630863](https://github.com/blodytrav3l3r/Oferty_PV/commit/b6308634d741654f2f0cc650472f05c840d7ab27))
- **offers:** updatecounted i test admin scope ([a3d05c0](https://github.com/blodytrav3l3r/Oferty_PV/commit/a3d05c03c6f3fa72e06cd6d37565f4813d73a280))
- **offers:** wartosci studni w kolejce opieki ([6a2d2db](https://github.com/blodytrav3l3r/Oferty_PV/commit/6a2d2dbb4386172aec1b5ad112b94ba3134cc6cd))
- **orders:** brak martwego release po delete dokumentu ([0f2b688](https://github.com/blodytrav3l3r/Oferty_PV/commit/0f2b688fc60c5ce23e15032f8fc81f9af40e9dc4))
- **orders:** opieka select po sesji i active kafelka ([e93be41](https://github.com/blodytrav3l3r/Oferty_PV/commit/e93be416e87e17c6ba2c8b10f9ef2930e5e35579))
- **studnie:** badge rabatu na pozycjach rozbicia preco ([c653019](https://github.com/blodytrav3l3r/Oferty_PV/commit/c653019bd578c06eb1c2091bf8d6a9cdad03965c))
- **studnie:** badge rabatu przy doplatach zelbet i nierdzewna ([dd30721](https://github.com/blodytrav3l3r/Oferty_PV/commit/dd307218bf8d80f3a17e8506206969d730ed724a))
- **studnie:** badge rabatu przy wkladce pehd ([35b2c71](https://github.com/blodytrav3l3r/Oferty_PV/commit/35b2c71f194c523ce44e4ef753a86ba52e739a9c))
- **studnie:** betonowa dennica zawsze z rabatu d400 ([e113f61](https://github.com/blodytrav3l3r/Oferty_PV/commit/e113f611bb88c7743fa6bdc330b0202bddf3b544))
- **studnie:** freeze przejsc zamowionych ze snapshotu nie live ([c3d6883](https://github.com/blodytrav3l3r/Oferty_PV/commit/c3d6883e08f44e89b788a1b5c9364bf7ab196385))
- **studnie:** normalizacja clientcontacts w diffie orderu ([32f4a31](https://github.com/blodytrav3l3r/Oferty_PV/commit/32f4a31535d76267fbc731f8e93244f5e3ccbd97))
- **studnie:** persist kontaktow w patch zamowienia ([c7b6264](https://github.com/blodytrav3l3r/Oferty_PV/commit/c7b6264fd316ff7d6a6c2a797d7a8f748897cafd))
- **studnie:** rabat na doplate zelbet i drabinke nierdzewna ([c86abc1](https://github.com/blodytrav3l3r/Oferty_PV/commit/c86abc1e020b82e5c6ca90c0c03cfb23215a881f))
- **studnie:** refreeze cen przy zmianie rabatu w edycji oferty ([5c4792a](https://github.com/blodytrav3l3r/Oferty_PV/commit/5c4792a0e6e33208adf44e3514dcceb7934c6681))
- **test:** luzniejszy timeout testu restore guards ([f365499](https://github.com/blodytrav3l3r/Oferty_PV/commit/f365499df236218cecb95f63971bc36e44f34fa4))
- **test:** rekurencyjne sprzatanie starych lockow szablonu ([609f125](https://github.com/blodytrav3l3r/Oferty_PV/commit/609f12576690ed5d2eaf62262b50a0050b8a4fc7))
- **test:** restoreguards bez czytania live db ([1f61605](https://github.com/blodytrav3l3r/Oferty_PV/commit/1f616053a14ec3b5e1cc0d3d2d26c70f5d1b9254))
- **test:** restoreguards bez ladowania live db do pamieci ([4d41e75](https://github.com/blodytrav3l3r/Oferty_PV/commit/4d41e75b62b9cebf4f8831355153234a7b0df0c0))
- **test:** szablon db zamiast 15 rownoleglych push w izolacji ([6518bee](https://github.com/blodytrav3l3r/Oferty_PV/commit/6518bee36878533b7e57c8f6ad7129899a6a7ca2))
- **ui:** centrum powiadomien jako moja skrzynka przy podgladzie repa ([cc97061](https://github.com/blodytrav3l3r/Oferty_PV/commit/cc97061099ff98ef993887aa2b540542ba05cead))
- **ui:** ikona trophy w wygranej wartości opieki ([c30d123](https://github.com/blodytrav3l3r/Oferty_PV/commit/c30d123f96643612e92d6b301888f331d29e8fde))
- **ui:** opieka nad oferta cache submit ikony ([5121ece](https://github.com/blodytrav3l3r/Oferty_PV/commit/5121ece33a063f542ca0728f0be6af221b021268))
- **ui:** opieka termin share i test izolacji ([60114f7](https://github.com/blodytrav3l3r/Oferty_PV/commit/60114f72be532f4f304080de1274173451d6432c))
- **ui:** ssot reset flagi brudu kreatora przez draftautosave ([4849111](https://github.com/blodytrav3l3r/Oferty_PV/commit/4849111b188ce199f4ffb5d7a0f0e7db48f35602))
- **ui:** wybor repa poszerza zakres opieki ([1aea5a6](https://github.com/blodytrav3l3r/Oferty_PV/commit/1aea5a62afd535c43395c59108c7713dcfc524c7))

### [1.41.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.41.1...v1.41.2) (2026-10-08)

### Features

- **api:** share oferty obejmuje odczyt zamówień ([818f4dc](https://github.com/blodytrav3l3r/Oferty_PV/commit/818f4dc576ac17eed0ec4fe2f8de008c6d025fe1))

### Bug Fixes

- **offers:** load czysci flagi brudu i baseline saved ([af3f749](https://github.com/blodytrav3l3r/Oferty_PV/commit/af3f74940e4217f738d3a81bc86a96f42b02c52c))
- **rury:** pojedynczy awans kreatora na klik dalej ([6ef4e3f](https://github.com/blodytrav3l3r/Oferty_PV/commit/6ef4e3ff9fbfdcba2c823a2bc4f247a40089bca6))
- **rury:** remove unused rury order manager stub ([ddbde7a](https://github.com/blodytrav3l3r/Oferty_PV/commit/ddbde7afcf7d4d30baeeb23cc7719ed074161325))
- **studnie:** autofit naglowkow h3 per linia ([4d912ec](https://github.com/blodytrav3l3r/Oferty_PV/commit/4d912ec4b75f41bd0982b62d6bb1b5408f4d4745))
- **studnie:** ciasny autofit kolumn excela do tekstu ([67fc342](https://github.com/blodytrav3l3r/Oferty_PV/commit/67fc342d9bfcb928d9f17cda9ae4e222bd7d73a7))
- **studnie:** oddech autofitu kolumn 2px ([a89427c](https://github.com/blodytrav3l3r/Oferty_PV/commit/a89427cde4e4d844b1042e85a4fff391d25031c3))
- **ui:** kolejnosc pol wersji cennika w modalu ([cbeebd5](https://github.com/blodytrav3l3r/Oferty_PV/commit/cbeebd5173c2a1320c041003f6137ae9be3c9289))
- **ui:** wersja i data obowiazywania obok siebie ([3fa7ecd](https://github.com/blodytrav3l3r/Oferty_PV/commit/3fa7ecde6a22d33ad3cbda7e8ef46328e4881ea9))

### [1.41.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.40.0...v1.41.1) (2026-10-07)

### Features

- **auth:** krocząca sesja idle 1h i popup wylogowania ([30ac818](https://github.com/blodytrav3l3r/Oferty_PV/commit/30ac818b0b46c856db2d508170f57741ef155127))

### Bug Fixes

- **api:** globalny limiter x4 do 1200 na 15 minut ([2ee5d66](https://github.com/blodytrav3l3r/Oferty_PV/commit/2ee5d6627469dd5a80ebcd7ac4ff8a60ed1248fe))
- **api:** odbiorca share widzi dokumenty na listach ([8142852](https://github.com/blodytrav3l3r/Oferty_PV/commit/8142852cf76048b5598c0f2d4e2709d486f43a87))
- **api:** udostępnienia obejmują kopię oferty i eksport zamówień ([52d9bba](https://github.com/blodytrav3l3r/Oferty_PV/commit/52d9bba2a548e484de54515b5ea8328c8593468b))
- **orders:** zapis i rabaty w trybie zamówienia tylko do zamówienia ([4e0e1fc](https://github.com/blodytrav3l3r/Oferty_PV/commit/4e0e1fcdd98785e482592e2585cf43e4e75f87bc))
- **studnie:** ikona przycisku pokaż przejścia w empty-state ([d1914f7](https://github.com/blodytrav3l3r/Oferty_PV/commit/d1914f79204ec0191a7f52d5d5000fea4ee8d987))
- **ui:** badge cennika jako pill w osobnym wierszu karty ([caf31f4](https://github.com/blodytrav3l3r/Oferty_PV/commit/caf31f457df3c075d6c343ba458eb23f79d553b5))
- **ui:** ikona tag zamiast tags w badge cennika kartoteki ([ee2cdb7](https://github.com/blodytrav3l3r/Oferty_PV/commit/ee2cdb72ade98a18671493d598267c2dfb97f575))
- **ui:** ikony lucide i aria-label zgodnie z wytycznymi ([a3656a1](https://github.com/blodytrav3l3r/Oferty_PV/commit/a3656a13b5fcf74d3527b127a3e31ee98f64348a))
- **ui:** modal blokady dokumentu w standardzie modal--ie ([7774714](https://github.com/blodytrav3l3r/Oferty_PV/commit/77747148d3e090da4cb159bd8e7868afe561cc90))
- **ui:** odrzucenie draftu blokuje ponowny zapis w sesji ([beb2fcf](https://github.com/blodytrav3l3r/Oferty_PV/commit/beb2fcf5d40c5bc32b7d39106bf9ed91fed1b3a1))

## [1.41.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.40.0...v1.41.0) (2026-10-07)

### Features

- **auth:** sesja krocząca — wylogowanie po 1h bezczynności, absolute max 7d (kolumna `sessions.lastActivity`, touch throttled 5 min, kody `SESSION_IDLE_EXPIRED`/`SESSION_EXPIRED`)
- **ui:** popupy sesji w standardzie S.O.K. — ostrzeżenie 5 min przed końcem idle z licznikiem i przedłużeniem, modal wygaśnięcia bez utraty draftu (401 przy zapisie nie gubi roboty)

## [1.40.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.39.0...v1.40.0) (2026-10-06)

### Features

- **studnie:** ceny konfiguracji jak w ofercie ([2d60a34](https://github.com/blodytrav3l3r/Oferty_PV/commit/2d60a345675493935b28bf4c39092cf4deaf6632))
- **studnie:** excel: fonty h1-h3, kolory ot, kolumny i sekcja przejść ([d5c8839](https://github.com/blodytrav3l3r/Oferty_PV/commit/d5c883975e2962d35c4963542777735d8ce8b962))
- **studnie:** podniesienie przejść w jednostce z jednostek wysokości ([2a8449d](https://github.com/blodytrav3l3r/Oferty_PV/commit/2a8449d729b55cd7e0c8d24a344f39057e952cbd))
- **studnie:** podwiersz kinety jako kafelek sok ([bc66df9](https://github.com/blodytrav3l3r/Oferty_PV/commit/bc66df94f33061c1c94ab4ead48dc9677e4dbdc1))
- **ui:** zapis tylko dla ofert z pozycjami ([1328806](https://github.com/blodytrav3l3r/Oferty_PV/commit/1328806edfde5229dd7d1c76a261ae535d9fbb6b))
- **ui:** zapisz i idz w guardzie niezapisanych zmian ([1f31b05](https://github.com/blodytrav3l3r/Oferty_PV/commit/1f31b05b52049b963ff2f7f10f25e01d6ca3288a))

### Bug Fixes

- **auth:** selektor logout bez kolizji z przelacznikiem motywu ([40c2f1b](https://github.com/blodytrav3l3r/Oferty_PV/commit/40c2f1bc65403618ad321bec65bd580d125f396d))
- **offers:** idempotentne kasowanie oferty przy 404 z serwera ([0aa1c2b](https://github.com/blodytrav3l3r/Oferty_PV/commit/0aa1c2bcbfc47c890816f57d0aee1c7bc2de9c75))
- **studnie:** anuluj konus-pehd cofa wkladke na brak ([2fe57ca](https://github.com/blodytrav3l3r/Oferty_PV/commit/2fe57caa136c663b176ae0595254ce311717a3fb))
- **studnie:** blokada konus-pehd tez w excelu ([659b212](https://github.com/blodytrav3l3r/Oferty_PV/commit/659b2122be401401b6deb4f883fa9ccb27b33509))
- **studnie:** domyślny manual dla studni tworzonych w excelu ([fc72ff9](https://github.com/blodytrav3l3r/Oferty_PV/commit/fc72ff9965430f59e211f37ebb50dabd2a154194))
- **studnie:** edycja komórki excelu bez full-rendera (kontrakt l0/l1/l2) ([bc10333](https://github.com/blodytrav3l3r/Oferty_PV/commit/bc103331edb5abfd3c99792a94f5bbfe6408bd50))
- **studnie:** kafelek ceny dogania edycje konfiguratora ([aa85d5a](https://github.com/blodytrav3l3r/Oferty_PV/commit/aa85d5aedbed165fc218e03babf6093f56b01b4d))
- **studnie:** label zakładki dennice zamiast dennicy ([fda17d6](https://github.com/blodytrav3l3r/Oferty_PV/commit/fda17d67b2b9b035e99864da980fea30ee1681ad))
- **studnie:** live labelki selectów excelu bez scrolla (single-slot csp) ([a5740f9](https://github.com/blodytrav3l3r/Oferty_PV/commit/a5740f96b4c2350991cda8c9887ce6258ebf28b9))
- **studnie:** odświeżanie przejść w excelu i skok widoku do wiersza 1 ([abc34f9](https://github.com/blodytrav3l3r/Oferty_PV/commit/abc34f9764491238d793d234d814941c5037c12a))
- **studnie:** popup parametrow excela gasnie po anuluj konus-pehd ([0ef32bf](https://github.com/blodytrav3l3r/Oferty_PV/commit/0ef32bfb91614913621759c3fa3a78c0a62c504a))
- **studnie:** puste kategorie przejść w nowej ofercie ([2d42414](https://github.com/blodytrav3l3r/Oferty_PV/commit/2d42414a1ef968e1e1642f89ac27c46a2cde2264))
- **studnie:** wklejane studnie w excelu domyślnie manual nie auto ([a7308f0](https://github.com/blodytrav3l3r/Oferty_PV/commit/a7308f09cd656e238a1689c45ca68e9661d20af3))
- **test:** stabilny pricelistchunk bez kolizji unique ([5d14946](https://github.com/blodytrav3l3r/Oferty_PV/commit/5d149460608a8627665a29141a012481fd6e0fd1))
- **ui:** badge cennika wraca do wizard-indicator w krokach 1-5 ([ab4a0bf](https://github.com/blodytrav3l3r/Oferty_PV/commit/ab4a0bff9f2931f9dc4442e8554fc6007bb7fb22))
- **ui:** generowane notatki to nie brud w guardzie ([012a3f1](https://github.com/blodytrav3l3r/Oferty_PV/commit/012a3f1b01034737db27898f1f9b6bf4835d0401))
- **ui:** guard 3-btn w linkach i f5 plus licznik draftow ([cc00889](https://github.com/blodytrav3l3r/Oferty_PV/commit/cc008899bad2d22129bc0bf7e5753bda9b637733))
- **ui:** jawne tło wizard-indicator dla kontrastu axe ([3cee71a](https://github.com/blodytrav3l3r/Oferty_PV/commit/3cee71a6af42ba51c13a87944984cd083893564b))
- **ui:** porzucenie brudu wycisza guard do nowej edycji ([08f47b4](https://github.com/blodytrav3l3r/Oferty_PV/commit/08f47b4d64754df0bdf0eae459d800b6480b8314))

## [1.39.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.38.1...v1.39.0) (2026-10-04)

### Features

- **studnie:** kolejnosc malowanie kinety dennica przejscia ([2cbef18](https://github.com/blodytrav3l3r/Oferty_PV/commit/2cbef184008ca33b67e0ab0a3343565419926cf5))
- **studnie:** rozroznienie etykiet malowania w ofercie ([834f78c](https://github.com/blodytrav3l3r/Oferty_PV/commit/834f78c4068f37eb6a48fcb6797569674431d9cf))

### [1.38.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.38.0...v1.38.1) (2026-10-04)

### Bug Fixes

- **studnie:** calosc ze scianami dennicy i osadnik z h_os ([ab2c9cb](https://github.com/blodytrav3l3r/Oferty_PV/commit/ab2c9cbe43ff778e94ea7b77e0585af2b64449b1))
- **studnie:** gola dennica bez kinety malowana na dennicy ([731862a](https://github.com/blodytrav3l3r/Oferty_PV/commit/731862a9e2a014a2e51fbddbc90dd066738c47d4))
- **studnie:** malowanie kineta+denn. ze scianami dennicy ([934f84d](https://github.com/blodytrav3l3r/Oferty_PV/commit/934f84dbdf8f284d925af7a513b39376b41a2643))
- **studnie:** odswiezanie cen po zmianie parametrow wczytanej oferty ([fdbbc37](https://github.com/blodytrav3l3r/Oferty_PV/commit/fdbbc37522c130e0855bf2162c6094465635eb28))
- **studnie:** spocznik brak to h rowne 0 w malowaniu ([a75f09e](https://github.com/blodytrav3l3r/Oferty_PV/commit/a75f09e9711d3af204f04eba930d703437a748f6))
- **ui:** ujednolicenie paska nawigacji do kartoteki ofert ([a42b797](https://github.com/blodytrav3l3r/Oferty_PV/commit/a42b797d978bf4997609f8fd92e4cc8797287355))

## [1.38.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.37.2...v1.38.0) (2026-10-04)

### Features

- **studnie:** bledy aktywnego wiersza w excelu na zywo ([b781253](https://github.com/blodytrav3l3r/Oferty_PV/commit/b78125368896fa1a1a28f5ba809553eccb88ffd7))
- **ui:** modal blokady dokumentu do standardu sok ([1ab2d44](https://github.com/blodytrav3l3r/Oferty_PV/commit/1ab2d44d1dee1c3e02e5fe289f7fb55434f31edf))

### Bug Fixes

- **studnie:** pasek bledow aktywnego wiersza pod tabele excelu ([acdf5ee](https://github.com/blodytrav3l3r/Oferty_PV/commit/acdf5eec04a45c81924796c81a3366ea4d37f87f))

### [1.37.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.37.1...v1.37.2) (2026-10-04)

### Features

- **ui:** badge cennika na wizard-indicator z retry i w zamowieniach ([bb2cb48](https://github.com/blodytrav3l3r/Oferty_PV/commit/bb2cb48a4c455c60de6abd321f90ff3b2c43d64e))
- **ui:** kafel cennika jak author-badge, ikona tag, wyrownany do prawej ([9380f30](https://github.com/blodytrav3l3r/Oferty_PV/commit/9380f30dd0b44f4e04ac37f6337017ce0450616e))
- **ui:** staly badge cennika w naglowku edytora ofert ([60e36cc](https://github.com/blodytrav3l3r/Oferty_PV/commit/60e36cce1dab6ad7f681f6d5e5cfdcdaf9cad0f6))

### Bug Fixes

- **ui:** badge cennika przemalowany po recalc i zapisie ([e6129ea](https://github.com/blodytrav3l3r/Oferty_PV/commit/e6129eaf5e5a38b465401b16e94b4af21e773e5d))
- **ui:** kafel cennika absolutnie do prawej steppera ([671c99c](https://github.com/blodytrav3l3r/Oferty_PV/commit/671c99c375ab749cbc2482d8fa5400d6597afeaf))

### [1.37.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.37.0...v1.37.1) (2026-10-04)

### Features

- **orders:** twarda blokada edycji zlecen produkcyjnych ([5d21d6c](https://github.com/blodytrav3l3r/Oferty_PV/commit/5d21d6cd9ff1d25577ad9ce7eb45b95c4f4a8963))

### Bug Fixes

- **ci:** explicit restore target in p03 workflow ([072913d](https://github.com/blodytrav3l3r/Oferty_PV/commit/072913dbca79754cde39d8bccbb899f93c73249d))
- **ui:** escape danych w sinkach innerhtml (p1-fe-escape) ([c1e250a](https://github.com/blodytrav3l3r/Oferty_PV/commit/c1e250a4af5e1d7b3a22c0321358a64d7c04a84b))
- **ui:** kontrast ikonki kalendarza w polach daty ([5650725](https://github.com/blodytrav3l3r/Oferty_PV/commit/5650725ba6092348b1e6ac8ded80f2400641ecba))

## [1.37.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.36.1...v1.37.0) (2026-10-03)

### Features

- **deploy:** watchdog okno, pm2 ecosystem i protokol staged memory ([6160098](https://github.com/blodytrav3l3r/Oferty_PV/commit/6160098b65a673dff9b3f19a7e5e96724527dd1d))

### Bug Fixes

- **api:** reclaim slotu pdf przy timeout running jobu ([68c624d](https://github.com/blodytrav3l3r/Oferty_PV/commit/68c624dd2b422b955935b9ffad94bc3a711744ce))
- **api:** reject invalid and non-finite numeric values ([f6c44d6](https://github.com/blodytrav3l3r/Oferty_PV/commit/f6c44d6928163e85ad9c62e42e51f2736a8afc6e))
- **api:** sanitize generated filenames ([99c73b4](https://github.com/blodytrav3l3r/Oferty_PV/commit/99c73b47c85c4df19018548c2a4a1b12d8bbc43c))
- **auth:** invalidate sessions after admin user security changes ([4473763](https://github.com/blodytrav3l3r/Oferty_PV/commit/4473763eef26b861555f6195fb6f234ba0d7dbcb))
- **clients:** stabilne id klientow przed put (d-009) ([0f2fcb7](https://github.com/blodytrav3l3r/Oferty_PV/commit/0f2fcb7af85682e2dd8b99f64504faa5d300f006))
- **config:** fix eslint handling for scripts ([6953c20](https://github.com/blodytrav3l3r/Oferty_PV/commit/6953c2069df1f59f63e4cfe35c148d0c78e59be3))
- **docker:** pool 3, health ready, busy 429 pod 100 userow ([fcaf521](https://github.com/blodytrav3l3r/Oferty_PV/commit/fcaf5216e9a038eebed3e18e397737baae9b693e))
- **offers:** kontrakt share w eksporcie i domykanie klucza idempotencji ([bb56c88](https://github.com/blodytrav3l3r/Oferty_PV/commit/bb56c883a70225b0ded22d99aac9de73b4874e70))
- **offers:** stempel uszkodzonych danych przy blednym blobie pdf ([3e4470b](https://github.com/blodytrav3l3r/Oferty_PV/commit/3e4470b4915efcfbfe675f4ae5a7fd108eced2e8))
- **orders:** limiter claimow numeracji i dokumentacja luk ([576d740](https://github.com/blodytrav3l3r/Oferty_PV/commit/576d7409c29d8549f944a870e4ce68144b6185ca))
- **prisma:** guard wyscigu aktywacji i unikalnosc numeru oferty ([23b1f11](https://github.com/blodytrav3l3r/Oferty_PV/commit/23b1f11f0fb3f0d2c720ddc93ef48c18c475817a))
- **security:** mniej pii w users shareable (d-012) ([3727bf5](https://github.com/blodytrav3l3r/Oferty_PV/commit/3727bf505fb464def5502a6736881c0dc4b724d6))
- **security:** re-check własności w eksporcie łącznym (d-010) ([4dd33b9](https://github.com/blodytrav3l3r/Oferty_PV/commit/4dd33b9575d860327115ff283b9404725bc700e0))
- **security:** require explicit restore target ([489d409](https://github.com/blodytrav3l3r/Oferty_PV/commit/489d40917f8656feb8ff9420fdf7a3e5cdd57b3c))
- **security:** share-aware combined export i docx banner ([5d34f23](https://github.com/blodytrav3l3r/Oferty_PV/commit/5d34f23a27592f725887c6549c825085afdc542e))
- **studnie:** escape dn w przejsciu i straznik finite parametrow ([544fd8e](https://github.com/blodytrav3l3r/Oferty_PV/commit/544fd8e917339068e0a9bef9ec627246a25b2113))
- **studnie:** idempotency-key w single-claim numeru pz ([d79e123](https://github.com/blodytrav3l3r/Oferty_PV/commit/d79e123b2411a41ae91763a7ae15cbf313d0c5bb))
- **studnie:** usunięcie potwierdzenia usuwania elementu ([d344e55](https://github.com/blodytrav3l3r/Oferty_PV/commit/d344e55c9acae687ccf1270dc96aa4a568ddb6c1))
- **studnie:** zapis chunka pz przez shared fetchwithretry429 (d-015) ([5853145](https://github.com/blodytrav3l3r/Oferty_PV/commit/5853145df79ddf4d55776098ff14910661bb8fb2))
- **telemetry:** gate ownership telemetrii i reward modify ([8d02d19](https://github.com/blodytrav3l3r/Oferty_PV/commit/8d02d199725c550320c81ef5c90a503d65af3e29))
- **telemetry:** make acceptance idempotent under concurrency ([864e894](https://github.com/blodytrav3l3r/Oferty_PV/commit/864e8946277b423d8d2b877460323a692729150f))
- **telemetry:** well-gate w reward-batch (d-011) ([08f0e4a](https://github.com/blodytrav3l3r/Oferty_PV/commit/08f0e4abbfcd9fd1483c377adbd157af8aa299e4))
- **test:** e2e skrypty cjs na izolowanym porcie ([5962ea4](https://github.com/blodytrav3l3r/Oferty_PV/commit/5962ea4fcb705fa7b4be5cfe4a7d133a9e9ae9cc))
- **test:** hermetyczny guard restore bez live db na ci ([c08c3e7](https://github.com/blodytrav3l3r/Oferty_PV/commit/c08c3e74c6176215c48e03a40d391b9acbb9d438))
- **test:** mock share-aware gate w e3b ([9c627b4](https://github.com/blodytrav3l3r/Oferty_PV/commit/9c627b4847a50b227d25261adad45c21104766cc))

### [1.36.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.36.0...v1.36.1) (2026-10-01)

## [1.36.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.35.1...v1.36.0) (2026-10-01)

### Features

- **security:** licznik 429 per limiter w metrics ([788079b](https://github.com/blodytrav3l3r/Oferty_PV/commit/788079ba988173c07664beb48d52796d70338ac4))

### Bug Fixes

- **ci:** ujednolicenie credential fixture w axe-a11y ([ebad16c](https://github.com/blodytrav3l3r/Oferty_PV/commit/ebad16c5cb326839d89641442c0474c862d3995d))
- **orders:** domkniecie kontraktu dto studni ([8989969](https://github.com/blodytrav3l3r/Oferty_PV/commit/8989969e5c3251e4aad78924b63ec2c461ff807e))
- **studnie:** martwe przyciski akcji excela przez literal w args ([20cbeb1](https://github.com/blodytrav3l3r/Oferty_PV/commit/20cbeb1372795111bde65d4cab308fc25d8286c1))
- **studnie:** naprawa martwych akcji excela przez zle data-csp-args ([1750972](https://github.com/blodytrav3l3r/Oferty_PV/commit/17509720b78a14e176b9d1c1f13f11c9aca798a7))
- **studnie:** popups, pusty stan przejść i drag w zleceniu ([3d30828](https://github.com/blodytrav3l3r/Oferty_PV/commit/3d308289b3bbbeea751839ee63230e98fbc63cc8))
- **studnie:** przywrocenie drag i ctrl-klik w podgladzie diagramu ([e501ffb](https://github.com/blodytrav3l3r/Oferty_PV/commit/e501ffbb0027bec7ca73d42ec3ccd384c3594e8f))

### [1.35.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.35.0...v1.35.1) (2026-10-01)

## [1.35.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.34.0...v1.35.0) (2026-10-01)

### Features

- **api:** p7 extended - dataset full, knowledge, telemetry w .sokml ([e1b45b6](https://github.com/blodytrav3l3r/Oferty_PV/commit/e1b45b60d25f7b675a5670104803cef114a5250b))
- **api:** p7 transfer center ai/ml - eksport/import .sokml ([4235f36](https://github.com/blodytrav3l3r/Oferty_PV/commit/4235f364b13aade4bbf72c75c12ae0110112cd87))
- **ui:** dymki title z opisami sekcji operacje ([9b61051](https://github.com/blodytrav3l3r/Oferty_PV/commit/9b61051c39eee27c10bb166d89e1561f05d01e14))
- **ui:** p7 transfer center - zakladka transferu w dashboardzie ai ([9b6647c](https://github.com/blodytrav3l3r/Oferty_PV/commit/9b6647c62cf9654a662ebe273726d7be9c6b21bb))

### Bug Fixes

- **api:** flagi fail-closed 503 przy bledzie db ([5d38f5a](https://github.com/blodytrav3l3r/Oferty_PV/commit/5d38f5aeea740d20948342ae3ae5534c51dc4e4f))
- **api:** hardening transferu po audycie zewnetrznym ([f0b0dfe](https://github.com/blodytrav3l3r/Oferty_PV/commit/f0b0dfe3d9f6b12eae9d9d93d8befc3245716730))
- **api:** invalid body exportu to invalid body ([974c786](https://github.com/blodytrav3l3r/Oferty_PV/commit/974c786bcf748165fae1e0bdf7193c38a75f0d10))
- **api:** invalidacja searchcache po zmianie shares ([9684a26](https://github.com/blodytrav3l3r/Oferty_PV/commit/9684a2671a33c2fe502ad3ecc8414b36f3c3cc8d))
- **api:** reward batch loguje blad itemu ([6095f80](https://github.com/blodytrav3l3r/Oferty_PV/commit/6095f807503681b671cf0406c7b9b2473c5be9ac))
- **prisma:** binding dry-run do usera i nazwa pliku ([d5ee9da](https://github.com/blodytrav3l3r/Oferty_PV/commit/d5ee9daf95fd873c2a93bae8a6940d1343e96167))
- **prisma:** wspolny resolver targetu dry-run i import ([6f589df](https://github.com/blodytrav3l3r/Oferty_PV/commit/6f589dfd2fc8ec5e1a86b0f2fe0cce3e043f9673))
- **studnie:** przerwa miedzy podgladem a kafelkami ceny i kosza ([34aa925](https://github.com/blodytrav3l3r/Oferty_PV/commit/34aa925604d462600e6687afebab0f7c5ea2d654))
- **test:** testmatch backend bez frontend i git-safety ([0915fe5](https://github.com/blodytrav3l3r/Oferty_PV/commit/0915fe5d6367175d198ead7920b011ec93e52460))
- **ui:** error state historii i modeli transferu ([183edec](https://github.com/blodytrav3l3r/Oferty_PV/commit/183edecf715ba46fc196124e0dec22ba6b21c9b8))
- **ui:** naprawa przyciskow oferta i cennik w gornej nawigacji ([b8115de](https://github.com/blodytrav3l3r/Oferty_PV/commit/b8115de792b9193d654510a80e9a062da5ab4aa4))
- **ui:** odswiezanie operacji po rozwiazaniu sesji ([48e9c6f](https://github.com/blodytrav3l3r/Oferty_PV/commit/48e9c6fb6b54b5cacd0cc1fb668dcf77662342fe))
- **ui:** osobne karty roc-auc i baseline ([59d4097](https://github.com/blodytrav3l3r/Oferty_PV/commit/59d409743a1f4b2b9d244b144bbb4dbe97a3cd0d))
- **ui:** polski komentarz sekcji css centrum transferu ([59ee487](https://github.com/blodytrav3l3r/Oferty_PV/commit/59ee4870856a3fa9f276225bdfb39cd413879c55))
- **ui:** sonda csp enforce z ml-status zamiast version ([adc99bb](https://github.com/blodytrav3l3r/Oferty_PV/commit/adc99bbe788a9e94443e5aa5020770554bfba6df))
- **ui:** tri-state kill-switch async gate transfer dashboard ([2eb8a0f](https://github.com/blodytrav3l3r/Oferty_PV/commit/2eb8a0fcc99089dab70663ee00f308a1170ddb0f))
- **ui:** ujednolicenie wygladu kart operacji i transfer center ([962ac05](https://github.com/blodytrav3l3r/Oferty_PV/commit/962ac0580a37e47b650ae8dfcd74f15997f6c98e))

## [1.34.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.33.0...v1.34.0) (2026-09-30)

### Features

- **prisma:** fk restrict versionid i checkpoint p1 ([72752c9](https://github.com/blodytrav3l3r/Oferty_PV/commit/72752c91252361e33d58c3bae21c6de87524cef4))
- **security:** csp enforce bez unsafe-inline ([9e09b9a](https://github.com/blodytrav3l3r/Oferty_PV/commit/9e09b9a20e0acc4324901b8c0c674682d3e681f5))
- **telemetry:** requestid w logach audytu ([ce7e26e](https://github.com/blodytrav3l3r/Oferty_PV/commit/ce7e26ea288ca72ee27f06621385518399d7dc81))
- **ui:** csp-b reszta stron bez onclick ([33a071a](https://github.com/blodytrav3l3r/Oferty_PV/commit/33a071a313f6cfcb8e892dde78cccc8b68a74714))
- **ui:** csp-b zlecenia i kartoteka bez onclick ([2f4ded8](https://github.com/blodytrav3l3r/Oferty_PV/commit/2f4ded811d0d125ed7ffcdbe9e89e17edcddb80a))
- **ui:** csp-b2 dyspozytor i partiale rury ([9f20612](https://github.com/blodytrav3l3r/Oferty_PV/commit/9f20612ddcec745a93628f4dee7d18a812631ddd))
- **ui:** csp-b2 partiale studnie na data-csp ([595a2ff](https://github.com/blodytrav3l3r/Oferty_PV/commit/595a2ff587c5a37eadf347e912f4fb8b4f5dc4f9))
- **ui:** csp-b2 szablony js na data-csp ([a4e4983](https://github.com/blodytrav3l3r/Oferty_PV/commit/a4e4983047de8dcc2a095037d3ffd3972af59095))

### Bug Fixes

- **api:** finite w zod rabatow i ai batch z atomowym cache ([a5c4bc8](https://github.com/blodytrav3l3r/Oferty_PV/commit/a5c4bc83ac7fd48c7daf118656d9c0e7df9ab5d4))
- **api:** jawne finite i 404 well-not-found ([0763eea](https://github.com/blodytrav3l3r/Oferty_PV/commit/0763eea7f21fb16bff0d809d85dddca21f1267ba))
- **api:** zod dla versions i allowlista audytu ([5a5fb90](https://github.com/blodytrav3l3r/Oferty_PV/commit/5a5fb907fb47cd9746b7f22820296e459147b0ad))
- **audit:** audyt biznesowy w transakcji, koniec phantom audit ([7166fce](https://github.com/blodytrav3l3r/Oferty_PV/commit/7166fce12d18f6685cba3992a705e940b15f64b8))
- **ci:** brak serwera w load to fail nie skip ([efe8d32](https://github.com/blodytrav3l3r/Oferty_PV/commit/efe8d32c5f66a91cb29452fcfeaae5e013c34cba))
- **ci:** jawny status deploy nie maskowany sukces ([eab80f1](https://github.com/blodytrav3l3r/Oferty_PV/commit/eab80f19a140f59479000bc5421e2d4cfb46ea0e))
- **config:** trailing newline w git-workflow dla format-check ([c511f84](https://github.com/blodytrav3l3r/Oferty_PV/commit/c511f84cd38bcd1eae504da551933d883ba76a3c))
- **prisma:** atomowy ensure active z lockiem i sha serwisu ([d4824b5](https://github.com/blodytrav3l3r/Oferty_PV/commit/d4824b52abcc878ed61320a385888dd43bad5ce1))
- **prisma:** auto-ensure wersji active z live przy starcie ([337dedd](https://github.com/blodytrav3l3r/Oferty_PV/commit/337deddbc8a7991126957eff95233d28a0b8e0fd))
- **security:** lifecycle shares i clientid w transakcji ([1060f6f](https://github.com/blodytrav3l3r/Oferty_PV/commit/1060f6f746f53618413dc849b1beff7f332288c2))
- **security:** ownership delete klientow i guardy lockow ([baf3848](https://github.com/blodytrav3l3r/Oferty_PV/commit/baf3848d24c8e1bc47f6988fe630200f7c88fb91))
- **security:** publiczny health/pdf minimalny i smoke admin-only ([c02fa5d](https://github.com/blodytrav3l3r/Oferty_PV/commit/c02fa5df76c4de8f54d2fe008ea87d7a528b88c4))
- **security:** uuid zamiast date-now i checkpoint e4 ([c9df9d7](https://github.com/blodytrav3l3r/Oferty_PV/commit/c9df9d78fe20e3d3e19b828bd8e7932b226e1574))
- **studnie:** avr na stale iteracje i seedowana eksploracja ([e9d362c](https://github.com/blodytrav3l3r/Oferty_PV/commit/e9d362c7447ae63f4dbb90382c3bf42798e05e94))
- **studnie:** confirm destrukcji i guard podwojnego zapisu ([c2ded4a](https://github.com/blodytrav3l3r/Oferty_PV/commit/c2ded4a17ae7cd336a7fbb5c5aa748372cbde75a))
- **studnie:** dp na iteracje i preco error w ui ([335002d](https://github.com/blodytrav3l3r/Oferty_PV/commit/335002dac33d7c82a838d0acc8ca5d490c8b2cce))
- **studnie:** guard finite rzednych solvera i checkpoint e2 ([f1f2a7b](https://github.com/blodytrav3l3r/Oferty_PV/commit/f1f2a7b7e4501c04c67a15fe01c28e8a2c3d594b))
- **studnie:** guardy showtoast na sciezkach bledu ([c35e3e1](https://github.com/blodytrav3l3r/Oferty_PV/commit/c35e3e19c5d0ade01c60573954604f42ede64249))
- **studnie:** kontrakt rabatu 0-100 reject zamiast cichego liczenia ([8d42b81](https://github.com/blodytrav3l3r/Oferty_PV/commit/8d42b815ccb3c23476fbae54b97a474aae5cd15e))
- **studnie:** render odporny na corrupt rabaty bez bialego ekranu ([158e8e3](https://github.com/blodytrav3l3r/Oferty_PV/commit/158e8e35b2c7ef7c3ef5301ed1dfaab1e8205eb3))
- **test:** harness draftloop wysyla origin i referer ([26ec0fc](https://github.com/blodytrav3l3r/Oferty_PV/commit/26ec0fc15aa4ac8e58b9a6aba425541f1f70a1d0))
- **ui:** autor wersji nazwa zamiast id i checkpoint e9 ([236228c](https://github.com/blodytrav3l3r/Oferty_PV/commit/236228c68f32f2bb41a49ea0db3e12b16abb7dba))
- **ui:** confirm na appconfirm i checkpoint p2 ([ce89fc8](https://github.com/blodytrav3l3r/Oferty_PV/commit/ce89fc8d424e9dfffafa8d8ae4f041f1a55302c8))
- **ui:** kartoteka header bez onclick ([9d43ba5](https://github.com/blodytrav3l3r/Oferty_PV/commit/9d43ba5454ca6d0077b5c15ce4a1f9bea3143dde))
- **ui:** notatki w zarzadzaniu cennikami i estetyka olowka ([c4e0344](https://github.com/blodytrav3l3r/Oferty_PV/commit/c4e0344fd0375321e61a59032032352e9e65eec3))
- **ui:** print img guard pod typecheck ([3f54604](https://github.com/blodytrav3l3r/Oferty_PV/commit/3f546042a1a2318fab4547a3841499142752f42d))

## [1.33.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.32.0...v1.33.0) (2026-09-28)

### Features

- **api:** ceny ofert z wersji active ([e8faa88](https://github.com/blodytrav3l3r/Oferty_PV/commit/e8faa88616327a7c11b624ca3d8665562b22b48c))
- **api:** edycja noty wersji i nota aktywacji ([a0a201c](https://github.com/blodytrav3l3r/Oferty_PV/commit/a0a201c004584a2304a993e7f09a9ea09b37b3fc))
- **api:** eksport wersji studni z preco same-seq ([cfc6b4d](https://github.com/blodytrav3l3r/Oferty_PV/commit/cfc6b4d5ba19c4cb75802ad0ebc429f7f61d1edf))
- **api:** eksport wersji w ksztalcie live ([c7a3a0f](https://github.com/blodytrav3l3r/Oferty_PV/commit/c7a3a0f55eb1683c9e7fba906821d428ab3c3940))
- **api:** flaga preco w eksporcie wersji ([d28bdad](https://github.com/blodytrav3l3r/Oferty_PV/commit/d28bdad3260094b71d79c075e505a8cc09fa8122))
- **api:** nazwy plikow eksportu wersji jak live ([e7beaaa](https://github.com/blodytrav3l3r/Oferty_PV/commit/e7beaaa2fea4f96ee8f83b65c2831a810433dfd3))
- **api:** serwerowy eksport xlsx live i default ([f6c440d](https://github.com/blodytrav3l3r/Oferty_PV/commit/f6c440d0a25654ca043e102332decbbcad04636e))
- **api:** styczna osobna zakladka excela ([6a1f234](https://github.com/blodytrav3l3r/Oferty_PV/commit/6a1f234fc5ffa1cd8fe2b1259a96d46a69c767cf))
- **api:** usuwanie wersji z licznikiem uzyc ([0798447](https://github.com/blodytrav3l3r/Oferty_PV/commit/079844769000fa635f02731c8a926627fb691b43))
- **offers:** banner wersji i mrozenie cen edycji ([718b028](https://github.com/blodytrav3l3r/Oferty_PV/commit/718b02870fd176adc7c42e5f07f044538c0944f2))
- **studnie:** polski panel wersji i usuwanie nieaktywnych ([0f287ba](https://github.com/blodytrav3l3r/Oferty_PV/commit/0f287ba655dc921db1eaccf60aa72e183da049b7))
- **ui:** dialog wyboru celu importu cennika ([feda38a](https://github.com/blodytrav3l3r/Oferty_PV/commit/feda38a3b40ec5e9d7c083367107d4f9246be1ed))
- **ui:** dopisek biezacy przy fallbacku wersji ([8dd50bd](https://github.com/blodytrav3l3r/Oferty_PV/commit/8dd50bd6d3a9705660f1e8145c09057e7941b38c))
- **ui:** draft preco z importu xlsx ([9ac8061](https://github.com/blodytrav3l3r/Oferty_PV/commit/9ac8061bbb65d7ab9a04fb84f8d4d443a73e9bf5))
- **ui:** globalny panel zarzadzanie cennikami ([01958a1](https://github.com/blodytrav3l3r/Oferty_PV/commit/01958a16f3f7c6095fd9936dec7463114b55bce4))
- **ui:** import xlsx do live albo draft ([4e51c92](https://github.com/blodytrav3l3r/Oferty_PV/commit/4e51c92b44dbc65b707772604eddef0f1603ba47))
- **ui:** jednolite przyciski import-eksport cennikow ([aabd74e](https://github.com/blodytrav3l3r/Oferty_PV/commit/aabd74e599766fe631a4284ef80b3fd246aecdcd))
- **ui:** oferty licza z wersji active ([fbe5814](https://github.com/blodytrav3l3r/Oferty_PV/commit/fbe5814773b4371f43019051d1af98c57289d587))
- **ui:** ostrzezenie o wielu arkuszach importu rur ([81eb148](https://github.com/blodytrav3l3r/Oferty_PV/commit/81eb1488fbf057e910e9029e908102567a3baaca))
- **ui:** panel zarzadzanie cennikiem ([fcab0cb](https://github.com/blodytrav3l3r/Oferty_PV/commit/fcab0cb9bd740d8d17decac8b24bdce497d00008))
- **ui:** przycisk importu preco ([60531fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/60531fa330657f54bacf2a6edb75dec428eb4e94))
- **ui:** reset jako przywroc domyslne ([e0583d5](https://github.com/blodytrav3l3r/Oferty_PV/commit/e0583d5454856d59e8e22b48264832f0453b9f2d))
- **ui:** reset preco tylko w panelu ([63479ab](https://github.com/blodytrav3l3r/Oferty_PV/commit/63479ab81cc98c047f74c05d4a909f2648b646d4))
- **ui:** reset preco w panelu zarzadzanie ([d8ed6ba](https://github.com/blodytrav3l3r/Oferty_PV/commit/d8ed6ba28dc1c426cd37f1357fb9e7febe1e962a))
- **ui:** transfer bez osobnego wiersza preco ([f5dc4f2](https://github.com/blodytrav3l3r/Oferty_PV/commit/f5dc4f25184a805a767e6393d5a56456dc2e1999))
- **ui:** transfer preco tylko w panelu ([8a2ee88](https://github.com/blodytrav3l3r/Oferty_PV/commit/8a2ee882480ade7359de83f3bbb03ebc4b073817))
- **ui:** wersja cennika w pasku i kartotece ([af589c4](https://github.com/blodytrav3l3r/Oferty_PV/commit/af589c43cd5a8d15e27edd2e1e78c98efad85886))
- **ui:** wspolny parser importu xlsx cennikow ([9ada929](https://github.com/blodytrav3l3r/Oferty_PV/commit/9ada929b0f7ea02f0ac86c726b01b96d817cc758))

### Bug Fixes

- **api:** arkusze preco w eksporcie studni ([2e27c5f](https://github.com/blodytrav3l3r/Oferty_PV/commit/2e27c5f20cb53c90da823b1e5ef34c2fe60c51ab))
- **api:** pieczatka wersji w wynikach search ([1ddad71](https://github.com/blodytrav3l3r/Oferty_PV/commit/1ddad713ccaf8dcf7d1f378f75d5cd5373a4b3bc))
- **api:** preco do eksportu wersji max seq lte ([ccdf3f7](https://github.com/blodytrav3l3r/Oferty_PV/commit/ccdf3f7cd3def678cc3e5a2fcf0753d5e4c92e82))
- **ci:** testy pre-push szeregowo, wyscig tmp plikow ([6914b2d](https://github.com/blodytrav3l3r/Oferty_PV/commit/6914b2da4e8f2a7ea255a82f777eda1137427836))
- **studnie:** normalizacja legacy przy zapisie wersji cennika ([eddac58](https://github.com/blodytrav3l3r/Oferty_PV/commit/eddac585cb79f882cf285d00e6fd3a1b110c512f))
- **ui:** badge archiwalnej pieczatki wersji ([68cddf7](https://github.com/blodytrav3l3r/Oferty_PV/commit/68cddf7444a705f3e4e5f5bb4c0d03da69546ca1))
- **ui:** taby wersji tylko dla zaladowanych modulow ([2d27c66](https://github.com/blodytrav3l3r/Oferty_PV/commit/2d27c6634c6073c9665abceb53f2aef79e6816cf))

## [1.32.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.31.0...v1.32.0) (2026-09-27)

### Features

- **api:** clone-draft cennikow i batch produkcji ([0554a6a](https://github.com/blodytrav3l3r/Oferty_PV/commit/0554a6aa7a6333fe761f1373154afdd120dc23ee))
- **api:** storage w metrykach ([036b932](https://github.com/blodytrav3l3r/Oferty_PV/commit/036b93281445bc4cadf93886596629c4f11b2098))
- **api:** wersjonowane snapshoty json ([d4b6a48](https://github.com/blodytrav3l3r/Oferty_PV/commit/d4b6a4866bdd75ab73b5764fb031f0b6b114b858))
- **telemetry:** fingerprint datasetu ([616fb5b](https://github.com/blodytrav3l3r/Oferty_PV/commit/616fb5b65558cfe34f2f114ce2b76dd5956461cd))
- **telemetry:** lineage w statusie ml ([124c8f3](https://github.com/blodytrav3l3r/Oferty_PV/commit/124c8f34201611b0c43cab06f5305b23ac9a0abc))
- **telemetry:** pomiar wzrostu tabel i progi ([c862d61](https://github.com/blodytrav3l3r/Oferty_PV/commit/c862d61c70f600d9ae3b901c2849f3192fb02945))
- **telemetry:** writer lineage i fingerprint ([366063c](https://github.com/blodytrav3l3r/Oferty_PV/commit/366063c38c24576a477be191005046dab8b13a42))
- **ui:** dashboard operacyjny admin ([fe8344e](https://github.com/blodytrav3l3r/Oferty_PV/commit/fe8344effc6ca61302952b01df337a60098dc461))

### Bug Fixes

- **api:** cookieparser przed trasami systemowymi ([0ab39b6](https://github.com/blodytrav3l3r/Oferty_PV/commit/0ab39b66dce233a44267a0185eee74b59bb88c53))
- **api:** jawny 409 dla slepego zapisu w pustke ([c49bab1](https://github.com/blodytrav3l3r/Oferty_PV/commit/c49bab1de6bb4263dd8e0b24a8202e51b5a4acc9))
- **audit:** widocznosc bledow i scalanie debounce ([16f0763](https://github.com/blodytrav3l3r/Oferty_PV/commit/16f0763d4c9c48c505dfbcda34107320a1112651))
- **ci:** axe critical blocking ([5dfeb60](https://github.com/blodytrav3l3r/Oferty_PV/commit/5dfeb60745bb97273c91c1846b5561bcc1502770))
- **ci:** guard executablepath w e2e bez twardej sciezki ([ad2087e](https://github.com/blodytrav3l3r/Oferty_PV/commit/ad2087ed04cb9019e4f80a4a5a541259b06cf806))
- **ci:** przenosny spawn w draft e2e na linux ([c5bd930](https://github.com/blodytrav3l3r/Oferty_PV/commit/c5bd930959e30d961534f54c1c2c4c1cad60b2c2))
- **ci:** release na migrate deploy ([12091eb](https://github.com/blodytrav3l3r/Oferty_PV/commit/12091eba188ff8bdaa34e657ff4b13f0cd5e4e4e))
- **rury:** pasek podsumowania widoczny w kroku 3 ([4d10640](https://github.com/blodytrav3l3r/Oferty_PV/commit/4d1064083a5f0b3a77c52d9a7f2bc8d11167c59b))
- **security:** csrf przepuszcza bezsesyjne mutacje ([4aee6d4](https://github.com/blodytrav3l3r/Oferty_PV/commit/4aee6d4d544108e8f7c6bbef5d35ebb74dcdd6f8))
- **security:** klasyfikacja zod i test bramy ([ed3719c](https://github.com/blodytrav3l3r/Oferty_PV/commit/ed3719cec2c7666e63018075ac6927ad72bc2a77))
- **security:** same-origin csrf dla mutacji ([89f4e7a](https://github.com/blodytrav3l3r/Oferty_PV/commit/89f4e7a787e45931fef4d3426aad209b94de79a4))
- **security:** sanitizacja health i version ([3db735f](https://github.com/blodytrav3l3r/Oferty_PV/commit/3db735f682ad97ba5e593a255e721b019926bc23))
- **studnie:** brama walidacji wyboru ml ([7dbac0e](https://github.com/blodytrav3l3r/Oferty_PV/commit/7dbac0ee855dc552c897c383db547a417da2f0c0))
- **studnie:** guardy edycji excel ([67d782f](https://github.com/blodytrav3l3r/Oferty_PV/commit/67d782f1e4f5dac568969df7e41825fd3971c49b))
- **studnie:** guardy pol w ctrl-a ctrl-f ([59e368f](https://github.com/blodytrav3l3r/Oferty_PV/commit/59e368fd8a397253b0b8108ac7446e15de9abf53))
- **studnie:** klasy zamiast inline style i guardy ls ([584bb8f](https://github.com/blodytrav3l3r/Oferty_PV/commit/584bb8f686d0a21063f743fdd6b361c0ff0e5389))
- **studnie:** zakres sticky i podsumowanie ([f43ab14](https://github.com/blodytrav3l3r/Oferty_PV/commit/f43ab14147f7d512058644cc4925d45b900bff1e))
- **ui:** jasny pasek listy studni i szukajki w light ([3f53983](https://github.com/blodytrav3l3r/Oferty_PV/commit/3f5398377864211d624b10384e5d016f544d606f))
- **ui:** osobne przyciski listy-rabatow bez tacki ([011078c](https://github.com/blodytrav3l3r/Oferty_PV/commit/011078cc4fd12d4c4a3674a69754072b104271d0))

## [1.31.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.30.0...v1.31.0) (2026-09-26)

### Features

- **api:** wersjonowanie cenników z datą obowiązywania ([7e55942](https://github.com/blodytrav3l3r/Oferty_PV/commit/7e5594203d669442d534769defb016bf187f3029))
- **rury:** poprawki karty budowy i tabeli przejsc ([4fb010b](https://github.com/blodytrav3l3r/Oferty_PV/commit/4fb010b78055be08dccd0054d2641502784cc249))
- **rury:** prefill kontaktu z przedrostkami z kroku 1 ([da6dd59](https://github.com/blodytrav3l3r/Oferty_PV/commit/da6dd5927d29af165c20961a9b294a464daf7219))
- **settings:** straznik spojnosci snapshotu cennikow prices:verify ([6974564](https://github.com/blodytrav3l3r/Oferty_PV/commit/69745647164512107fde266c2bc62dfe1ad501ea))
- **studnie:** auto-detekcja uszczelki per dn z trybem auto/recznie ([8f8433f](https://github.com/blodytrav3l3r/Oferty_PV/commit/8f8433f74a758900ded46239e0e1370ca5f6ef52))
- **studnie:** przycisk trybu uszczelki i toggle czy-przejscie ([2fa3b59](https://github.com/blodytrav3l3r/Oferty_PV/commit/2fa3b59dda3ca243ccac354018156a0c08b1b748))
- **ui:** ujednolicenie wyglądu cenników rur i studni ([e958bee](https://github.com/blodytrav3l3r/Oferty_PV/commit/e958bee9e19ff00b6d656f999d454669fffd1b28))

### Bug Fixes

- **studnie:** wyrownanie pol przejsc szczelnych w karcie budowy ([fbd2b32](https://github.com/blodytrav3l3r/Oferty_PV/commit/fbd2b32355e944e1d3902528b03b288b3c746a9e))
- **test:** dynamiczna lista migracji w teście baseline ([cf8c9a3](https://github.com/blodytrav3l3r/Oferty_PV/commit/cf8c9a38764041bfa6e02debcfd7eebe4ac87fbe))
- **ui:** wyrównanie ikon akcji i szukajki w cennikach ([d65e0f2](https://github.com/blodytrav3l3r/Oferty_PV/commit/d65e0f271cb225f304509ab4f1a3dff651a8a3d5))

## [1.30.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.29.5...v1.30.0) (2026-09-26)

### Features

- **api:** idempotencja claimow numerow ([492fe72](https://github.com/blodytrav3l3r/Oferty_PV/commit/492fe729683f82ccd2ff35d4286b324d4b724f9e))
- **audit:** census martwej tabeli pozycji studni ([2121402](https://github.com/blodytrav3l3r/Oferty_PV/commit/2121402ece27dafe8ed305419876d4bd35a8908e))

### Bug Fixes

- **api:** egzekucja ttl replay idempotencji ([8967f86](https://github.com/blodytrav3l3r/Oferty_PV/commit/8967f863b830de6d865826846696f70fa8b659d7))
- **api:** kontrakt dto o pola z prod-danych ([232f8be](https://github.com/blodytrav3l3r/Oferty_PV/commit/232f8be2995c8ba98a41f2437ebf20201f8a31fb))
- **api:** liczniki ofert w liscie mieszanej rury+studnie ([68f3dbb](https://github.com/blodytrav3l3r/Oferty_PV/commit/68f3dbbb146ade482162926fd79bc954badf20c4))
- **api:** limit udostepnien atomowo w transakcji ([b1592cf](https://github.com/blodytrav3l3r/Oferty_PV/commit/b1592cfda272ad69b0c0dcd4125802018e340e7d))
- **audit:** clamp limitu i fail-safe pustego gate ([ffac286](https://github.com/blodytrav3l3r/Oferty_PV/commit/ffac2860132bef14e639530a9c389ede5005a444))
- **offers:** zerowe liczniki pozycji na liscie kartoteki ([d8010c0](https://github.com/blodytrav3l3r/Oferty_PV/commit/d8010c0e606baeb746c71b4b64cbd087a348acc4))
- **security:** cookie-first przed x-auth-token ([45a29fe](https://github.com/blodytrav3l3r/Oferty_PV/commit/45a29fe120344b4d74c3e38c267d717f4f47b73c))
- **security:** guard odczytu w statusie locka ([3fe64bc](https://github.com/blodytrav3l3r/Oferty_PV/commit/3fe64bc063c7dbe6d7cc80e53d2fa1b825dd0ce2))
- **security:** limiter i limit body dla csp-report ([b786419](https://github.com/blodytrav3l3r/Oferty_PV/commit/b7864197d62b5011b338f35f89cf6883b303474c))
- **security:** login bez tokenu w body ([865206d](https://github.com/blodytrav3l3r/Oferty_PV/commit/865206dd5438178795c8a5960fd6eb364ca949e3))
- **security:** sunset naglowka x-auth-token ([8c5cbe1](https://github.com/blodytrav3l3r/Oferty_PV/commit/8c5cbe1357f9a9257a45a8474a54b5bf47020c75))
- **settings:** allowlista kluczy w get po kluczu ([41acd8f](https://github.com/blodytrav3l3r/Oferty_PV/commit/41acd8fa1885f7e42b482bdaffc7b82750c33848))
- **studnie:** jednoklikowy quick-edit przejść w zleceniach ([3d83b11](https://github.com/blodytrav3l3r/Oferty_PV/commit/3d83b112144035cad69cc06541052d7a2f135847))
- **studnie:** null formuly do nan w quick-edit ([d5c4e53](https://github.com/blodytrav3l3r/Oferty_PV/commit/d5c4e53af505b6fe39b91bf26fdd67be6be793e7))
- **studnie:** odrzucanie blednego kata i usuniecie martwego step ([4f453fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/4f453fadd3c368645302038754c393b3a5b01149))
- **studnie:** stabilny fokus i selekcja tekstu w quick-edit ([c692b01](https://github.com/blodytrav3l3r/Oferty_PV/commit/c692b01ee46be3c334002804396467720dea3e9c))
- **studnie:** usuniecie martwej galezi light w refreszu modala ([99bb25d](https://github.com/blodytrav3l3r/Oferty_PV/commit/99bb25d54cb4039f163eefaad8c793bab65beeef))
- **ui:** guardy null-dom w clientmanager ([b81789f](https://github.com/blodytrav3l3r/Oferty_PV/commit/b81789f09b8d7313c1badbbd02583d5c3f6b40eb))
- **ui:** odblokowanie przycisku po bledzie klienta ([ad167f3](https://github.com/blodytrav3l3r/Oferty_PV/commit/ad167f3992750a5452ccb1891bf30d9c91f188c9))

### [1.29.5](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.29.4...v1.29.5) (2026-09-25)

### Bug Fixes

- **rury:** szare powierzchnie popupa transportu w light ([7cb4b96](https://github.com/blodytrav3l3r/Oferty_PV/commit/7cb4b965f2564788871dac53e0312ce3a978d3c2))
- **studnie:** drugi klik pomaga zamiast szkodzic przy wolnym rebuildzie ([d41fa25](https://github.com/blodytrav3l3r/Oferty_PV/commit/d41fa25aeb606fb24c7a547207c19e84a9c7e795))
- **studnie:** jeden klik edycji przejsc w zleceniu ([c7e6ac8](https://github.com/blodytrav3l3r/Oferty_PV/commit/c7e6ac856da20b6d3934471299b2e8f44f466f73))
- **studnie:** jeden rebuild i brak re-save przy przelaczaniu pol ([34f869b](https://github.com/blodytrav3l3r/Oferty_PV/commit/34f869b70a35e3e90168cbb4bcc84784af658352))
- **studnie:** kontrast kafelkow parametrow w motywie light ([9bd49fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/9bd49fa57a05923a5de532a4595204476087903a))
- **studnie:** kontrast kafli rabatow w motywie light ([36560a1](https://github.com/blodytrav3l3r/Oferty_PV/commit/36560a1b68f0954550eb615f6422ffa584a7fab2))
- **studnie:** ksztalt kafli widocznosci przejsc jak kafelki dn ([fb08ef9](https://github.com/blodytrav3l3r/Oferty_PV/commit/fb08ef9ecc610486582491d5f17b453c0b160148))
- **studnie:** popup transportu na wzor popupa z rur ([0546668](https://github.com/blodytrav3l3r/Oferty_PV/commit/054666899204e08e12786d565f13bb76b4e5c4c4))
- **studnie:** re-resolve indeksu przejscia po re-sorcie ([478b0bd](https://github.com/blodytrav3l3r/Oferty_PV/commit/478b0bd6f33021fe2e308c0b0b85106eabd3cc58))
- **studnie:** sync wersji pz po zapisie likwiduje falszywy 409 ([3c200cd](https://github.com/blodytrav3l3r/Oferty_PV/commit/3c200cd73d01b63a075c4cba9f36184ca3fe7ce0))
- **studnie:** tdz buildinput na sciezce pending quick-edit ([22b1ed2](https://github.com/blodytrav3l3r/Oferty_PV/commit/22b1ed20e02ac4692d0dc731608b4d112dea8f31))

### [1.29.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.29.3...v1.29.4) (2026-09-24)

### Features

- **rury:** pamiec zwiniecia kalkulacji transportu ([affe738](https://github.com/blodytrav3l3r/Oferty_PV/commit/affe738d48b7f30116e27c7f526eea4d6315800b))
- **studnie:** pamiec zwiniec zlecenia i konfiguratora oraz marquee ([736ce1f](https://github.com/blodytrav3l3r/Oferty_PV/commit/736ce1f9f21d8960b19b3bf136000a18f63a71fb))
- **ui:** ssot persystencji zwiniec sekcji per-user ([0b4f14a](https://github.com/blodytrav3l3r/Oferty_PV/commit/0b4f14a76d63973f8894593ba90ba6da30f326ca))

### Bug Fixes

- **orders:** liczniki kartoteki ze źródeł ssot ([a592bc3](https://github.com/blodytrav3l3r/Oferty_PV/commit/a592bc39e458bc16e24304c39d8a005189eefbb1))
- **orders:** merge bloba pz w put/post zamiast nadpisania ([11e8f35](https://github.com/blodytrav3l3r/Oferty_PV/commit/11e8f35471c3976796ec7c1417aafa1636e8aef3))
- **studnie:** backdrop light i pelna wysokosc zlecen ([aa55f58](https://github.com/blodytrav3l3r/Oferty_PV/commit/aa55f58c09901f9890b615be53f6155641237d29))
- **studnie:** kolory excel i konfiguratora ([9448ea1](https://github.com/blodytrav3l3r/Oferty_PV/commit/9448ea110ebd653127699a62c08cc3b202f309c3))
- **studnie:** nav w no-buttons po wejsciu w edycje ([9045d69](https://github.com/blodytrav3l3r/Oferty_PV/commit/9045d697a354cd33b34f4c8d2de8ce28d0686409))
- **studnie:** tylko aktywne dn w kolorze ([ac6a080](https://github.com/blodytrav3l3r/Oferty_PV/commit/ac6a080c307d50a68772449b6572f7912b2b5e4d))
- **studnie:** zwijany pasek oferty i widocznosc kafli ([d93461a](https://github.com/blodytrav3l3r/Oferty_PV/commit/d93461acc37a3847885cbf1ebb860f6d188975b3))
- **ui:** zwijany pasek oferty i stabilna kartoteka ([5404caa](https://github.com/blodytrav3l3r/Oferty_PV/commit/5404caaadd85eef484491470eca9117d4d463326))

### [1.29.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.29.2...v1.29.3) (2026-09-24)

### [1.29.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.29.1...v1.29.2) (2026-09-24)

### Features

- **studnie:** pelne kolory kafli konfiguracji ([309015c](https://github.com/blodytrav3l3r/Oferty_PV/commit/309015c1fb5ac7ff654c3b9d570b9bdab9d92d2c))
- **ui:** klasy zamiast inline styles p2 ([8273d88](https://github.com/blodytrav3l3r/Oferty_PV/commit/8273d88fe18b7503bff2afec704152cfb9910ea5))
- **ui:** klasy zamiast inline styles p3 ([6f06051](https://github.com/blodytrav3l3r/Oferty_PV/commit/6f06051f9214f09ffc457e027fa2a79fd3c4969d))

### Bug Fixes

- **security:** xss atrybutow i audyt frontendu ([58d2944](https://github.com/blodytrav3l3r/Oferty_PV/commit/58d29444f52ffbd34d8f8c84ad00f9e45bf87ddc))
- **studnie:** desync motywu kafli konfiguracji ([4bb0b7c](https://github.com/blodytrav3l3r/Oferty_PV/commit/4bb0b7c52716aade7865a946c3373fe2307281b6))
- **test:** polski komentarz w gate i18n ([6c58ecc](https://github.com/blodytrav3l3r/Oferty_PV/commit/6c58ecc5038029cb6ec9f65d943c8f391295563a))
- **ui:** domkniecie systemu tokenow dark/light ([f7188a4](https://github.com/blodytrav3l3r/Oferty_PV/commit/f7188a4b61ed80ef5a7abfd08385cda04bbb88f2))
- **ui:** jasny dolny pasek nawigacji w light ([74eed7c](https://github.com/blodytrav3l3r/Oferty_PV/commit/74eed7cec96b6dc31c32bc0e030b895ef22b6f28))
- **ui:** kontrakt ikon p6 - brakujace svg i skala rozmiarow ([1b204d8](https://github.com/blodytrav3l3r/Oferty_PV/commit/1b204d8526c7bf1c6e06ce728192257a9be140d5))
- **ui:** kontrast motywow light/dark i tokenizacja palety ([e842d1b](https://github.com/blodytrav3l3r/Oferty_PV/commit/e842d1b859d2f182fb3e83ead65a2c7097603ca5))
- **ui:** paczki p1 p4 i p5 - przyciski tabele modale ([9cc7923](https://github.com/blodytrav3l3r/Oferty_PV/commit/9cc7923941ab35f54061e4d10cc87b8c6e65e122))
- **ui:** paczki p2 p3 p7 p8 i problemy l1-l7 ([472f587](https://github.com/blodytrav3l3r/Oferty_PV/commit/472f58782e2b0242e742bcfdbe188ca240f605db))
- **ui:** ujednolicenie kolorow light/dark i ikon ([182e156](https://github.com/blodytrav3l3r/Oferty_PV/commit/182e1567010164c21ce9080189460557471dbc66)), closes [#0369a1](https://github.com/blodytrav3l3r/Oferty_PV/issues/0369a1)
- **ui:** widoczne kafelki opiekuna w light ([f593f25](https://github.com/blodytrav3l3r/Oferty_PV/commit/f593f25721b1da4bac498a599db5e39b3cf31e67))

### [1.29.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.29.0...v1.29.1) (2026-09-22)

### Features

- **deploy:** automatyczna weryfikacja pdf po deployu ([5b7685e](https://github.com/blodytrav3l3r/Oferty_PV/commit/5b7685ef251ba10050453a653b4d532a40ded913))
- **deploy:** restore i rollback przez sudo ([91f3eeb](https://github.com/blodytrav3l3r/Oferty_PV/commit/91f3eeba9a42fd5acbd723bb197ec545c6fdd523))

### Bug Fixes

- **deploy:** host-side ownership danych dockera ([55a85dd](https://github.com/blodytrav3l3r/Oferty_PV/commit/55a85dda0d4807455c7bfc71ae531ff9c1db0be2))
- **deploy:** linux start-or-restart pm2 z jawnego checku ([6df9ee8](https://github.com/blodytrav3l3r/Oferty_PV/commit/6df9ee8161480dbca0a27d2b52ce36d5749ea36f))
- **deploy:** resolve docker image id after compose build ([c080b1a](https://github.com/blodytrav3l3r/Oferty_PV/commit/c080b1a8a1fc8aac4572d439666d314c69033d29))
- **docker:** pdf w kontenerze (cache chromium, shm, flagi) ([583859c](https://github.com/blodytrav3l3r/Oferty_PV/commit/583859c3e280850157bdc7041157af843043ff86))
- **orders:** backup zawsze do data/backups (kontrakt sciezki) ([94a5536](https://github.com/blodytrav3l3r/Oferty_PV/commit/94a55369d5f50261192bde701a2a807ac00ddd11))

## [1.29.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.28.0...v1.29.0) (2026-09-22)

### Features

- **studnie:** hover i klik przejscia z podgladu do komorek excela ([974b02c](https://github.com/blodytrav3l3r/Oferty_PV/commit/974b02c0e82d788a224423d5e855f51786306572))
- **studnie:** hover przejscia z podgladu podswietla liste i excel ([8416efa](https://github.com/blodytrav3l3r/Oferty_PV/commit/8416efa9e22d28557b44a147161f2145ddbc7c87))
- **studnie:** kontrakt motywu excela na tokenach ([effa35c](https://github.com/blodytrav3l3r/Oferty_PV/commit/effa35c9114635667edaf02b8a90dadb454a85a9))
- **studnie:** tokeny --excel-row-* i przepiecie wierszy excela ([c3c0407](https://github.com/blodytrav3l3r/Oferty_PV/commit/c3c040720ce739bdc978ab24cd7234fbb00b0ffd))
- **ui:** guard generacji sync motywu ([0c80c3a](https://github.com/blodytrav3l3r/Oferty_PV/commit/0c80c3a4b906b1f13fa14d6054c4635045bc4e67))
- **ui:** motyw jasny-ciemny z zapisem w backendzie ([f0dcfde](https://github.com/blodytrav3l3r/Oferty_PV/commit/f0dcfdeef3ecc709ce9e16fa81c9937e0ab1ad10))
- **ui:** per-user bootstrap motywu i samodzielny init ([3e20b45](https://github.com/blodytrav3l3r/Oferty_PV/commit/3e20b4513ecd54bc2e6defb395a463090e1f4032))
- **ui:** widoczne logo i toggle w trybie jasnym ([3c8fa0b](https://github.com/blodytrav3l3r/Oferty_PV/commit/3c8fa0b1cab76e055128d177e55e7f7c1439808f))

### Bug Fixes

- **rury:** tytul zamowienia przed lancuchem renderu i czyste catch ([3e5db83](https://github.com/blodytrav3l3r/Oferty_PV/commit/3e5db831263450b758ed0d974a736b8eb260ac28))
- **security:** escape atrybutu title w dashboardach admin ([398a3d4](https://github.com/blodytrav3l3r/Oferty_PV/commit/398a3d44d16653210c7f5d4b382f9aefc516ad87))
- **security:** weryfikacja origin w sync motywu ([dd68ce1](https://github.com/blodytrav3l3r/Oferty_PV/commit/dd68ce16f3aad41ce33acdb854cdc5bd1d378847))
- **studnie:** hover przejscia widoczny w parzystych kolumnach ([554e594](https://github.com/blodytrav3l3r/Oferty_PV/commit/554e594de37cb5e1e2ac25ce8d1c45c76390c54f))
- **studnie:** komentarz css po polsku (i18n) ([ebd2804](https://github.com/blodytrav3l3r/Oferty_PV/commit/ebd280495b2e224fcb2fc89875f38442464138ca))
- **studnie:** odswiezanie listy przejsc w zleceniach po edycji ([9025adf](https://github.com/blodytrav3l3r/Oferty_PV/commit/9025adf61eef7ac345f9ffbcd682b2a24f22fbfc))
- **test:** forensics i stabilizacja e2e nazwy aplikacji ([ca803c3](https://github.com/blodytrav3l3r/Oferty_PV/commit/ca803c3b967910efb5cd915a9b7f9f0ae12e1703))
- **test:** stabilny spawn e2e nazwy aplikacji ([23a59af](https://github.com/blodytrav3l3r/Oferty_PV/commit/23a59af9eaef08656335948dc016bb56d53ac8c4))
- **ui:** --accent-strong w :root, usuniecie martwych tokenow ([8f2f9ca](https://github.com/blodytrav3l3r/Oferty_PV/commit/8f2f9ca7dd405ef3d2c2ff1a8aca5c8698ff03ce))
- **ui:** color-scheme light dla kontrolek zlecen ([fd2ad0b](https://github.com/blodytrav3l3r/Oferty_PV/commit/fd2ad0b9455498860c5d6d9cf921ed2511de56aa))
- **ui:** guard typu img w swapie logo ([fbbb6a4](https://github.com/blodytrav3l3r/Oferty_PV/commit/fbbb6a4798ecb015e5099131d7fb7465ddb2e737))
- **ui:** redirect spa zachowuje query (?order/?edit) ([46f9408](https://github.com/blodytrav3l3r/Oferty_PV/commit/46f9408f5fa832c63dacab2d40e374b761f1c0bb))

## [1.28.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.27.1...v1.28.0) (2026-09-20)

### Features

- **api:** ujednolicone nazwy plikow exportu be-fe ([c39cddb](https://github.com/blodytrav3l3r/Oferty_PV/commit/c39cddb3bfc18021e3d2efac9bfa59aeb4374f21))

### Bug Fixes

- **studnie:** stabilne id przejść i elemid w zleceniach ([9b30d58](https://github.com/blodytrav3l3r/Oferty_PV/commit/9b30d582a34ff7257f42514e0c95dc262116b909))

### [1.27.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.27.0...v1.27.1) (2026-09-20)

### Features

- **api:** dowolne litery kodow magazynow ([c77c17f](https://github.com/blodytrav3l3r/Oferty_PV/commit/c77c17f393d102a1acb896ee83673272fa641228))
- **api:** slownik kodow magazynow dennica nadbudowa ([2916678](https://github.com/blodytrav3l3r/Oferty_PV/commit/291667814589ca43d47b4ed340de4e540fb38b46))
- **orders:** licznik potwierdzonych wydruków zleceń i etykiet ([832c0ae](https://github.com/blodytrav3l3r/Oferty_PV/commit/832c0aef4d7b0eb560d13cc2912becb035d031ca))
- **studnie:** magazyn per element dennica nadbudowa ([c56d45c](https://github.com/blodytrav3l3r/Oferty_PV/commit/c56d45c86244cbf1fd789f39d711676da905054c))
- **studnie:** magazyn per wiersz w imporcie i eksporcie ([6de8dda](https://github.com/blodytrav3l3r/Oferty_PV/commit/6de8dda035291d9fda6019a97874d5db65eec9d1))
- **ui:** auto-detekcja typu dokumentu w import-export ([4c42ac5](https://github.com/blodytrav3l3r/Oferty_PV/commit/4c42ac560d3e4b1853c600043a8a1ed98f697907))
- **ui:** edytor kodow magazynow na pulpicie ([8874146](https://github.com/blodytrav3l3r/Oferty_PV/commit/8874146ae9e5cfad133b5b7754976267a646b1b3))
- **ui:** odpornosc zapisow na rozlaczenie z serwerem ([7fdff08](https://github.com/blodytrav3l3r/Oferty_PV/commit/7fdff08eddfeb952c8600c6839bcc94c69e12162))

### Bug Fixes

- **api:** format uuid w params i licznik observe dto ([3f4bc3e](https://github.com/blodytrav3l3r/Oferty_PV/commit/3f4bc3e7faa8eac7f0dd5e66913422b4ad78b357))
- **api:** logowanie cichych fallbackow ownership i flag ([aeb6f87](https://github.com/blodytrav3l3r/Oferty_PV/commit/aeb6f8762f09970fde6ed901c7d8a24bc9cf70b5))
- **api:** walidacja zod endpointow produkcji ([e412b5c](https://github.com/blodytrav3l3r/Oferty_PV/commit/e412b5ca98e13c19db0cd1cc3959f47fe9abd507))
- **api:** walidacja zod exportow, flag i numeracji ([abedabc](https://github.com/blodytrav3l3r/Oferty_PV/commit/abedabcdcd303bad03f8f138850ba2f7c00656a9))
- **clients:** preset dat ignorowany przy ofertach z zamówieniem ([1b57b6b](https://github.com/blodytrav3l3r/Oferty_PV/commit/1b57b6bfc4ccde7b2664af7a6f03bc9c4175bbb9))
- **offers:** lazy-load pozycji w eksporcie xlsx ([6f4d852](https://github.com/blodytrav3l3r/Oferty_PV/commit/6f4d85285f1da03606983dac990cf8e6447b6254))
- **offers:** logowanie korrupt offer.data ([1c2a2b8](https://github.com/blodytrav3l3r/Oferty_PV/commit/1c2a2b8cc94615b0d06e8bf495ee9ecaf67c0901))
- **orders:** widoczne zamówienia po zmianie filtra w kartotece ([b0d5aa9](https://github.com/blodytrav3l3r/Oferty_PV/commit/b0d5aa9949f770ab2357ad0e47d8b990e542172c))
- **rury:** diagnoza kontraktu window.api ([a57cb7a](https://github.com/blodytrav3l3r/Oferty_PV/commit/a57cb7a529e469defce986ce99651c4e6f18e5cd))
- **rury:** wiersz transportu w pdf i docx tylko dla osobnej pozycji ([be41a58](https://github.com/blodytrav3l3r/Oferty_PV/commit/be41a58c505d042f695267154407a5532dd13279))
- **security:** limiter loginu ip plus login i limit na mountach ([7f45859](https://github.com/blodytrav3l3r/Oferty_PV/commit/7f4585901cfb88b0df82fea01a14f169a4d2adae))
- **studnie:** escapowanie id zamowienia w banerze blokady ([c27ebc1](https://github.com/blodytrav3l3r/Oferty_PV/commit/c27ebc1fb0ebcc9b2ceb616eac6a8afb3f5a3b69))
- **studnie:** kolor cen transportu jak pozostalych cen w ofercie ([3f1f2af](https://github.com/blodytrav3l3r/Oferty_PV/commit/3f1f2af6ed52d90ecad1062ca6d612b7a41e4154))
- **studnie:** live rewalidacja kolizji geometrycznych ([e420858](https://github.com/blodytrav3l3r/Oferty_PV/commit/e420858161016e2a3b020edd279cbbc511860735))
- **studnie:** serwer ssot wersji i mutex zapisu zamowienia ([47352e3](https://github.com/blodytrav3l3r/Oferty_PV/commit/47352e37f8506626df646dfee5aaf650b4c98bea))
- **studnie:** sygnal odrzutu snapshotu undo ([6540f6e](https://github.com/blodytrav3l3r/Oferty_PV/commit/6540f6e5a0e4052aa59ded67c64e0fffbb4529c3))
- **studnie:** szczegóły zmian w modalu draftu i twarde normalizacje ([cbe491d](https://github.com/blodytrav3l3r/Oferty_PV/commit/cbe491d65448b98152463a929709ca01e38cb29a))
- **studnie:** ukrycie wiersza transportu przy cenie wliczonej w elementy ([f144346](https://github.com/blodytrav3l3r/Oferty_PV/commit/f144346303a94d1f60fa580c404428e98decbb86))
- **studnie:** wiersz transportu w porównaniu tylko dla osobnej pozycji ([5db05eb](https://github.com/blodytrav3l3r/Oferty_PV/commit/5db05eba313205c2a7064ca9d7e52cbff3b25003))
- **test:** flaga test:frontend i datownik licencji ([0923574](https://github.com/blodytrav3l3r/Oferty_PV/commit/09235743a11d1000df35c0d4dc79c31acf7b2063))
- **test:** hermetyczny snapshot w tescie catastrophic ([ad29caa](https://github.com/blodytrav3l3r/Oferty_PV/commit/ad29caa473f8aef048b56d7bde0a56e9def9cbe3))
- **test:** mock flagi ai-ml w telemetryaidashboard ([281c12e](https://github.com/blodytrav3l3r/Oferty_PV/commit/281c12edb9dfefbfbf823898b5f1f361e19a2807))
- **ui:** cleanup timerow polling ([19f73ec](https://github.com/blodytrav3l3r/Oferty_PV/commit/19f73ec219703f961901f299bc3a1670070bfaba))
- **ui:** estetyka karty kodow magazynow ([e6b8533](https://github.com/blodytrav3l3r/Oferty_PV/commit/e6b853398d1bd7e2b0126d7ebbd82ccd305a71c6))
- **ui:** widoczne bledy dashboardu ml ([4834cc9](https://github.com/blodytrav3l3r/Oferty_PV/commit/4834cc955e60314bf1c6e4fe269c8706a7373d4b))

## [1.27.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.26.1...v1.27.0) (2026-09-17)

### Features

- **offers:** transport jako osobna pozycja w rurach i studniach ([05630ea](https://github.com/blodytrav3l3r/Oferty_PV/commit/05630ea9780011f392106f36194e1d6a49e86e9a))

### Bug Fixes

- **studnie:** ghost-draft zamowienia po dodaniu do oferty ([5277fa7](https://github.com/blodytrav3l3r/Oferty_PV/commit/5277fa7f0b9e7671fa864ac295065a61da1f1101)), closes [#52](https://github.com/blodytrav3l3r/Oferty_PV/issues/52)

### [1.26.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.26.0...v1.26.1) (2026-09-16)

### Features

- **api:** p1.2 requestid w bledach i p1.3 limity json per-route ([83dcc55](https://github.com/blodytrav3l3r/Oferty_PV/commit/83dcc554394468670cac9ffd5b72afe0f489b371))
- **security:** hardening f0 i adr-011 modelu uprawnień ([b0ffbe7](https://github.com/blodytrav3l3r/Oferty_PV/commit/b0ffbe7807a086568dd9befe5319a4d04e441819))
- **studnie:** clamp rzędnej przejścia z centralnym powiadomieniem ([418b04e](https://github.com/blodytrav3l3r/Oferty_PV/commit/418b04e056c04b3eeee7c13e91c88b2775ef8a2d))
- **studnie:** e3 stale excel i raport pomiarow ([5b05994](https://github.com/blodytrav3l3r/Oferty_PV/commit/5b059941f49c506d89eac93d8c5be8801b7f2470))
- **studnie:** pakiet excel 10 quiet auto chain ([535872c](https://github.com/blodytrav3l3r/Oferty_PV/commit/535872c91904536a04abd09555eea4925348c653))
- **ui:** p1.1b draft autosave wedlug protokolu ([b84d142](https://github.com/blodytrav3l3r/Oferty_PV/commit/b84d142448e4cc5895120dca918f10838911d683))

### Bug Fixes

- **api:** p1.5 read-check przed acquire i swiezy status locka ([199ab48](https://github.com/blodytrav3l3r/Oferty_PV/commit/199ab4822b136a39f629d5dc8482320dded7a26b))
- **auth:** p1.4 cookie-first z audytem i decyzja ([71d1cf2](https://github.com/blodytrav3l3r/Oferty_PV/commit/71d1cf218b1feb7892b8cbcc61cda8104354f725))
- **orders:** osobne pole nr zamówienia w konfiguratorze i ofercie ([514ab7a](https://github.com/blodytrav3l3r/Oferty_PV/commit/514ab7add52120c0158bf2c5ac9a655549f1a752))
- **preco:** zwarty wygląd tabel cennika wkładek ([00f7176](https://github.com/blodytrav3l3r/Oferty_PV/commit/00f717600aea4e92af9c96ec69fd7dacf00523d1))
- **security:** domkniecie e1 p0.1-p0.6 z testami regresji ([5aad320](https://github.com/blodytrav3l3r/Oferty_PV/commit/5aad32090303ef75ab7610d8482fbae8f9b90699))
- **studnie:** copy po filtrze i 5 grup kolizji z gate k-03 ([360ca0f](https://github.com/blodytrav3l3r/Oferty_PV/commit/360ca0fe37b8d8cd1e41f57c256890456b425e2d))
- **studnie:** ghost-draft oferty po wejsciu mimo zapisanych zmian ([c143c9d](https://github.com/blodytrav3l3r/Oferty_PV/commit/c143c9d2003135200338309f8f7f8af37236dd81)), closes [#51](https://github.com/blodytrav3l3r/Oferty_PV/issues/51)
- **studnie:** p1.6 stale solvera i deterministyczne memo ([bcc9211](https://github.com/blodytrav3l3r/Oferty_PV/commit/bcc9211c9f721af383165a5e7f616c6b7eb19bdc))
- **ui:** kafelek ostatniej proby treningu jak reszta ([53eb2bf](https://github.com/blodytrav3l3r/Oferty_PV/commit/53eb2bf1b5cbb3448625a25c013cd6cdb2c410c5))

## [1.26.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.25.0...v1.26.0) (2026-09-13)

### Features

- **studnie:** f2 excel 1000+ hoist memo lazy-errors ([8672b82](https://github.com/blodytrav3l3r/Oferty_PV/commit/8672b82fe501c18ccf4b6258215259caa5b1279b))
- **studnie:** f2c lista spod modala odroczona ([1818bac](https://github.com/blodytrav3l3r/Oferty_PV/commit/1818bacb2f988585f767ea105756954be0b4e2a0))
- **studnie:** szybszy excel 1000+ i gates f1a ([69dfd0a](https://github.com/blodytrav3l3r/Oferty_PV/commit/69dfd0abff7ba89d779623b308096e65859999b7))
- **telemetry:** allowlista uzytkownikow zasilajacych trening ai ([083bd33](https://github.com/blodytrav3l3r/Oferty_PV/commit/083bd338e70413fa9a5c2c72962233c95c5ce82e))
- **telemetry:** bramka treningu ml i retencja historii runow ([cb6223b](https://github.com/blodytrav3l3r/Oferty_PV/commit/cb6223ba1a07fee6669834f45ef80534d4a7e0e8))
- **telemetry:** event well_deleted do pomiaru usuwanych sugestii ([4cb3497](https://github.com/blodytrav3l3r/Oferty_PV/commit/4cb349712b5eb2a87eded1c22aba15c918598a8a))
- **telemetry:** harness walidacji telemetrii ml na izolowanej db ([5cde312](https://github.com/blodytrav3l3r/Oferty_PV/commit/5cde312181900132a86d1d39c5996f982bc4d658))
- **telemetry:** status bramki treningu w dashboardzie ai ([02b378b](https://github.com/blodytrav3l3r/Oferty_PV/commit/02b378bff3b9bdb7537c547374c05dd398339188))
- **telemetry:** tryb zewnetrznego serwera w synth-harness ([6b7dec6](https://github.com/blodytrav3l3r/Oferty_PV/commit/6b7dec62cb2102b5fafc9c6c1101bd1bcc611548))

### Bug Fixes

- **api:** limiter odczytu statusu blokad i test 429 ([16a19f6](https://github.com/blodytrav3l3r/Oferty_PV/commit/16a19f64b1b95e3137d3cb33b38f2a399f9d58c4))
- **clients:** enforce ownership on full-replace sync ([80b10ec](https://github.com/blodytrav3l3r/Oferty_PV/commit/80b10ecca86a728fae06353ab4020f4d86370d76))
- **offers:** atomowy duplicate oferty rur w jednej transakcji ([129b2fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/129b2fa4ad29674523a1f8f41f85da5af42d77f6))
- **orders:** version w sciezkach patch przeciw lost-update ([e7170c6](https://github.com/blodytrav3l3r/Oferty_PV/commit/e7170c68f15376fcaba67181e009359e0f7ab8df))
- **orders:** zapis zmiany opiekuna i wip blokad edycji ([503c599](https://github.com/blodytrav3l3r/Oferty_PV/commit/503c59951bc1157d037d3ec6340201c3d53ce7a9))
- **rury:** pasek oferty tylko w zakladce oferta ([afc167b](https://github.com/blodytrav3l3r/Oferty_PV/commit/afc167bc5ecfb54e173738abe6032f0c5466468b))
- **rury:** zapis kosztow transportu i zabezpieczenia w ofertach ([e92922d](https://github.com/blodytrav3l3r/Oferty_PV/commit/e92922d3750f77a8a9c51611f231460289891117))
- **seed:** sync seed studnie z cennikiem live i regeneracja goldenow ([14d4b76](https://github.com/blodytrav3l3r/Oferty_PV/commit/14d4b764b2eebe46c827343de9afb2303998562a))
- **studnie:** krag kdz dn1500 h250 widoczny przy nadbudowie betonowej ([1fd796e](https://github.com/blodytrav3l3r/Oferty_PV/commit/1fd796efcfef374d530d2de66ceb1be7b33a7c4d))
- **studnie:** odswiezanie bledow konfiguracji w excelu per wiersz ([f220aa2](https://github.com/blodytrav3l3r/Oferty_PV/commit/f220aa2ea2b2b62a7ad1f2c5c99adee10322bd60))
- **studnie:** osobny resize podkolumn przejsc w excelu ([0882c31](https://github.com/blodytrav3l3r/Oferty_PV/commit/0882c317b498061a569b79be2a5b5a50004f55ac))
- **studnie:** podgląd za wierszem excela i fokus przy swapie ot ([4b63c33](https://github.com/blodytrav3l3r/Oferty_PV/commit/4b63c337985f738c0fd1dc09401cd3ef4f325ec3))
- **studnie:** przejscia na laczeniach kregow (ot, jointy, excel) ([4241075](https://github.com/blodytrav3l3r/Oferty_PV/commit/4241075647b687ba0ba65cda4fae4bb073acbd14))
- **studnie:** sync kineta do spocznik w kolumnie excel ([f7afac1](https://github.com/blodytrav3l3r/Oferty_PV/commit/f7afac163da6396f88bcf9e4e0461325e807bd9e))
- **telemetry:** enforce ownership for reward rejects ([2b9f9fe](https://github.com/blodytrav3l3r/Oferty_PV/commit/2b9f9fee7743c09f933bf51e7b7fe6d93b355c00))
- **test:** izolacja allowlisty w telemetryroutes ([cb70bcf](https://github.com/blodytrav3l3r/Oferty_PV/commit/cb70bcf01ce3b32c6408a1d64cd2fcd1dfeeb268))
- **ui:** modal blokady dokumentu do wzorca modalcore ([8590bb1](https://github.com/blodytrav3l3r/Oferty_PV/commit/8590bb1fd5eb805ee5f572b7766d4e3e1c4508de))
- **ui:** scroll i limit 3 linii listy numerow do odzysku ([7ac0faa](https://github.com/blodytrav3l3r/Oferty_PV/commit/7ac0faabb13ae55a929a61488d203b1c55808de8))

## [1.25.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.24.0...v1.25.0) (2026-09-09)

### Features

- **api:** klucz idempotencji dla post ([0515f1b](https://github.com/blodytrav3l3r/Oferty_PV/commit/0515f1b4f2d5d0185f6268c4475264eb3cff0840))
- **api:** kolejka generowania pdf z limitem ([929e92d](https://github.com/blodytrav3l3r/Oferty_PV/commit/929e92d4cdd40de6d1c68a24a5e37fb6f8ee0fdf))
- **api:** mapowanie bledow prisma na 404 i 409 ([eb7f050](https://github.com/blodytrav3l3r/Oferty_PV/commit/eb7f050ad331682234b2fd051032a8af837f89d3))
- **api:** metryki in-process i endpoint ([afb5110](https://github.com/blodytrav3l3r/Oferty_PV/commit/afb5110d38a538a67a85ecf64332b12451d907cf))
- **api:** status i przebudowa indeksu fts ([76bae9c](https://github.com/blodytrav3l3r/Oferty_PV/commit/76bae9ccebc5e0cf353ddda7e96a0d192aeb9e93))
- **auth:** guard usuwania usera z dokumentami ([48c89e2](https://github.com/blodytrav3l3r/Oferty_PV/commit/48c89e24d780e198f650e2cf05d9175fe2078503))
- **auth:** uniewaznianie sesji po zmianie hasla ([d6ee4fe](https://github.com/blodytrav3l3r/Oferty_PV/commit/d6ee4fe9d6b551df75af9c7fb91cfe95c05ccdf2))
- **orders:** atomowa numeracja produkcji w transakcji ([6f14f04](https://github.com/blodytrav3l3r/Oferty_PV/commit/6f14f04a2445f3370558fc059c060c8399032f2d))
- **orders:** atomowy batch put produkcji ([8edcb34](https://github.com/blodytrav3l3r/Oferty_PV/commit/8edcb3452f9a0be43f0242427e795756826a8136))
- **orders:** licznik wersji przeciw cichej utracie ([13cb7fe](https://github.com/blodytrav3l3r/Oferty_PV/commit/13cb7fea34c4c3b7a1ca731091eb6e5544ca2c51))
- **orders:** transakcyjne kasowanie z guardami ([9e88017](https://github.com/blodytrav3l3r/Oferty_PV/commit/9e88017f855fa92585f3ac3a79867b037a8699d3))
- **orders:** unikalny numer produkcyjny user+number ([5b29a47](https://github.com/blodytrav3l3r/Oferty_PV/commit/5b29a4737b9e687765c5e487d5a7ed13bd7b9c11))
- **orders:** wersje optymistyczne zamowien i ofert ([fffb83e](https://github.com/blodytrav3l3r/Oferty_PV/commit/fffb83e7224756fc5e80c3abdeecd423dc4ccca0))
- **prisma:** klucze obce i straznicy usuwania ([1c7bf55](https://github.com/blodytrav3l3r/Oferty_PV/commit/1c7bf55ac1d9bf957a51b73c510ede7768e57184))
- **security:** kontrola spojnosci danych ([631ef45](https://github.com/blodytrav3l3r/Oferty_PV/commit/631ef456949e5d11e8bfd3d7a2a9eed4cf334305))
- **security:** sha256 backupow i kill-test ([4a355a2](https://github.com/blodytrav3l3r/Oferty_PV/commit/4a355a260c2b7cfd5f04bcf677a2005229c84f19))
- **studnie:** auto-przeliczanie i podswietlenie dn stycznej w popupie ([14d2e26](https://github.com/blodytrav3l3r/Oferty_PV/commit/14d2e26543a9b0f09f58bd7f738077b988e15b86))
- **studnie:** grupowanie kolumn przejsc w excel ([d0beed6](https://github.com/blodytrav3l3r/Oferty_PV/commit/d0beed6a0de38cf476dadcad0d3d321ab11fbec8))
- **studnie:** kolory naglowkow i tinty kolumn excel ([70cec25](https://github.com/blodytrav3l3r/Oferty_PV/commit/70cec251dfd63c864ea689fe93b95ae3203eb92c))
- **studnie:** komplet odciazajacy z dylatacja 5cm ([fb331f9](https://github.com/blodytrav3l3r/Oferty_PV/commit/fb331f947195374658a2c0708723149517bdefb6))
- **studnie:** mrozenie preco i normalizacja przed snapshotem ([0caca76](https://github.com/blodytrav3l3r/Oferty_PV/commit/0caca76e893108826a699a5b71cf034356211562))
- **studnie:** podniesienie przejscia przy etykiecie dn ([6af7abf](https://github.com/blodytrav3l3r/Oferty_PV/commit/6af7abff97731a542dabe2a1f4c3b635c63627b0))
- **studnie:** porownanie zamowienia po id i wspolna cena ([7ce5cfa](https://github.com/blodytrav3l3r/Oferty_PV/commit/7ce5cfaf245c9743656b5ab32a4bda1903923065))
- **studnie:** rozroznienie configchanged i pricechanged ([ef32fe2](https://github.com/blodytrav3l3r/Oferty_PV/commit/ef32fe25a8965d0a6a5fcfd582bbd2ef02b4a015))

### Bug Fixes

- **api:** search ofert przestal zwracac 500 ([b5e10ec](https://github.com/blodytrav3l3r/Oferty_PV/commit/b5e10ec2eb581b53c94fd68740560d60f7ec1e68))
- **studnie:** brak dublowania listenerow excel virtual ([41ee1cb](https://github.com/blodytrav3l3r/Oferty_PV/commit/41ee1cbcad9aa631253e8edc99d45d6841aa62fd))
- **studnie:** escape label w bulk progress ([c3829c9](https://github.com/blodytrav3l3r/Oferty_PV/commit/c3829c9e4742c34ca7b07e39904686a955c240fb))
- **studnie:** overlap dennicy -100 tylko nad typem z kielichem ([4d1fd65](https://github.com/blodytrav3l3r/Oferty_PV/commit/4d1fd65e5efa26f502aa8839241b11279025abc4))
- **studnie:** para odciazajaca w excelu i offset wlaza ([85da20e](https://github.com/blodytrav3l3r/Oferty_PV/commit/85da20e8f37626898885ba5353d3e08cf74f653f)), closes [#47](https://github.com/blodytrav3l3r/Oferty_PV/issues/47)
- **studnie:** pierscien 0 i dylatacja 50 w wysokosci kompletu ([e1cf84f](https://github.com/blodytrav3l3r/Oferty_PV/commit/e1cf84f932d117b083ef302e589af901c768ec59))
- **studnie:** podsumowanie oferty bez rozjeżdżania ([6c7462a](https://github.com/blodytrav3l3r/Oferty_PV/commit/6c7462ab076c5049158ece12c6dd47d64656462c))
- **studnie:** psia buda zaniżała dobór wysokości o 100mm ([cd12150](https://github.com/blodytrav3l3r/Oferty_PV/commit/cd1215061cb8018fd55d3fc176037831df894c25))
- **studnie:** rabaty przejsc wg hosta i klasowe bez fallbacku do bazy ([69c853f](https://github.com/blodytrav3l3r/Oferty_PV/commit/69c853f9275ec677bfc4dcd41937f30b72c7ff89))
- **studnie:** spójne jednostki i odsunięcie linii wymiarowych ([216dd01](https://github.com/blodytrav3l3r/Oferty_PV/commit/216dd0124d3e11f4b4171a6896d228c162f0ad2b))
- **studnie:** transport nie flaguje studni jako zmienionych ([547345e](https://github.com/blodytrav3l3r/Oferty_PV/commit/547345e1adfb749efdffb628e1d36f4e990595e2))
- **studnie:** uszczelki cale przy tworzeniu zamowienia ([5592e36](https://github.com/blodytrav3l3r/Oferty_PV/commit/5592e362af7e8b168e493b8c84d0e1c5ccb07aed))
- **studnie:** wiersz razem widoczny znad fixed stopki ([19722d3](https://github.com/blodytrav3l3r/Oferty_PV/commit/19722d37dd937f647713d8199415377175966b7b))
- **studnie:** zamrozony transport w zamowieniu i stabilny hash ([afbafaf](https://github.com/blodytrav3l3r/Oferty_PV/commit/afbafaf6b727bfaabc6ca14a946def258f712e3c))
- **studnie:** zmiana uszczelki rusza tylko uszczelki ([12b74f5](https://github.com/blodytrav3l3r/Oferty_PV/commit/12b74f5b3258840ba90f1388b23a870c5f7cad84))
- **ui:** odblokowanie scrolla ignoruje ukryte overlaye ([733f0f0](https://github.com/blodytrav3l3r/Oferty_PV/commit/733f0f0fa00a408b9223239ee3a8aaf802897683))
- **ui:** ujednolicenie tła do --bg-primary ([75b3f9e](https://github.com/blodytrav3l3r/Oferty_PV/commit/75b3f9e63ad4d8f2bf5c5b28680991fee326f8c9))

## [1.24.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.23.0...v1.24.0) (2026-09-06)

### Features

- **orders:** hurtowe generowanie zlecen batch ([fa0c9f0](https://github.com/blodytrav3l3r/Oferty_PV/commit/fa0c9f05425bbc521fd1ed71ca219730e5af7868))
- **studnie:** shift-range i globalny toggle checkboxow ([cc565ca](https://github.com/blodytrav3l3r/Oferty_PV/commit/cc565ca02a58acb49d85c478b4cb1da489f8852c))
- **studnie:** shift+klik na wiersz zaznacza zakres wierszy ([e20f2ac](https://github.com/blodytrav3l3r/Oferty_PV/commit/e20f2ac4d36688c7417ffbbe57f806fddff3df61))
- **studnie:** single-order save z optimistic concurrency ([3a83a0a](https://github.com/blodytrav3l3r/Oferty_PV/commit/3a83a0a99b2dbcd039a23020df77130490903c07))
- **studnie:** slim audit zamowien i guardy pz ([b566140](https://github.com/blodytrav3l3r/Oferty_PV/commit/b566140a52c19d1c08a28dc788ccc48985f69c39))
- **studnie:** slim snapshot zamowien z confighash ([bc8d446](https://github.com/blodytrav3l3r/Oferty_PV/commit/bc8d446c9508cfbfb9697545996222b85c2e9155))
- **studnie:** weryfikacja wklejeń z wyborem średnic ([6ced6a4](https://github.com/blodytrav3l3r/Oferty_PV/commit/6ced6a42e074586547094db4b353026a6c1d144b))
- **studnie:** wirtualizacja excel i testy parity ([b6f088d](https://github.com/blodytrav3l3r/Oferty_PV/commit/b6f088d3a57ee0f485fca7f0c364988cab322f24))
- **telemetry:** kill-switch ai/ml i nieblokujący ranking ([5e76877](https://github.com/blodytrav3l3r/Oferty_PV/commit/5e7687796c9f3e85dd5ce54ff531246f994feaff))

### Bug Fixes

- **offers:** kartoteka bez spinnera w tle i auto-refresh co 60 s ([629c5eb](https://github.com/blodytrav3l3r/Oferty_PV/commit/629c5eb0b72f515b25a36a71ac6522beaf3ae99d))
- **studnie:** checkbox nie zaznacza komorek i grupowy toggle z komorek ([894bccc](https://github.com/blodytrav3l3r/Oferty_PV/commit/894bcccbb7dcb657c9c048c352912545fdf54ec1))
- **studnie:** dopasowanie szerokosci ikon w excel toolbarze do tekstu ([3be4632](https://github.com/blodytrav3l3r/Oferty_PV/commit/3be46322d6e8ed1006deb8fb3c0b9b4d4e573edf))
- **studnie:** dto allowlist zamowien i telemetry payloadu ([019fe01](https://github.com/blodytrav3l3r/Oferty_PV/commit/019fe0125a0c6ba47b26c66e5e702f53b55b1f14))
- **studnie:** nawigacja strzalkami co komorke w excel virtual ([f28e7a2](https://github.com/blodytrav3l3r/Oferty_PV/commit/f28e7a2cd2d8e27804d4d035ad5b566d84290643))
- **studnie:** obsluga shift+click na dowolna komorke wiersza ([4a19079](https://github.com/blodytrav3l3r/Oferty_PV/commit/4a1907981424e110e602c63ce269fd03e27f0f33))
- **studnie:** rabat zamówienia live i zapis tylko przez zastosuj ([aed61a4](https://github.com/blodytrav3l3r/Oferty_PV/commit/aed61a40b48f108d88d4c281231ccac14d181809))
- **studnie:** zabezpieczenie wklejania duzych zakresow w excelu ([76858a5](https://github.com/blodytrav3l3r/Oferty_PV/commit/76858a59da5229109a15030a2c7748aa81e941fd))
- **telemetry:** batch reward zamiast 2918 requestow ([33556eb](https://github.com/blodytrav3l3r/Oferty_PV/commit/33556eb0cb5e9af1856bcb26b314162197535dc1))
- **ui:** przenies wyczysc filtry obok odswiez w zleceniach ([70df67e](https://github.com/blodytrav3l3r/Oferty_PV/commit/70df67edf87bfcbc94facdb0c05b04d060c7cba6))

## [1.23.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.22.2...v1.23.0) (2026-09-02)

### Bug Fixes

- **studnie:** płynna nawigacja strzałkami w excel virtual ([9a8d81a](https://github.com/blodytrav3l3r/Oferty_PV/commit/9a8d81aa2800fc6b5c58a9674cf74c3bec4ab6a4))
- **ui:** blokada zmiany wartości number scrolem myszki ([943885c](https://github.com/blodytrav3l3r/Oferty_PV/commit/943885c679dfc37c3a988649df6929599e8b75b6))

### [1.22.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.22.1...v1.22.2) (2026-09-02)

### Bug Fixes

- **ci:** poprawka kodowania pre-push ([0f54262](https://github.com/blodytrav3l3r/Oferty_PV/commit/0f54262adde9b1658b1afc6e4d8237edf7b99644))
- **ci:** uzyj npm run test:git-safety w pre-push ([b638da2](https://github.com/blodytrav3l3r/Oferty_PV/commit/b638da2753ae7b326ccfc0fa9c0559c43cd137d2))
- **git-safety:** poprawka skladni snapshot.mjs ([4fe7729](https://github.com/blodytrav3l3r/Oferty_PV/commit/4fe772932444fcaf32c47a9dd32c09a60206a45c))
- **prisma:** baseline zgodna z schema po totalprice ([3a1238e](https://github.com/blodytrav3l3r/Oferty_PV/commit/3a1238ea925d4ade1b610dae7b511f053f5efd5c))
- **studnie:** map stale i precedence ([8b9f1c6](https://github.com/blodytrav3l3r/Oferty_PV/commit/8b9f1c6d6056c853321718ef73a5713490c4ad03))
- **test:** isolate git-safety tests from parallel index access ([711ba72](https://github.com/blodytrav3l3r/Oferty_PV/commit/711ba722afdb81636954ca074f425805441fd789))
- **test:** obsluga tar fallback dla windows ([541ff9f](https://github.com/blodytrav3l3r/Oferty_PV/commit/541ff9f71a0c709f427e9c6f5da8d46b273f16e1))
- **test:** obsluga transakcji w mockach rury ([15af8c6](https://github.com/blodytrav3l3r/Oferty_PV/commit/15af8c68e96504c7459828b827ee4ed96b59e6ef))
- **test:** trwaly fallback bez tar dla windows ([210f84c](https://github.com/blodytrav3l3r/Oferty_PV/commit/210f84c03173521af60ffdf6d164ee3af6356d91))

### [1.22.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.22.0...v1.22.1) (2026-09-01)

## [1.22.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.21.0...v1.22.0) (2026-08-31)

### Features

- **prisma:** wellcount dla lekkich list ofert studni ([f87c70d](https://github.com/blodytrav3l3r/Oferty_PV/commit/f87c70d83c8b7a0f1a863367cadf12ee71168c9f))
- **studnie:** architektura 10k — virtual i lekka lista ([58c838f](https://github.com/blodytrav3l3r/Oferty_PV/commit/58c838f247c0aeb05be16972b381b21789cc8b6b))
- **studnie:** b+ patch undo dla 10k — cell-edit i batch ([4971f16](https://github.com/blodytrav3l3r/Oferty_PV/commit/4971f160097c866fa915891a9a7ff6cdea243f1c))

### Bug Fixes

- **studnie:** p0-b/c double render i limit 25mb ([0e6f9b1](https://github.com/blodytrav3l3r/Oferty_PV/commit/0e6f9b197736e7feae36049190767d6605a29a67))
- **test:** poprawka mocka totalprice dla lekkiej listy ([fc431e9](https://github.com/blodytrav3l3r/Oferty_PV/commit/fc431e9acd05f9325b5ffdc9827e37d3945df8dc))

## [1.21.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.20.1...v1.21.0) (2026-08-31)

### Features

- **studnie:** merge virtual viewport excel 10k ([678b515](https://github.com/blodytrav3l3r/Oferty_PV/commit/678b5154b4040a09f0f75f69ad64b3b03c357c7c))
- **studnie:** virtual viewport excel 10k spacer ([c7955ca](https://github.com/blodytrav3l3r/Oferty_PV/commit/c7955ca605153ce22dde7df24f301ad1b7ad4374))

### Bug Fixes

- **studnie:** 7 kolumn sticky zawsze widoczne w excelu ([97b1660](https://github.com/blodytrav3l3r/Oferty_PV/commit/97b1660998bafcdb38837e8eb26d537967f50866))
- **studnie:** dalsze zawęzenie kolumn excel do nagłówków ([68e0da1](https://github.com/blodytrav3l3r/Oferty_PV/commit/68e0da1944becac61b1a8911be56abafe66dc6ce))
- **studnie:** poprawa szerokosci kolumn excel po fixed layout ([1a63ee3](https://github.com/blodytrav3l3r/Oferty_PV/commit/1a63ee35890ad482acb240d9577e9705c860de10))
- **studnie:** przywrócenie wyglądu excela do 14c6d09 ([7864448](https://github.com/blodytrav3l3r/Oferty_PV/commit/78644487709b8135b25c15ba74a51955df5fab32))
- **studnie:** stabilne szerokości 7 sticky kolumn excel ([b1c0616](https://github.com/blodytrav3l3r/Oferty_PV/commit/b1c06161e27cac4fe71ea1e03d510680a6bacd4b))
- **studnie:** virtual lp i selekcja viewport ([2495a49](https://github.com/blodytrav3l3r/Oferty_PV/commit/2495a49ce86edc05e212d17e181e16dace8d5204))
- **studnie:** virtual model-driven copy i ctrl+a range ([e872296](https://github.com/blodytrav3l3r/Oferty_PV/commit/e8722964e62fc317c2744b6f4cf2803d38c3dcf5))
- **studnie:** zawęzenie kolumn excel i wyśrodkowanie ([2b0f69e](https://github.com/blodytrav3l3r/Oferty_PV/commit/2b0f69e45f4bc0a7ee71352bc0e178c3e6406571))

### [1.20.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.20.0...v1.20.1) (2026-08-31)

### Bug Fixes

- **docker:** ujednolicenie busy_timeout i skrypty audytu rozlaczen ([7693d79](https://github.com/blodytrav3l3r/Oferty_PV/commit/7693d793447f1b10ee98fc4c8199c6a942e883d4))
- **studnie:** blokada mutacji przejsc w excelu ([78bd788](https://github.com/blodytrav3l3r/Oferty_PV/commit/78bd7889ded487ac919b332e1bc68cf7f5305a18))
- **studnie:** naprawa typecheck w excelcopypaste ([c3a4a97](https://github.com/blodytrav3l3r/Oferty_PV/commit/c3a4a9722f79cbfcd93c3c79aea55766db03aede))
- **studnie:** phantom przejscie po wklejaniu pustych pol w excelu ([a995feb](https://github.com/blodytrav3l3r/Oferty_PV/commit/a995feb2757e42e596fc38357e21f572bd0947f5))

## [1.20.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.19.6...v1.20.0) (2026-08-30)

### Features

- **clients:** wspólna baza klientów widoczna dla wszystkich ról ([9200cbf](https://github.com/blodytrav3l3r/Oferty_PV/commit/9200cbf40d654e6357b8d795a91675c7aa64fbf4))
- **deploy:** watchdog windows + health live/ready (p0/p1) ([45befb4](https://github.com/blodytrav3l3r/Oferty_PV/commit/45befb4ef20e3514ed7c733c28642e3f9ad37f8c))
- **offers:** udostępnianie ofert i zamówień między użytkownikami ([2689ea7](https://github.com/blodytrav3l3r/Oferty_PV/commit/2689ea7d5601891dcd473beefe69dc9d53b68e06))
- **orders:** filtry nr zlecenia i zamówienia w kartotece zleceń ([64590fd](https://github.com/blodytrav3l3r/Oferty_PV/commit/64590fd95ec2112b6e8a9d53abfce97e31328e09))
- **security:** sentry bounded flush for fatal crash (p2) ([6ec67f9](https://github.com/blodytrav3l3r/Oferty_PV/commit/6ec67f90e4a62fb84db41b2a7f35abca72348ebf))
- **studnie:** bulk usuwanie zaznaczonych w excel ([e787235](https://github.com/blodytrav3l3r/Oferty_PV/commit/e787235975c8d849a500ead1530f42d10c347580))
- **studnie:** helper paste przez widoczne kolumny i test przejscia ([4e6401f](https://github.com/blodytrav3l3r/Oferty_PV/commit/4e6401f69ac64567adca12f3caae281b86e607c5))
- **studnie:** przełącznik jednostek mm/cm/m z precyzją w podglądzie ([8247237](https://github.com/blodytrav3l3r/Oferty_PV/commit/824723791eb066d70e47f6ce0283029bbb45b424))
- **ui:** anti-fouc pierwszy paint po pelnym zaladowaniu ([f724955](https://github.com/blodytrav3l3r/Oferty_PV/commit/f724955bc0841dbaa6f5bba6ab720ba97f6d800d))
- **ui:** enter akceptuje przyciski akcji w login i modalach ([1d16b39](https://github.com/blodytrav3l3r/Oferty_PV/commit/1d16b3952f297570525f6de081cb57e74a436e44))

### Bug Fixes

- **api:** audyt p0/p1 correctness batch tx i cursor ([8ac082b](https://github.com/blodytrav3l3r/Oferty_PV/commit/8ac082b277d06332ed6a5c9b7967d9bdf3ea261d))
- **ci:** flaky detection nie psuje statusu commita (non-blocking) ([0f38318](https://github.com/blodytrav3l3r/Oferty_PV/commit/0f38318e685ee1bf3a1e6809638e0ba039d1d895))
- **studnie:** falszywe duplikaty i niebieskie tlo a/m ([b5c4c0e](https://github.com/blodytrav3l3r/Oferty_PV/commit/b5c4c0ec870ca4ddad7616c8429ae3d9ca5c2c58))
- **studnie:** format ceny przejscia z groszami w panelu dodaj ([ecb64b6](https://github.com/blodytrav3l3r/Oferty_PV/commit/ecb64b664f3fc2de4322281a193c75b3e61f7600))
- **studnie:** naprawa wklejania kolumn excel – shift pierwszej linii ([5e0a766](https://github.com/blodytrav3l3r/Oferty_PV/commit/5e0a7663b855c11cbea4c049ea2a4618036f8528))
- **studnie:** naprawa wyboru precyzji cm/m w jednostkach wysokości ([e777ccf](https://github.com/blodytrav3l3r/Oferty_PV/commit/e777ccff430d9a7ce15d6ecfb5061e9670e7aa16))
- **studnie:** poprawka pozycji x w modalu stycznej i guard title ([102166f](https://github.com/blodytrav3l3r/Oferty_PV/commit/102166fcfae83c2b33fccb7193ebbbb6cae0307d))
- **studnie:** poprawne wklejanie srednicy pvc sn8 przy liscie ([3cc957e](https://github.com/blodytrav3l3r/Oferty_PV/commit/3cc957e7b68ac337893677ba62b556fff172392a))
- **ui:** brak migniecia logowania na pulpicie dla zalogowanych ([da07d7e](https://github.com/blodytrav3l3r/Oferty_PV/commit/da07d7ebfd01dddda1c46858a3aecdbfac8871e8))
- **ui:** naprawa migania spa przy zmianie modulu ([8077b4b](https://github.com/blodytrav3l3r/Oferty_PV/commit/8077b4b98c76790a8e21779f5b35dc854a1d2f30))

### [1.19.6](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.19.5...v1.19.6) (2026-08-27)

### Features

- **studnie:** przeniesienie uwagi do zakladki obok przejsc ([1c3bcce](https://github.com/blodytrav3l3r/Oferty_PV/commit/1c3bccef79a8ca1e7f35b1d191e3cec2fb670a4c))
- **studnie:** uwagi per-studnia z modalem i wydrukiem ([45ab45a](https://github.com/blodytrav3l3r/Oferty_PV/commit/45ab45a1a2f99760bb22a5bd422b5511a31e7c44))

### Bug Fixes

- **orders:** kwalifikacja user_id w rolefilter i guard admina aistatus ([cf50a2e](https://github.com/blodytrav3l3r/Oferty_PV/commit/cf50a2ef6acb02d131e2423d9b78448ab2ff4a44))
- **studnie:** fallback modalu uwagi w excelu ([1175ea6](https://github.com/blodytrav3l3r/Oferty_PV/commit/1175ea65c64abf63de2f038ce074f128429c338a))
- **studnie:** ikona uwagi i modal w excelu ([7f0afc6](https://github.com/blodytrav3l3r/Oferty_PV/commit/7f0afc671784beb6be01af59f5bc11aff81b7e76))
- **studnie:** naprawa otwierania modalu uwagi w excelu ([beea53f](https://github.com/blodytrav3l3r/Oferty_PV/commit/beea53f53dcf665d658a344060355c0e57c58ed2))
- **studnie:** przycisk uwagi per-wiersz w akcje excela ([4454eee](https://github.com/blodytrav3l3r/Oferty_PV/commit/4454eee10fb892cc87d79b6a82c8630d4f960ff1))

### [1.19.5](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.19.4...v1.19.5) (2026-08-26)

### Features

- **security:** cli git safety etap 3 ([d0681d7](https://github.com/blodytrav3l3r/Oferty_PV/commit/d0681d73a451dcdeee53a75303383f7d646930d0))
- **security:** enforcement git safety etap 4 ([e402150](https://github.com/blodytrav3l3r/Oferty_PV/commit/e402150792521fa2af221a3e3014c07c2ec27b18))
- **ui:** poprawa przewijania i wyszukiwania kartoteki ([a3638a8](https://github.com/blodytrav3l3r/Oferty_PV/commit/a3638a851920c73a0f1021d702e8c43671f93a35))

### Bug Fixes

- **chore:** naprawa pre-push i lint ([502bbd5](https://github.com/blodytrav3l3r/Oferty_PV/commit/502bbd528e5974a8b474e95b661738bc311b9f3d))
- **chore:** speed up pre-push validation ([6788098](https://github.com/blodytrav3l3r/Oferty_PV/commit/67880986a57af590972e7155df189b096668363f))
- **chore:** stabilize lint workflow ([2011109](https://github.com/blodytrav3l3r/Oferty_PV/commit/20111090f749953cc02b1453b67c9b2ee6552149))
- **ci:** disable ts checking for legacy frontend js ([8fada0a](https://github.com/blodytrav3l3r/Oferty_PV/commit/8fada0ab1fd4f37294f5a7adbd5e88a056e49e93))
- **ci:** restore type checking for legacy js ([cc592d7](https://github.com/blodytrav3l3r/Oferty_PV/commit/cc592d7516f7fd3f6b15fd7d4e16097618e2e00d))
- **offers:** poprawa pop-upow import/eksport xlsx i json 1:1 ([078deb7](https://github.com/blodytrav3l3r/Oferty_PV/commit/078deb79a4f1c75493b883eeae784bc7f8de7786))
- **studnie:** alias nr studni i includes dla naglowkow ([63731b4](https://github.com/blodytrav3l3r/Oferty_PV/commit/63731b471ace075d03dc2a5480a77d8efb73171d))
- **studnie:** autodobor najblizszej srednicy i rodzaju przy wklejaniu ([69de9e5](https://github.com/blodytrav3l3r/Oferty_PV/commit/69de9e597adfdb78cd81d625c357a7f4c9f76c43))
- **studnie:** excel i ui poprawki ([9fc28ba](https://github.com/blodytrav3l3r/Oferty_PV/commit/9fc28ba590ccaf3684d97d6f61061714aba5c01c))
- **studnie:** filtr max dn przejscia w liscie i przywrocenie wygladu ([93bc147](https://github.com/blodytrav3l3r/Oferty_PV/commit/93bc14763064c9e43d46b88ac2962222047fea5f))
- **studnie:** kolejnosc tla bledow i duplikatow w excel ([0cbd4f6](https://github.com/blodytrav3l3r/Oferty_PV/commit/0cbd4f61508370eaa45346f4c23c7e9cf86783d8))
- **studnie:** kopiowanie nazw excel i paste wielokolumnowy ([c19b67c](https://github.com/blodytrav3l3r/Oferty_PV/commit/c19b67c372288a8ce9e77a393fbd96e2d0ea6b59))
- **studnie:** legenda kolorow excel i duplikat nad bledem ([ee1ca1d](https://github.com/blodytrav3l3r/Oferty_PV/commit/ee1ca1d568c79f171b6517e3e4ebb9af02ec7eea))
- **studnie:** podglad ot i crash setselectionrange dla kregow ([33502f2](https://github.com/blodytrav3l3r/Oferty_PV/commit/33502f2c3d798c922a35ce49949ec6df7d9e8074))
- **studnie:** walidacja przejsc popup i brak nieznanych ([6c5f013](https://github.com/blodytrav3l3r/Oferty_PV/commit/6c5f0133e5beb1ffa6d6b949d800e5e6ed68d91e))
- **studnie:** wklejanie bez naglowka i pelna tabela ([19d6f82](https://github.com/blodytrav3l3r/Oferty_PV/commit/19d6f82580ce8eec1c72e46b28e197a9436c82ea))
- **studnie:** wklejanie kolumna-po-kolumnie i calosc na raz z naglowkami ([c895ef5](https://github.com/blodytrav3l3r/Oferty_PV/commit/c895ef53176f31bd289b78be4a1290c7a06be1ce))
- **studnie:** zachowanie numerow i srednic przejsc przy wklejaniu ([d37c71e](https://github.com/blodytrav3l3r/Oferty_PV/commit/d37c71e7b7493218936a8fa3f9affdc678438c5f))
- **test:** dodaj telemetry limiter do mockow rate limiters ([80f464e](https://github.com/blodytrav3l3r/Oferty_PV/commit/80f464e8633c51ff2c184dbd85871b8a9bc0f99c)), closes [#848](https://github.com/blodytrav3l3r/Oferty_PV/issues/848)
- **test:** prune stale tmp before run ([81f316b](https://github.com/blodytrav3l3r/Oferty_PV/commit/81f316b0e9591422ada5444f169e72d7d6077230))
- **ui:** naprawa przewijania karty budowy krok 4 w rurach i studniach ([26078f2](https://github.com/blodytrav3l3r/Oferty_PV/commit/26078f23c67ee81bf5ee690a04d911d0a64b2efd)), closes [#wizard-step-4](https://github.com/blodytrav3l3r/Oferty_PV/issues/wizard-step-4)
- **ui:** poprawa naglowka nawigacji i popupa przeliczania ([1a0d706](https://github.com/blodytrav3l3r/Oferty_PV/commit/1a0d706ced202b320e02ecb4749795ca8066862b))
- **ui:** poprawka komentarza i18n dla testu ([d432305](https://github.com/blodytrav3l3r/Oferty_PV/commit/d4323056573c5df170e8c4bd4ff89266a91bfefa))
- **ui:** responsywność górnego i dolnego paska w całym projekcie ([40444ef](https://github.com/blodytrav3l3r/Oferty_PV/commit/40444ef1b057a53a5a0238b7d2a4b88514933c22))
- **ui:** restore body scroll after modal close ([1de5298](https://github.com/blodytrav3l3r/Oferty_PV/commit/1de52981918c7649f5fda3a572cd2538e79d4073))
- **ui:** ujednolicenie nagłówka i odstępów ai/ml dashboard ([4ab99b9](https://github.com/blodytrav3l3r/Oferty_PV/commit/4ab99b9c78f02e8a98b252107328ccc222afb85e))

### [1.19.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.19.3...v1.19.4) (2026-08-24)

### Bug Fixes

- **offers:** poprawa pop-upów import/eksport XLSX i JSON 1:1 — modalCore, pill radio, font tokens Inter, PL diacritics

### [1.19.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.19.2...v1.19.3) (2026-08-23)

### Bug Fixes

- **ci:** naprawa pipeline e2e i a11y oraz lint ([06c297b](https://github.com/blodytrav3l3r/Oferty_PV/commit/06c297b4a34066ad96af95201e8d3c7e9ca94778))

### [1.19.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.19.1...v1.19.2) (2026-08-23)

### Bug Fixes

- **orders:** delegacja badge zmian kartoteki do ssot helperow ([c7616c7](https://github.com/blodytrav3l3r/Oferty_PV/commit/c7616c77fa0529d2b895d5d00159333ebc32c69d))
- **studnie:** live odswiezanie banneru bledow w zleceniu ([d3ad572](https://github.com/blodytrav3l3r/Oferty_PV/commit/d3ad5720782f9cdac127c2042bf524c4b24fd62c))
- **studnie:** zachowanie frozenprice snapshotu przy diff zamowienia ([fe89858](https://github.com/blodytrav3l3r/Oferty_PV/commit/fe8985846592547beb1115308a135bfeab5e7a07))

### [1.19.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.19.0...v1.19.1) (2026-08-23)

### Features

- **studnie:** auto-dobor zaznaczonych studni w excel ([02d392b](https://github.com/blodytrav3l3r/Oferty_PV/commit/02d392bd64cffd8d7df5ecbfed8311197e1516d7))

### Bug Fixes

- **ci:** kopiowanie klienta prisma do dist dla test:axe ([109b13a](https://github.com/blodytrav3l3r/Oferty_PV/commit/109b13a3151b1273848c1e6ca5bf783654edcf34))
- **studnie:** excel modal przez modalcore, poprawki wklejania i a11y ([497730e](https://github.com/blodytrav3l3r/Oferty_PV/commit/497730ebdf0d1dc0486c0ccf845bcf3ef29847a8))
- **studnie:** minus w excel nie usuwa wypelnionych kolumn przejsc ([e391faa](https://github.com/blodytrav3l3r/Oferty_PV/commit/e391faa43820fb2ceefc2dc0df8336222982e3ae))
- **studnie:** popup przejść nad overlayem zlecenia (z-index 2100) ([822c5d3](https://github.com/blodytrav3l3r/Oferty_PV/commit/822c5d349978ebf67ee0dc3fcea2eb9545fd87f3))
- **studnie:** przycisk auto-dobor zaznaczonych widoczny ([506b2ca](https://github.com/blodytrav3l3r/Oferty_PV/commit/506b2ca87b76941a049ccae1d62ca8bf1041696e))
- **studnie:** pusty wiersz excel wszystkie komorki dostepne ([652ccbb](https://github.com/blodytrav3l3r/Oferty_PV/commit/652ccbbf658de149eb8385401d7f00aa7c07ea02))
- **studnie:** pusty wiersz excel wyrownany dla kazdej srednicy ([31c73e1](https://github.com/blodytrav3l3r/Oferty_PV/commit/31c73e132fb26e036f83417037080c06fc14b264))

## [1.19.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.18.4...v1.19.0) (2026-08-23)

### [1.18.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.18.3...v1.18.4) (2026-08-23)

### [1.18.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.18.2...v1.18.3) (2026-08-23)

### Bug Fixes

- **studnie:** enter w edycji przejsc svg na wydruku zlecenia ([53f57cc](https://github.com/blodytrav3l3r/Oferty_PV/commit/53f57cc630f9eaec14d198a6719edfaf4406a3f8))

### [1.18.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.18.1...v1.18.2) (2026-08-22)

### Bug Fixes

- **studnie:** brakujace tagi fabryk shared na studnie i rury ([323eac7](https://github.com/blodytrav3l3r/Oferty_PV/commit/323eac775aa83364d7874344a33d39b13e183b0f))
- **studnie:** naprawa polamanych thead, z-index popupow i audytu pz ([ac83e7d](https://github.com/blodytrav3l3r/Oferty_PV/commit/ac83e7d70da059e0ffc5dcb1585754e05c065844))
- **ui:** brakujace klasy th-r-90, th-r-120 i w-100 ([e563850](https://github.com/blodytrav3l3r/Oferty_PV/commit/e563850d317fdaec69659133704d66a64c9f234a))
- **ui:** przeniesienie ikon obok napisow w banerach blokady i zamowienia ([7b3bc33](https://github.com/blodytrav3l3r/Oferty_PV/commit/7b3bc33456054178d18be8a10db378e701c167af))
- **ui:** regula spa-iframe-visible dla routera klasowego ([8babdc6](https://github.com/blodytrav3l3r/Oferty_PV/commit/8babdc6e11f3e0dff0f22b2f7521c9f431c4f0e9))

### [1.18.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.18.0...v1.18.1) (2026-08-21)

### Bug Fixes

- **orders:** escapehtml esm lazy w zleceniarender ([ef3a9b9](https://github.com/blodytrav3l3r/Oferty_PV/commit/ef3a9b9051cb89b0b26aedbb956e729f4facde40))
- **studnie:** audyt pz elementkey klasyfikacja i dedupe ([818c64d](https://github.com/blodytrav3l3r/Oferty_PV/commit/818c64d93f56dd96f99b78e2ef060b3141bbd638))
- **ui:** poprawa typecheck frontend po z-33/z-40 ([715b2ce](https://github.com/blodytrav3l3r/Oferty_PV/commit/715b2ced6f957b8c9cbd2722242b714a767633ba))
- **ui:** przywrocenie warstwy wizualnej 1.17.1 z portem featow ([1d9d58c](https://github.com/blodytrav3l3r/Oferty_PV/commit/1d9d58c3c5e4284879f41fe28a0109570e334f7d))

## [1.18.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.17.1...v1.18.0) (2026-08-21)

### Features

- **studnie:** badge nosnosci i nowy wyglad resolwera konus pehd ([90cebe8](https://github.com/blodytrav3l3r/Oferty_PV/commit/90cebe8268577ad8bc0aa452f254d366589ff50a))
- **studnie:** rabaty klasowe e600/f900 w cenach oferty ([a393843](https://github.com/blodytrav3l3r/Oferty_PV/commit/a3938439fdf065904da02e70213d4c7b719bfbbc))
- **studnie:** regulacja wysokosci pola uwag w zleceniu produkcyjnym ([6bc1213](https://github.com/blodytrav3l3r/Oferty_PV/commit/6bc1213b7f1b7d22a52138a34af566e797997b44))

### Bug Fixes

- **security:** escape quotes in title attributes for xss ([bd675e9](https://github.com/blodytrav3l3r/Oferty_PV/commit/bd675e92b6a862119473fb29cd65d1656d80ed89))
- **security:** xss i silent fail w transport i etykietach (faza 1) ([f63714f](https://github.com/blodytrav3l3r/Oferty_PV/commit/f63714f75b73dd24957750c66911a512bb8bbcc3))
- **settings:** walidacja cennikow przy restorze ([0b767b9](https://github.com/blodytrav3l3r/Oferty_PV/commit/0b767b94d7cb70ef75555d926c45a960e4a058a2))
- **studnie:** sync platnosci i waznosci krok 1 -> zakladka oferta ([3aac5b0](https://github.com/blodytrav3l3r/Oferty_PV/commit/3aac5b0d19f4669a5cebf9bd31f08914aaf32de8))
- **ui:** add aria label to remove component button ([1b1c9e4](https://github.com/blodytrav3l3r/Oferty_PV/commit/1b1c9e450822cdbe2c8f88bdd8aff7c47586f36d))
- **ui:** dostepnosc i struktura html (faza 2) ([bf33f30](https://github.com/blodytrav3l3r/Oferty_PV/commit/bf33f3002dfe2ae0c2089a11c907fe3a9f46e9b5))
- **ui:** scalenie podwojnych atrybutow class w html ([8f9bf88](https://github.com/blodytrav3l3r/Oferty_PV/commit/8f9bf88180d0a85ac6a96ed17720b329890576c6))
- **ui:** usuniecie hakow style i duplikatu flex-row ([61a3b67](https://github.com/blodytrav3l3r/Oferty_PV/commit/61a3b6793f13568b8baed76f8263e145f294af8e))
- **ui:** z-00/z-01 invalid html duplikat class/type i div button ([69549ec](https://github.com/blodytrav3l3r/Oferty_PV/commit/69549ec616d0798b969dee653aeb12cc9586e2de))
- **ui:** z-10/z-11 z-index 9999 i !important poza ssot ([5cee277](https://github.com/blodytrav3l3r/Oferty_PV/commit/5cee27795d898cece7e63a65023a74dac0840df2))
- **ui:** z-12 inline style w html -> utility classes ([86d247b](https://github.com/blodytrav3l3r/Oferty_PV/commit/86d247b2240ade2e58b4193b8d0e76143552cfa0))
- **ui:** z-13 spa aria-current i focus ([491bae4](https://github.com/blodytrav3l3r/Oferty_PV/commit/491bae4ea62d2c94e2b29662e3823c781db18f16))
- **ui:** z-14 wizard-nav aria ([aff69f5](https://github.com/blodytrav3l3r/Oferty_PV/commit/aff69f59001e11f6bded6bde7d17f07aed390619))
- **ui:** z-15 toast aria-live i ai-status ([17af77a](https://github.com/blodytrav3l3r/Oferty_PV/commit/17af77ac086259aa906e63314310f59a821ee951))
- **ui:** z-16 label for braki ([1141952](https://github.com/blodytrav3l3r/Oferty_PV/commit/11419525476f13faecf9e6675d10bd2344d6e92d))
- **ui:** z-17 role dialog dla statycznych modali ([aeca3c5](https://github.com/blodytrav3l3r/Oferty_PV/commit/aeca3c5118035e759dc210875638d8208c02394c))
- **ui:** z-20 usuniecie import i important chain ([032d978](https://github.com/blodytrav3l3r/Oferty_PV/commit/032d9781909848895f2b6020d6ad785f7e2f4616))
- **ui:** z-21 tokeny magic numbers ([f385261](https://github.com/blodytrav3l3r/Oferty_PV/commit/f38526130ce7584fb6fcbc2666d6f18b5003268d))
- **ui:** z-22 breakpoint kanon 1400/1200/900/768/700/480 ([86a8f0f](https://github.com/blodytrav3l3r/Oferty_PV/commit/86a8f0f48a59e69b4ea010f1e8ccd0add9b2ab0a))
- **ui:** z-23 usuniecie duplikatu mb-0/mb-1 ([232b6a5](https://github.com/blodytrav3l3r/Oferty_PV/commit/232b6a5ae42d095f3453e4dfbfd6f257c3e88c72))
- **ui:** z-30 beforeunload ochrona wizard ([7bf0168](https://github.com/blodytrav3l3r/Oferty_PV/commit/7bf0168684f9e3d21b9d3af321fad7bc1f66b217))
- **ui:** z-31 required i aria-describedby w wizard ([463d212](https://github.com/blodytrav3l3r/Oferty_PV/commit/463d212d2df5d3e70a9d7fa83c3307e2304d7cc9))
- **ui:** z-32 aria-invalid inline errors ([b318775](https://github.com/blodytrav3l3r/Oferty_PV/commit/b31877508d045a0b9cb0f1f43aaf9102c1ccd7b5))
- **ui:** z-33 autocomplete fieldset save debounce ([8d4d2c0](https://github.com/blodytrav3l3r/Oferty_PV/commit/8d4d2c0c14600ae15807696f1a74ccb53030bae7))
- **ui:** z-35 toast role i czas wyswietlania ([248db5e](https://github.com/blodytrav3l3r/Oferty_PV/commit/248db5e649d2386e1189eab715f3b2224710eb45))
- **ui:** z-40 tabele aria-sort i title ([56fa837](https://github.com/blodytrav3l3r/Oferty_PV/commit/56fa837dfcec3c30cb8a24a612d0e2252289c077))
- **ui:** z-41 sentinel aria-live i licznik ([8e3859e](https://github.com/blodytrav3l3r/Oferty_PV/commit/8e3859ef68912776dcf46c8ad2fd5bc8b8d00eaf))
- **ui:** z-42 modal body scroll lock i focus trap ([ff87ccd](https://github.com/blodytrav3l3r/Oferty_PV/commit/ff87ccd19eb864e6bcf360bf064194503c017d3a))
- **ui:** z-43 overlay dirty check w modalcore ([94e88ed](https://github.com/blodytrav3l3r/Oferty_PV/commit/94e88edcc4d1c442cfc1205e8bdee2c1cf79eade))
- **ui:** z-50 nav landmark i header ([a213320](https://github.com/blodytrav3l3r/Oferty_PV/commit/a213320a9b24487fec02a4c624ff8190150c42a8))

### [1.17.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.17.0...v1.17.1) (2026-08-18)

### Bug Fixes

- **settings:** atomiczny zapis domyslnych cen (rollback pliku) ([5db88ce](https://github.com/blodytrav3l3r/Oferty_PV/commit/5db88ce7a564ac824534e81428e5a01a2043c94c))
- **ui:** brakujace tokeny text-heading i slate-900 ([ebebda6](https://github.com/blodytrav3l3r/Oferty_PV/commit/ebebda6ed50b5164689dfed5113be5507e601dd5))

## [1.17.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.16.1...v1.17.0) (2026-08-18)

### Features

- **seed:** sync seed json po save defaults ([a18001b](https://github.com/blodytrav3l3r/Oferty_PV/commit/a18001bf4cea7f4de52c430912a2a92b4d0a2eb2))
- **settings:** transfer cen price_defaults.json + cli export/import ([7911333](https://github.com/blodytrav3l3r/Oferty_PV/commit/79113337f30db95445b5a5415ff3f3fbc09e85dd))
- **studnie:** eksploracja ai tylko przy zmianie wejsc solvera ([45d01be](https://github.com/blodytrav3l3r/Oferty_PV/commit/45d01be8528378096bd101edd18850774c259089))
- **studnie:** prawa os wymiarowa i kolizje etykiet dn ([cbbdc07](https://github.com/blodytrav3l3r/Oferty_PV/commit/cbbdc07a8667c189cbf020d2540b2f1b5246fbe9))
- **studnie:** usuniecie kafla podpowiedzi ai ([fef04cc](https://github.com/blodytrav3l3r/Oferty_PV/commit/fef04cc4c16ebc1cf90a902a23de042633371ec6))

### Bug Fixes

- **studnie:** wycena pehd stycznej bez korka (bez wykroju dna) ([28f2af2](https://github.com/blodytrav3l3r/Oferty_PV/commit/28f2af2a845e0759d640e99bf693aa0129844a57))
- **ui:** blokada kroku 2 bez klienta w studniach i rurach ([ee6f06f](https://github.com/blodytrav3l3r/Oferty_PV/commit/ee6f06fd73b0a016ae86386c7cc5b08d9da0b32e))
- **ui:** komunikat toasta po zapisie domyslnych cennikow ([2bc056e](https://github.com/blodytrav3l3r/Oferty_PV/commit/2bc056eb9634d90f0de6f660fa4d72196e772ba2))
- **ui:** odstęp paska kroków od nagłówka w studniach i rurach ([93b271c](https://github.com/blodytrav3l3r/Oferty_PV/commit/93b271cdcc70b74ea654b29e3af050f695f6e1ed))
- **ui:** ujednolicenie układu i koloru przycisków cennika rur i studni ([e11050a](https://github.com/blodytrav3l3r/Oferty_PV/commit/e11050ab9785d1d090ae0873478c38faa9a5d42f))

### [1.16.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.16.0...v1.16.1) (2026-08-16)

### Features

- **studnie:** fokus na rzednej przy dodawaniu przecscia ([14907d3](https://github.com/blodytrav3l3r/Oferty_PV/commit/14907d3a1335d4d08a2919032de88bb82f42a74f))
- **studnie:** zaznaczanie rzednej przy dodawaniu przecscia ([7589ca5](https://github.com/blodytrav3l3r/Oferty_PV/commit/7589ca58d6cfd1fdfe542aa183e6332f7c9e0ceb))

### Bug Fixes

- **deps:** powrot express 4.x i puppeteer 24.x ([30e6f91](https://github.com/blodytrav3l3r/Oferty_PV/commit/30e6f9160a96e3c06c89283c098fc7a97fad1711))

## [1.16.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.15.1...v1.16.0) (2026-08-16)

### Features

- **deploy:** bezpieczny update produkcji z rollbackiem ([e036b2a](https://github.com/blodytrav3l3r/Oferty_PV/commit/e036b2a5517f984a6fb614f5823628ab979bc827))

### Bug Fixes

- **auth:** feature flags post /audit tylko dla admina ([621dbb2](https://github.com/blodytrav3l3r/Oferty_PV/commit/621dbb2031205ccc1ee0b6ff0e19b8b2118fbbeb))
- **prisma:** dedup rewardow przed unique index i walidacja restore ([1bf96db](https://github.com/blodytrav3l3r/Oferty_PV/commit/1bf96dbf9c0f3f2d5ae2ba95d65f9f324f390ad6))
- **security:** atomowy claim numeru rur i blokada zapisu ([2f6f05b](https://github.com/blodytrav3l3r/Oferty_PV/commit/2f6f05b158e3b7e8ec28170e3cc2c70e964eb45d))
- **security:** blokada zapisu legacy rekordow bez wlasciciela ([9ff2254](https://github.com/blodytrav3l3r/Oferty_PV/commit/9ff2254d2dce6b7521d58592b3508f4465aa7798))
- **security:** domkniecie idor w ofertach i zamowieniach ([1967482](https://github.com/blodytrav3l3r/Oferty_PV/commit/1967482bcb2653c98c8343a0741fd5a13959bd77))
- **security:** regresja rekurencji escapa z fazy 2 ([78b88ee](https://github.com/blodytrav3l3r/Oferty_PV/commit/78b88ee6eabbf98d0ecebedb4aaa57da51512af6))
- **security:** ujednolicenie escapowania w frontendzie ([2013fca](https://github.com/blodytrav3l3r/Oferty_PV/commit/2013fca604decdcc918700e93fd74c27c3ce8806))
- **telemetry:** integralnosc telemetrii i rewardow ([05fc0ab](https://github.com/blodytrav3l3r/Oferty_PV/commit/05fc0ab9f2d9b8a7404baf14f1d7426220258390))
- **telemetry:** usuniecie silent fail w telemetrii i ml ([1e3b0c9](https://github.com/blodytrav3l3r/Oferty_PV/commit/1e3b0c9d14dc3f53563709327ef5c67846121d26))

### [1.15.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.15.0...v1.15.1) (2026-08-16)

### Features

- **telemetry:** dojrzalosc mlops - drift, state machine, metryki ([50f9d59](https://github.com/blodytrav3l3r/Oferty_PV/commit/50f9d595aa3251b592f224915bb4ec13c1994d79))
- **ui:** grupowanie kart ml dashboardu ([c04deb0](https://github.com/blodytrav3l3r/Oferty_PV/commit/c04deb08de54b67a432c7732637188f22b88ee35))

### Bug Fixes

- **telemetry:** audyt mlops - drift 29/29 cech, bezpieczne 500, docs ([8f85ad0](https://github.com/blodytrav3l3r/Oferty_PV/commit/8f85ad0363cd45d1d64f6c3aea5df22ffd990691))

## [1.15.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.14.2...v1.15.0) (2026-08-14)

### Features

- **studnie:** dennicy psia buda jako osobne elementy ([bed706a](https://github.com/blodytrav3l3r/Oferty_PV/commit/bed706ae3d410b63614e135ec075ff9ac0a9892c))
- **studnie:** stabilizacja i modernizacja - fazy 2-8 ([3cf20e2](https://github.com/blodytrav3l3r/Oferty_PV/commit/3cf20e2bb31fd0b341a5ba8e8d0eb832dc09f767))
- **telemetry:** sugestie z bazy wiedzy ai (kb-suggestions) ([fe27446](https://github.com/blodytrav3l3r/Oferty_PV/commit/fe274469528a715e49ea1ac404b7ec027a14fb10))

### Bug Fixes

- **ci:** flaky ENOENT w check-appname (tests/tmp) + prettier w archiwum ([22d0f90](https://github.com/blodytrav3l3r/Oferty_PV/commit/22d0f90916e91ce02af51ed500e05b9b6da30d83))
- **ci:** poprawki pipeline po konwersji na migracje ([b98bc39](https://github.com/blodytrav3l3r/Oferty_PV/commit/b98bc396860012e286d8142f5987e3358f102fba))
- **ci:** poprawna flaga migrate diff (--to-schema-datamodel) ([97e399e](https://github.com/blodytrav3l3r/Oferty_PV/commit/97e399e1c461b83d686ddd2e4739c01496f0ded0))
- **ci:** precyzyjny ignore tests/tmp w check-appname (nie globalny tmp) ([91c3167](https://github.com/blodytrav3l3r/Oferty_PV/commit/91c3167dfc76cfa4edee32f468dda5270f9b6894))
- **telemetry:** clamp totalreward w rewardcalculator ([d715814](https://github.com/blodytrav3l3r/Oferty_PV/commit/d715814255bde3434d60053fca4922cedb7de58d))
- **telemetry:** etykiety decyzji ml bez data leakage ([6dcb52f](https://github.com/blodytrav3l3r/Oferty_PV/commit/6dcb52fc65c85d0811662578032d338c356c326e))
- **telemetry:** twardnienie pipeline ml - xss, poisoning, dedup, mutex ([04d4816](https://github.com/blodytrav3l3r/Oferty_PV/commit/04d48162672749457e8ed4e1c9cd74508a740cd2))
- **ui:** poprawki bledow dashboardu ai/ml ([ecb8db4](https://github.com/blodytrav3l3r/Oferty_PV/commit/ecb8db4fcc5fba82dfc6bbeead86602419f62697))

### [1.14.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.14.1...v1.14.2) (2026-08-13)

### Bug Fixes

- **api:** upsert zamiast update-catch-create w settings ([988183e](https://github.com/blodytrav3l3r/Oferty_PV/commit/988183eea8c014518424d0adaaae06f2cf2f59d1))
- **docs:** deduplikacja sekcji agents.md w claude.md ([2454ed2](https://github.com/blodytrav3l3r/Oferty_PV/commit/2454ed2ab563e205905aced4942b1ba908ae7108))
- **offers:** logowanie uszkodzonego json w historii ofert ([b136db9](https://github.com/blodytrav3l3r/Oferty_PV/commit/b136db930d19c9bbb5908b9c645aa39e51a6d969))
- **security:** escape danych usera w kartotece ([86fb843](https://github.com/blodytrav3l3r/Oferty_PV/commit/86fb843bcfa0bd7dd9c3296442be90e5f28b3fbe))
- **security:** fail-fast na domyslne haslo admina ([94a6712](https://github.com/blodytrav3l3r/Oferty_PV/commit/94a6712577af840f6cb051a152e8f2824f138afb))
- **security:** generyczny komunikat 500 z logowaniem szczegolow ([fa9ffe4](https://github.com/blodytrav3l3r/Oferty_PV/commit/fa9ffe43d6668016eb847a721d53371c17090df0))
- **security:** hash tokenow sesji sha-256 ([06eeac7](https://github.com/blodytrav3l3r/Oferty_PV/commit/06eeac7df21dd8f71895f75d5ffd6b8fadd278f2))
- **security:** haslo min 8 znakow + test loginu limitera ([5dab076](https://github.com/blodytrav3l3r/Oferty_PV/commit/5dab076a49cdef4fff39c756903e904174f2f195))
- **security:** limitery na endpointach ml ([8551453](https://github.com/blodytrav3l3r/Oferty_PV/commit/85514534b7d59b595efb81ad1c0492251d558e7c))
- **security:** rate limit na eksportach pdf/docx zamowien ([e4d3b85](https://github.com/blodytrav3l3r/Oferty_PV/commit/e4d3b8570d259bbb13dbf1dc86a7f88e36e4e12c))

### [1.14.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.14.0...v1.14.1) (2026-08-12)

### Bug Fixes

- **telemetry:** nie oznaczaj recznego configu jako rejected ([14c5ff1](https://github.com/blodytrav3l3r/Oferty_PV/commit/14c5ff10b108faa08167ae6351573062897d06df))

## [1.14.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.13.4...v1.14.0) (2026-08-12)

### Features

- **seed:** aktualizacja danych i naprawa reseed --force ([de4aa65](https://github.com/blodytrav3l3r/Oferty_PV/commit/de4aa65c83a7b7a86a5a955a67c80f0b6e716369))
- **seed:** eksport cennikow z tabel produkcyjnych zamiast settings ([f089c97](https://github.com/blodytrav3l3r/Oferty_PV/commit/f089c9776a5d3017654958a00bbb6dbd8bdf0122))
- **telemetry:** oryginalne konfiguracje dla korekt learning engine ([fdb2574](https://github.com/blodytrav3l3r/Oferty_PV/commit/fdb257455e57cd8aa00a9297ad42c1d894a62f53))
- **telemetry:** przejscia w cechach ml (v7) ([c8d997a](https://github.com/blodytrav3l3r/Oferty_PV/commit/c8d997a67addc396cfc95900de9b3e5257a69327))
- **telemetry:** samoleczenie ml przy starcie i skrypt setup-ai.bat ([5a88b47](https://github.com/blodytrav3l3r/Oferty_PV/commit/5a88b47f205890ca9739d22dbb3efbc0b22a4506))

### Bug Fixes

- **telemetry:** acceptance-full bez duplikatu rekordu manual ([5a6fea8](https://github.com/blodytrav3l3r/Oferty_PV/commit/5a6fea8745a48a40867f64fafa5563dc214b3021))
- **telemetry:** fallback feature version v7 przy 29 cechach ([532434a](https://github.com/blodytrav3l3r/Oferty_PV/commit/532434aac3a7bdb33658a34c0fa3fa765148bcc1))
- **telemetry:** migracja uzupelniajaca kolumny schematu ai/ml ([919933f](https://github.com/blodytrav3l3r/Oferty_PV/commit/919933f5cf64fc0d5a83b3b2e91bb6d63892ee4f))
- **telemetry:** naprawa autoryzacji i pobierania stanu w panelu ai/ml ([12b7a84](https://github.com/blodytrav3l3r/Oferty_PV/commit/12b7a841761c321093f31af45e5f81cc33490799))
- **telemetry:** reward per studnia zamiast globalnego single-flight ([523408f](https://github.com/blodytrav3l3r/Oferty_PV/commit/523408f2cea92d5fceb11078d70f724c8f23324f))

### [1.13.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.13.3...v1.13.4) (2026-08-11)

### Bug Fixes

- **telemetry:** obsluga bledow i weryfikacja w ai dashboard ([5f4d8f7](https://github.com/blodytrav3l3r/Oferty_PV/commit/5f4d8f7ff3c23f3915abde6c7e2163b101e2f574))

### [1.13.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.13.2...v1.13.3) (2026-08-11)

### Bug Fixes

- **ci:** generowanie klienta prisma w workflow release ([ea3b504](https://github.com/blodytrav3l3r/Oferty_PV/commit/ea3b504b0d5e48e89f92dad55b8e5e0c2d3b3b31))

### [1.13.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.13.1...v1.13.2) (2026-08-11)

### Features

- **config:** helper do commitow zgodnych z commitlint i utf-8 ([fb73698](https://github.com/blodytrav3l3r/Oferty_PV/commit/fb736981693cf3d2a59b3605daace97816c7a76e))
- **config:** nazwa aplikacji konfigurowalna i odsprzezenie od nazwy ([961db00](https://github.com/blodytrav3l3r/Oferty_PV/commit/961db00ee20afddf4f4c74dffbf8872e837cbca0))

### Bug Fixes

- **api:** fail-fast przy braku bazy i auto-mkdir data ([2994ecd](https://github.com/blodytrav3l3r/Oferty_PV/commit/2994ecd74d2698904f680b75fc4cac2699f7d2c8))
- **api:** normalizacja sciezki bazy na produkcji ([4029789](https://github.com/blodytrav3l3r/Oferty_PV/commit/402978989b3003fc391a6972ab501e6ee7359ab9))
- **ci:** generowanie klienta prisma w jobach ci i dockerfile ([bb1e3b7](https://github.com/blodytrav3l3r/Oferty_PV/commit/bb1e3b7e146be0202b073af177ac86bfb8fac89f))
- **config:** body-max-line-length w helperze commit.mjs ([1014744](https://github.com/blodytrav3l3r/Oferty_PV/commit/10147445dbec3c8bbabb48f49e523bd40a8fab2f))
- **config:** naprawa doklejania offsetu do wersji w auto-docs-version ([74d4e2e](https://github.com/blodytrav3l3r/Oferty_PV/commit/74d4e2ecf42cba8ff222e6a09c05342c51d0fadd))
- **security:** escapowanie brandingu i czyszczenie hardcode nazwy ([9bfca4c](https://github.com/blodytrav3l3r/Oferty_PV/commit/9bfca4c944a48bb499386006f42908f66c2c4781))
- **test:** flaky durationms w learningengine ([e77252d](https://github.com/blodytrav3l3r/Oferty_PV/commit/e77252da894a043e54a056394731010c9fce28ba))

### [1.13.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.13.0...v1.13.1) (2026-08-10)

## [1.13.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.12.0...v1.13.0) (2026-08-10)

### Features

- **branding:** centralizacja nazwy aplikacji (APP_NAME) ([bf7c331](https://github.com/blodytrav3l3r/Oferty_PV/commit/bf7c3319a42ab0957b3b64e7aa7c27ff18be0744))
- **data:** migracja kluczy localStorage witros_excel_* na sok_excel_* + appliedFrom z APP_NAME ([6070106](https://github.com/blodytrav3l3r/Oferty_PV/commit/607010664a1f5f2b2a550a857fb27831959308d0))

### Bug Fixes

- bledy odczytu katalogu w guard nazwy nie sa maskowane (exit 2) ([b31d227](https://github.com/blodytrav3l3r/Oferty_PV/commit/b31d227a9501eaed008452908ad20974bb88f681))
- **ci:** docker health check i e2e - DEFAULT_ADMIN_PASSWORD, DATABASE_URL, https przez proxy ([35460fe](https://github.com/blodytrav3l3r/Oferty_PV/commit/35460fe46da0fc9998892abe9a599a480fe7e5d5))
- **ci:** pipefail w deployu i silniejszy guard nazwy ([5577677](https://github.com/blodytrav3l3r/Oferty_PV/commit/55776777c8265e527ee20b229523ecc43cc27a68))
- **ci:** secrets niedostepne w if - przeniesione do env jobow deploy ([53bc260](https://github.com/blodytrav3l3r/Oferty_PV/commit/53bc260b953fbe521484fa7898fe721b9bd8b573))
- **ci:** testy telemetry nie mialy DATABASE_URL - dodano przygotowanie bazy testowej ([d4db9a1](https://github.com/blodytrav3l3r/Oferty_PV/commit/d4db9a1f0f0d0d2f9d5a1e0e69da32c9290881db))
- escapowanie nazw uzytkownika w module studni ([71a7616](https://github.com/blodytrav3l3r/Oferty_PV/commit/71a761617271516980bffb5a87e72f04fb502a1f))
- **tests:** appName E2E - nie twardo-koduj sciezki chromium (Windows path w CI Linux) ([f9b4f91](https://github.com/blodytrav3l3r/Oferty_PV/commit/f9b4f91095f61e47c37afb16cc2c8fc19c424c6c))
- **tests:** appNameCheck dla interpolacji APP_NAME w orderEditMode ([a6b3b02](https://github.com/blodytrav3l3r/Oferty_PV/commit/a6b3b02791919966bbcbe4f018689614cf5bcd39))
- **tests:** E2E appName uruchamialny lokalnie (Windows + izolowany serwer) ([a9e31fb](https://github.com/blodytrav3l3r/Oferty_PV/commit/a9e31fb7e556c2fc15bc9a9a6a8900dd3dad7e3d))
- **ui:** tytul zakladki sok w trybie edycji zamowienia rur ([534faa8](https://github.com/blodytrav3l3r/Oferty_PV/commit/534faa8de22175e3f8b7fae45157915519836848))

## [1.12.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.11.5...v1.12.0) (2026-08-09)

### Features

- **studnie:** ochrona nazw studni w mutacjach zbiorczych excel + popup skrótów, sortowanie i menu kolumn ([e1eb742](https://github.com/blodytrav3l3r/Oferty_PV/commit/e1eb7424a2ee2d312e95120af88e9403ef48fd1a))
- **ui:** nowe logo sok (logo-sok.svg) w naglowkach i readme ([389dd6e](https://github.com/blodytrav3l3r/Oferty_PV/commit/389dd6e11f2afcae5447459d25f04eb1c64438bb))
- **ui:** rebranding nazwy aplikacji na S.O.K. ([7075879](https://github.com/blodytrav3l3r/Oferty_PV/commit/7075879f1f7967b854ae4285764c2448320c6209))
- **ui:** rebranding pulpitu na nowa nazwe systemu ([a4b853f](https://github.com/blodytrav3l3r/Oferty_PV/commit/a4b853f37db177d076be8640e350f7528843a52e))

### Bug Fixes

- **studnie:** panel lewy i prawy siegaja gornego paska nawigacji (wizard-indicator wraca do kolumny srodkowej) ([af3452b](https://github.com/blodytrav3l3r/Oferty_PV/commit/af3452bebd5293d052411868c2cfbfa8e996431f))

### [1.11.5](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.11.4...v1.11.5) (2026-08-09)

### Features

- **kartoteka:** pasek filtrów wzorem zleceń, wyczyść filtry (N) i licznik rate-limit ([63fc69f](https://github.com/blodytrav3l3r/Oferty_PV/commit/63fc69f15c5feabc47d13cf84a65de5e9965ad27))
- **ml:** rejestrowanie odrzucen przy zapisie oferty studni ([a295ab6](https://github.com/blodytrav3l3r/Oferty_PV/commit/a295ab6a8c32adf174dcdb8c5bdbd06636a75e30))
- **orders:** aktywne filtry jak w kartotece ([000fa7f](https://github.com/blodytrav3l3r/Oferty_PV/commit/000fa7f6b5fee1dc0472471d9c93f3f1221ec644))
- **orders:** filtry statusu w jednym wierszu toolbaru ([28472d7](https://github.com/blodytrav3l3r/Oferty_PV/commit/28472d781c3b754ad06603933d552fc03ab734a3))
- **orders:** jednolita wysokosc kontrolek toolbaru i porzadki w stylach ([3584c59](https://github.com/blodytrav3l3r/Oferty_PV/commit/3584c5924e33ac8a2f140fafb55c288f869d7706))
- **orders:** lista zlecen produkcyjnych - tri-state, toolbar, batch bar ([f5f4e8b](https://github.com/blodytrav3l3r/Oferty_PV/commit/f5f4e8b8389c52c283ab21420e47c54eedee4cf8))
- **orders:** przycisk zaznacz/odznacz wszystkie i usuniecie chipsow ([efedd8b](https://github.com/blodytrav3l3r/Oferty_PV/commit/efedd8be1519e1ff5c7080a3dbf2af62ad662d70))
- **sales:** przeprojektowanie kafli ofert w kartotece - odznaki autora w osobnym rzedzie i wieksza typografia ([ba5e4e8](https://github.com/blodytrav3l3r/Oferty_PV/commit/ba5e4e8ed3273d9a6bb7edbba5edc7b066ecddf0))
- **studnie:** usprawnienia modulu excela - fill Ctrl+Enter, duplikacja Ctrl+D, szerokosci kolumn, tla bledow, wyszukiwarka ([aadd710](https://github.com/blodytrav3l3r/Oferty_PV/commit/aadd7105e510b312f7a0893d3b385080435f74e2))
- **studnie:** usprawnienia modulu excela - fill Ctrl+Enter, duplikacja Ctrl+D, szerokosci kolumn, tla bledow, wyszukiwarka ([3c3d29d](https://github.com/blodytrav3l3r/Oferty_PV/commit/3c3d29d7af2fc6839c058387ab35c58ea625126e))
- **ui:** in-app prompt zastepuje natywne popupy w calej aplikacji ([6b02ecb](https://github.com/blodytrav3l3r/Oferty_PV/commit/6b02ecb506e89f544dac5045a93cc1be91b82215))
- **ui:** spójne kontrole i koniec listy w kartotece i zleceniach ([f7e0f5b](https://github.com/blodytrav3l3r/Oferty_PV/commit/f7e0f5b89e579477fd3d7e4e6ef2986dc65ef857))

### Bug Fixes

- **auth:** cookie Secure wg rzeczywistego protokolu (req.secure) ([17f97a9](https://github.com/blodytrav3l3r/Oferty_PV/commit/17f97a984d2be69d7f8feccf004db37ebbb3260a))
- **encoding:** wykrywanie i naprawa mojibake UTF-8 + trwale zabezpieczenia ([eec8484](https://github.com/blodytrav3l3r/Oferty_PV/commit/eec848434c2e952f3c21205864b3a358cfbfbe91))
- **kartoteka:** self.escapeHtml -> escapeHtml w historii zmian ([700ed5b](https://github.com/blodytrav3l3r/Oferty_PV/commit/700ed5bb4b388fde18443fe3c22ae48667ec7cc2))
- **sales:** poprawa filtrow daty i synchronizacji UI w kartotece ofert ([26f4aa9](https://github.com/blodytrav3l3r/Oferty_PV/commit/26f4aa927ce3f026f5713a335fde59ce3d65ac2c)), closes [#26](https://github.com/blodytrav3l3r/Oferty_PV/issues/26)
- **security:** uszczelnienie xss w showtoast i oknie wydruku oferty ([ce2fc70](https://github.com/blodytrav3l3r/Oferty_PV/commit/ce2fc7024afe67a09406a550d25745344d0a3583))
- **studnie:** jednakowa pozycja wskaznika krokow kreatora na kazdej zakladce ([48e592f](https://github.com/blodytrav3l3r/Oferty_PV/commit/48e592f07ca8fd0056de89acde81f26f29c8ac6a))
- **studnie:** naprawy tabeli konfiguracyjnej studni (Excel) ([4828446](https://github.com/blodytrav3l3r/Oferty_PV/commit/4828446a1b40ed97b8dc8c2c4916c5a7294cfd75)), closes [#21](https://github.com/blodytrav3l3r/Oferty_PV/issues/21) [#33](https://github.com/blodytrav3l3r/Oferty_PV/issues/33) [S3/#29](https://github.com/S3/Oferty_PV/issues/29) [P1-1/#30](https://github.com/P1-1/Oferty_PV/issues/30) [S4/#31](https://github.com/S4/Oferty_PV/issues/31) [S1/#32](https://github.com/S1/Oferty_PV/issues/32) [S2/#28](https://github.com/S2/Oferty_PV/issues/28)
- **studnie:** porownanie ceny studni w groszach przy wykrywaniu zmiany ([6bad321](https://github.com/blodytrav3l3r/Oferty_PV/commit/6bad3218d3c61218b91cb2d6c360d51a83d020a4))
- **studnie:** wyszukiwarka w tabeli Excel szuka po numerze studni ([2c21f64](https://github.com/blodytrav3l3r/Oferty_PV/commit/2c21f6484c78f0f8ba2833b5442bfd3ea32d2df1))
- **ui:** jednakowa pozycja paska krokow kreatora w studniach i rurach ([9c44d07](https://github.com/blodytrav3l3r/Oferty_PV/commit/9c44d077cf21f87433f403aa4ddb1fb1c96bc913))
- **ui:** usuniecie zbednego przycisku kartoteka z pulpitu ([56718c4](https://github.com/blodytrav3l3r/Oferty_PV/commit/56718c432af315c527bc3ea2294ccd0cf72f71f0))

### [1.11.4](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.11.3...v1.11.4) (2026-08-07)

### Features

- **ai:** oznaczanie studni dobranych przez AI/ML + sekcja w dashboardzie ([7c543d9](https://github.com/blodytrav3l3r/Oferty_PV/commit/7c543d952b7f39b2e6b93c36ae31ffeaf3cd775d))
- **spa:** spójny pasek górny - stała szerokość logo, refaktor wskaźnika AI, retencja modeli ML ([3265aff](https://github.com/blodytrav3l3r/Oferty_PV/commit/3265aff9febcd646050e9dbd4ca57506db227806))

### Bug Fixes

- **admin:** estetyka dashboardu AI/ML - siatki 2-rzedowe i ellipsis wartosci ([42ff11d](https://github.com/blodytrav3l3r/Oferty_PV/commit/42ff11d405f0b13ddc2433d6f2c5ce17d571f2fa))
- **ml-dashboard:** rate limit na settings, wspólny fetchJson, loading state ([506e38c](https://github.com/blodytrav3l3r/Oferty_PV/commit/506e38c9dc69402d6e3d2634400be3dc2a2e61af))
- **ml:** czysta semantyka etykiet, scentralizowana inwalidacja cache i spójność cech train/serve ([5580abe](https://github.com/blodytrav3l3r/Oferty_PV/commit/5580abe5d481cc0580accad3ddfaef378764ffa6))
- **ml:** czytelny opis limitu retencji modeli w panelu AI ([fa72a08](https://github.com/blodytrav3l3r/Oferty_PV/commit/fa72a0889603db4d921cf2be8914f87ae235b52f))
- **ml:** nagłówki auth w fetch'ach AI/ML + guardy jakości telemetrii ([b84b240](https://github.com/blodytrav3l3r/Oferty_PV/commit/b84b2409a2c381b9f4fc2de453273df3bbe04ca4))
- **ml:** poprawna obsluga 503 w fetchJson - komunikat o braku modelu ML zamiast bledu serwera w Feature Importance ([36c9fd6](https://github.com/blodytrav3l3r/Oferty_PV/commit/36c9fd606f1a245048d7bc2809ad0fe0fbf7d1b0))
- **ml:** usunięcie train/serve skew cech ML i anti-poisoning rewardów ([657366e](https://github.com/blodytrav3l3r/Oferty_PV/commit/657366e613ee98f44a18805faa7b612cb3ef5ebd))
- **studnie:** proxy window.studnieProducts na zmienna modulowa ([e39be2a](https://github.com/blodytrav3l3r/Oferty_PV/commit/e39be2aa7626df24fea3589ec7bf78567dddbe4e))
- **studnie:** uczciwe AUTO_AI i realne cechy w dual-rankingu AI ([249e538](https://github.com/blodytrav3l3r/Oferty_PV/commit/249e538cad486b86085545fbbbfe8e19b83a04f2))
- **ui:** wyrownanie wysokosci kafli nawigacji w naglowku ([726dd58](https://github.com/blodytrav3l3r/Oferty_PV/commit/726dd58ecefd7ee8ef5b508cdb7036f35b9874dc))

### [1.11.3](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.11.2...v1.11.3) (2026-08-06)

### Bug Fixes

- **ml:** naprawy dashboardu AI/ML po audycie (skew etykiet, security, UI) ([e3959ac](https://github.com/blodytrav3l3r/Oferty_PV/commit/e3959ac749a371dabd723a76ffc5b37945efc0ea))

### [1.11.2](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.11.1...v1.11.2) (2026-08-06)

### Features

- **ml:** audyt v6 (24 cechy) + domkniecie planu remediacji ([6c7a40a](https://github.com/blodytrav3l3r/Oferty_PV/commit/6c7a40a3f77850064e68912abb0c71391c7e2066))

### Bug Fixes

- **security:** audyt - XSS, build frontendu i walidacja dat ([deeb32a](https://github.com/blodytrav3l3r/Oferty_PV/commit/deeb32aee062b5ce0bda8efa335403d56763d5b7)), closes [#24-26](https://github.com/blodytrav3l3r/Oferty_PV/issues/24-26)
- **security:** naprawa XSS, rate-limit i sprzatanie po audycie ([3eb1897](https://github.com/blodytrav3l3r/Oferty_PV/commit/3eb1897f8c27c26a923a57a658e193acdbf0da5e))
- **version:** regex auto-docs-version lapie format **Wersja:** 1.11.1 ([b24605d](https://github.com/blodytrav3l3r/Oferty_PV/commit/b24605de83e36af22ff0f3e580726be9708ef39e))

### [1.11.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.11.0...v1.11.1) (2026-08-05)

### Bug Fixes

- **build:** wyjscie Vite do osobnego katalogu dist-web ([716eea6](https://github.com/blodytrav3l3r/Oferty_PV/commit/716eea63798650c371bc7a08edbfa52a4ed16b78))
- **dev:** naprawa wait-and-start - /health, PORT z env, kill childa ([7e36c06](https://github.com/blodytrav3l3r/Oferty_PV/commit/7e36c0605f23a0c57d030587333e9da497ddad49))
- **docker:** seed przy pustej bazie, wymagany DEFAULT_ADMIN_PASSWORD, bez npm prune --production ([0d5acc7](https://github.com/blodytrav3l3r/Oferty_PV/commit/0d5acc7932068dc586605c0c88aa6112e93cccf2))
- **start:** graceful shutdown, EADDRINUSE, NODE_ENV=production w prod ([adcfa9a](https://github.com/blodytrav3l3r/Oferty_PV/commit/adcfa9a7b63d51ff2f26f7ab36b870eec11bb4df))

## [1.11.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.10.0...v1.11.0) (2026-08-05)

### Features

- **build:** wersja w plikach bat z auto-aktualizacja przy release ([845c242](https://github.com/blodytrav3l3r/Oferty_PV/commit/845c242979ef811ccd17acab963961478a246eb6))
- **ml:** seed startowego modelu, cache batch predict, sliding window AUC z auto-rollbackiem i feature importance ([0a3292a](https://github.com/blodytrav3l3r/Oferty_PV/commit/0a3292a91f79d175a00fd8b5d3131fecce8863e1))
- **offer:** uproszczenie sekcji Dane klienta i oferty ([d87944b](https://github.com/blodytrav3l3r/Oferty_PV/commit/d87944b3d1b5809a0cd46b8b3c4fae284bfc3ddb))
- **print:** wydruk laczny z filtrami i kategoriami, pelne uwagi z franco per sekcja ([cbb2e73](https://github.com/blodytrav3l3r/Oferty_PV/commit/cbb2e73051646cb02513dc2cbb3d85e489a1f7bf))
- **security:** CSP Faza 1 - nonce middleware, Content-Security-Policy-Report-Only i endpoint raportow violacji ([6d0b179](https://github.com/blodytrav3l3r/Oferty_PV/commit/6d0b1799be7219f135fec416e9a1d0347ad0db78))
- **telemetry:** deduplikacja AUTO_JS, naprawa okna treningowego ML i diagnostyka braku wzorcow ([c905934](https://github.com/blodytrav3l3r/Oferty_PV/commit/c905934689d5cd10bcedd5149324032eacc48a8a))

### Bug Fixes

- **excel:** nieprzezroczyste tlo sticky kolumn przy poziomym scrollu ([b74bcca](https://github.com/blodytrav3l3r/Oferty_PV/commit/b74bcca07c651e5e6ba20b4c44999ab87964072b))
- **print:** puste pola ofert w wydruku laczanym, automatyczne odswiezanie listy po zmianie daty ([ef9f4be](https://github.com/blodytrav3l3r/Oferty_PV/commit/ef9f4bed063148d455647d0346114a60263889de))
- **print:** wpisywalne pola ofert zamiast listy w wydruku laczanym, usuniecie filtra numeru ([db74990](https://github.com/blodytrav3l3r/Oferty_PV/commit/db74990959fee4333e53ebf6521648771b9de13d))
- **studnie:** blokada edycji studni w Excelu przy PZ accepted i zamowieniu ([ab7cc9c](https://github.com/blodytrav3l3r/Oferty_PV/commit/ab7cc9c90386c31bd9b076ade932745418c26337))
- **style:** podmiana niedefiniowanych tokenow --primary-alpha i --muted ([2063372](https://github.com/blodytrav3l3r/Oferty_PV/commit/20633724315ebe69534c9df66dc4880a3f5f50ca))
- **style:** redukcja unikalnych kolorow do 307 (tokens, alfa-rounding) ([7146343](https://github.com/blodytrav3l3r/Oferty_PV/commit/71463439bd46f19e8b574d9233b99707869c582d))
- **telemetry:** auto-heal indeksow dedup i wyszukiwania pełnotekstowego, kanoniczny dedup AUTO_JS, wykrywanie zmian cen w telemetrii, aktualizacja dokumentacji schematu bazy ([fe1679f](https://github.com/blodytrav3l3r/Oferty_PV/commit/fe1679ff06b67bfd4892645a226bd4aee41b07e7))

## [1.10.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.9.1...v1.10.0) (2026-08-03)

### Features

- **studnie:** szersze i wyższe okno przeliczania oferty (980px, 75vh) ([cca9b59](https://github.com/blodytrav3l3r/Oferty_PV/commit/cca9b593948daa0bdcbf1a383053073668ee04fb))

### [1.9.1](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.9.0...v1.9.1) (2026-08-03)

### Features

- **cenniki:** dodano mechanizm przenoszenia cen przez price_defaults.json ([4969381](https://github.com/blodytrav3l3r/Oferty_PV/commit/49693810aad47efd00eec82df67ae1ff923c6368))
- **import-export:** przycisk Import XLSX w kartotece i naprawa wyszukiwania ofert ([10b213e](https://github.com/blodytrav3l3r/Oferty_PV/commit/10b213e054258eee31b5311f4ffd70d98cad0e4b))
- **price:** seed_*.json aktualizowany przy zapisie cennika domyslnego ([f69847f](https://github.com/blodytrav3l3r/Oferty_PV/commit/f69847ff1934a11d4d0c9fa32cb441930de59bc1))
- **pricing:** migracja cenników z settings JSON do tabel Prisma ([f943309](https://github.com/blodytrav3l3r/Oferty_PV/commit/f9433096aee1e918ee3e5e1b4017d1b1880bbb28))
- **pricing:** ujednolicenie systemu cenowego rury/studnie/PRECO ([4fcad33](https://github.com/blodytrav3l3r/Oferty_PV/commit/4fcad3371796df3bced668f67e6316a8c512eda0))
- **remediation:** 11.5 Record<string,unknown> -> SearchOfferRowMapped ([6f479f7](https://github.com/blodytrav3l3r/Oferty_PV/commit/6f479f77513f573997a613aee1dec5bf30b2cfd1))
- **remediation:** faza4 as any, sekcja10 buildBaseOfferDoc, sekcja11 dead code + listener cleanup ([4508aa0](https://github.com/blodytrav3l3r/Oferty_PV/commit/4508aa08ed98071cd42daef298ef3c4de968835b))
- **remediation:** usuniecie appState.js, aktualizacja planu ([0e43808](https://github.com/blodytrav3l3r/Oferty_PV/commit/0e4380856d11ed6963feb282e993c1749fb44e50))
- **security:** migracja HTTPS przez reverse proxy + secure cookie ([dc78506](https://github.com/blodytrav3l3r/Oferty_PV/commit/dc785063bea41196b124c7d5da69b03b4d3cf44d))
- **studnie:** blokada PZ draft w menedzerze przejsc (przejscia studni) ([9ccf30c](https://github.com/blodytrav3l3r/Oferty_PV/commit/9ccf30ccbeca0e7b58464d356c20ab325217afb4))
- **studnie:** blokada studni z zamowieniem/PZ w globalnym przeliczeniu oferty ([babdbd1](https://github.com/blodytrav3l3r/Oferty_PV/commit/babdbd12b2c5a80a625f8495cf7135f59523bf76)), closes [#23](https://github.com/blodytrav3l3r/Oferty_PV/issues/23)
- **studnie:** blokada usuwania ofert, zamowien i elementow z zleceniami produkcyjnymi ([ae57cbc](https://github.com/blodytrav3l3r/Oferty_PV/commit/ae57cbc4525d4909b36abd57a265e89ff3f00318))
- **studnie:** dennicy DN1000/DN1200 w palecie studni stycznych zgodnie z wybrana redukcja ([cb784b2](https://github.com/blodytrav3l3r/Oferty_PV/commit/cb784b2291420a99557f513d4540c37b8cbdde15))
- **studnie:** oznaczenie bledow konfiguracji studni w zakladce Oferta ([1315204](https://github.com/blodytrav3l3r/Oferty_PV/commit/1315204a7dff06471366603fe6a02b1ea141d87c)), closes [#7](https://github.com/blodytrav3l3r/Oferty_PV/issues/7)
- **tech-debt:** Sekcja 11 cz.1 - pricingCalculator, event listener cleanup, Record→types ([337fdad](https://github.com/blodytrav3l3r/Oferty_PV/commit/337fdadd1ffdf47d0e4c8da2c1d8503ab3138736))
- **tech-debt:** Sekcja 11.1 solverHeuristics - wydzielono 6 czystych funkcji ([d8da1de](https://github.com/blodytrav3l3r/Oferty_PV/commit/d8da1de3f95b9f82d59819539cc46683ab3f3424))
- **ui:** ukrycie spinnerow w polach number i auto-zaznaczanie po focusie ([5aa3291](https://github.com/blodytrav3l3r/Oferty_PV/commit/5aa3291bb42a2793f9b1507d4b1eaf03fc41067d))

### Bug Fixes

- **auth:** przywrocenie token w body odpowiedzi logowania ([97f1ba4](https://github.com/blodytrav3l3r/Oferty_PV/commit/97f1ba48c72508939740a50deb1e0d0eb5a6efa9))
- **cennik:** dodanie brakujacej klasy js-modal-overlay w popupie dodawania produktu ([a063744](https://github.com/blodytrav3l3r/Oferty_PV/commit/a063744c8ad0e8312a295929d13717376b46a67e))
- **content:** poprawny opis branzy - kanalizacja, studnie, rury betonowe ([021d585](https://github.com/blodytrav3l3r/Oferty_PV/commit/021d585bcbfd0de14f60eb8a65cd9dde7d034dfe))
- **crud:** naprawa CRUD ofert - obsługa błędów wyszukiwania, return w DELETE, obsluga 500 we frontendzie ([f9c5703](https://github.com/blodytrav3l3r/Oferty_PV/commit/f9c5703f5bfdd2c395a81ae3b0543870f9ea589c))
- **data:** poprawka przeskalowanych cen w seed_preco.json i seed_studnie.json ([57bc7c7](https://github.com/blodytrav3l3r/Oferty_PV/commit/57bc7c749091db50bf3e941136f2b869fb5bb8c9))
- **deploy:** kompleksowa naprawa procesu przenoszenia aplikacji na nowy komputer ([93bc361](https://github.com/blodytrav3l3r/Oferty_PV/commit/93bc361419e10c430560aa8905eb94e001a564be))
- **deploy:** poprawki po weryfikacji subagentow ([464c37d](https://github.com/blodytrav3l3r/Oferty_PV/commit/464c37d51969abd8c37cc86e47e4d20e1cf5efa6))
- **deploy:** usuniecie cd w ensure-db.bat lamalo CWD dla start.bat ([748a0ce](https://github.com/blodytrav3l3r/Oferty_PV/commit/748a0ced4a5574a8cb0758cd8b1f476fd4b740b1))
- **encoding:** naprawa kodowania UTF-8 i dodanie stalych zabezpieczen ([8df209d](https://github.com/blodytrav3l3r/Oferty_PV/commit/8df209d0db79a4f46aba1b3025a6abff807b57ce))
- **encoding:** naprawa nieprawidlowego UTF-8 w 6 plikach partials studnie ([aefe2b5](https://github.com/blodytrav3l3r/Oferty_PV/commit/aefe2b505960fde76e2e23193020a02cacc4fea6))
- **excel:** flaga niezapisanych zmian dla sciezek bez odswiezenia ([5db8dd3](https://github.com/blodytrav3l3r/Oferty_PV/commit/5db8dd377f8592779b60a2c8ffd42e72ba87504f))
- **excel:** konwersja krag/krag_ot bez duplikacji i z odswiezeniem komorek ([74e9f49](https://github.com/blodytrav3l3r/Oferty_PV/commit/74e9f496f618e53e75031664392a1046fc93c1bc))
- **excel:** kopiowanie i wklejanie pomijaja wiersze ukryte filtrem ([#19](https://github.com/blodytrav3l3r/Oferty_PV/issues/19)) ([a152e10](https://github.com/blodytrav3l3r/Oferty_PV/commit/a152e10738290d7d35c578f20b43d921d4967f44))
- **excel:** krag/krag_ot bez sumowania w studni bez otworu (edge case [#20](https://github.com/blodytrav3l3r/Oferty_PV/issues/20)) ([ee41c0c](https://github.com/blodytrav3l3r/Oferty_PV/commit/ee41c0c209a3862bbd22e5c23b57c21d2f477a1f)), closes [#2](https://github.com/blodytrav3l3r/Oferty_PV/issues/2)
- **excel:** nawigacja w ukladzie tablicy i poziomy scroll ([cbd2f02](https://github.com/blodytrav3l3r/Oferty_PV/commit/cbd2f02845186aa77d8e861bb623f42bb1d3c5c8))
- **excel:** potwierdzenie niezapisanych zmian przy zamknieciu modala ([3a07176](https://github.com/blodytrav3l3r/Oferty_PV/commit/3a07176150b6f87b3972da19981222a0d65d553e))
- **excel:** race condition przy podwojnym zamknieciu modala (dirty) ([05cf07b](https://github.com/blodytrav3l3r/Oferty_PV/commit/05cf07b605f951b7427891fc9cc6659aac9bf156))
- **frontend:** rozwiazanie pre-istniejacych bledow typecheck i ESLint ([f6ff191](https://github.com/blodytrav3l3r/Oferty_PV/commit/f6ff191f9a4dd1b95fc468259c7046cd583a8ac1))
- **install:** dodano .env check i kopiowanie z .env.example ([e062616](https://github.com/blodytrav3l3r/Oferty_PV/commit/e062616a8401128eb3b4acb7e009def4a804b5d5))
- **install:** pokazywanie bledow seeda zamiast ukrywania ich w nul ([6a243cd](https://github.com/blodytrav3l3r/Oferty_PV/commit/6a243cda4f0e1046bdfee479d70ff11d062959a1))
- **migrations:** dodanie brakującej migracji synchronizującej schema.prisma z bazą ([df43732](https://github.com/blodytrav3l3r/Oferty_PV/commit/df4373245da3cdfc02607af97c79bd10028915b5))
- **migrations:** naprawa tabel PRECO - zgodnosc schema.prisma z migracjami ([7643373](https://github.com/blodytrav3l3r/Oferty_PV/commit/76433735c4118a34dea4485299b9f5c59c3b7403))
- **offers:** filtr typu w wyszukiwarce ofert (rury/studnie) i testy regresyjne ([f3627d0](https://github.com/blodytrav3l3r/Oferty_PV/commit/f3627d0942c2c30c8ac0c8399ee07cdc035eda69))
- **partial-loader:** replace sync XHR with async fetch ([768f19e](https://github.com/blodytrav3l3r/Oferty_PV/commit/768f19eb89f6ad0a780f18374476ff23ad5ed617))
- **preco:** zakresy per DN z dodaniem wellDn do PrecoZakresy ([e4c3a8e](https://github.com/blodytrav3l3r/Oferty_PV/commit/e4c3a8e2324ddcd558210527689be9d9aa028c8c))
- **price:** doprecyzowanie opisu przycisku Zapisz domyslne ([6c66522](https://github.com/blodytrav3l3r/Oferty_PV/commit/6c665225c90f0920cda7fbc1e82ed6feab680820))
- **pricelist:** poprawki bezpieczenstwa i niezawodnosci przyciskow cennika ([82317e8](https://github.com/blodytrav3l3r/Oferty_PV/commit/82317e88f358e2189414f4b3cffcc45dcc5b4a0f))
- **remediation:** sekcje 2-8 planu naprawczego ([0dbcc46](https://github.com/blodytrav3l3r/Oferty_PV/commit/0dbcc461aad4afdd7ad3327d205cbd2b08222a1d))
- **remediation:** XSS (escapeHtml), usuniecie api.js, auth token, var->const, PEHD filter ([799ac55](https://github.com/blodytrav3l3r/Oferty_PV/commit/799ac551a0e00dcfb4d417b478547abff0080f82))
- **security:** domyslny HOST=127.0.0.1, TRUST_PROXY, HSTS spójny z Caddy ([4797dff](https://github.com/blodytrav3l3r/Oferty_PV/commit/4797dff3529c61671d21018a9ed74f09c029d490))
- **security:** krytyczne XSS — escapeHtml w 5 plikach ([845b018](https://github.com/blodytrav3l3r/Oferty_PV/commit/845b0184a54cf22377d46acb2daa6285634c089d))
- **start.bat:** wymuszenie NODE_ENV=development w trybie dev, poprawka domyslnej wartosci w .env.example ([9bc549c](https://github.com/blodytrav3l3r/Oferty_PV/commit/9bc549c6b66561b503109f6201a29754681b48fb))
- **studnie:** aktywna komorka widoczna przy nawigacji strzalkami (scroll poziomy pod sticky kolumnami) ([9cc5956](https://github.com/blodytrav3l3r/Oferty_PV/commit/9cc5956f79138e9b4f6e20c031d512c8ee7f5361))
- **studnie:** brakujace height w auto-kafelku przeliczania globalnego ([dfece8f](https://github.com/blodytrav3l3r/Oferty_PV/commit/dfece8fbe35471f2ac5e300ce2cc4aeae935bca2))
- **studnie:** dennicy na stycznej traktowane jak na dennicy - overlap 100mm ([f986b8b](https://github.com/blodytrav3l3r/Oferty_PV/commit/f986b8baef5bc92718111dd7c44d07f28d1b652c))
- **studnie:** dopasowanie kolumn i rozmiaru popupu Wybor kolumn Excel do tekstu i ekranu ([797e635](https://github.com/blodytrav3l3r/Oferty_PV/commit/797e63577d5932903be273dfa3baa3b8721aec99))
- **studnie:** doplata PEHD z seeda + respektowanie wymuszonego zakonczenia ([f2895d1](https://github.com/blodytrav3l3r/Oferty_PV/commit/f2895d1b70f3ec3ae66d625c872f28cfbd5b509d))
- **studnie:** kafelki zakończeń dla stycznej w globalnym przeliczaniu oferty ([c6c7898](https://github.com/blodytrav3l3r/Oferty_PV/commit/c6c7898212d6b4ea0e495dfa3ac8bdbcca36ad1a))
- **studnie:** naprawa bledow wykrytych w analizie modulu excel ([edeb791](https://github.com/blodytrav3l3r/Oferty_PV/commit/edeb79169193a271376b7771d49bb8531909f80b))
- **studnie:** odswiezanie bledow konfiguracji w czasie rzeczywistym ([8149f19](https://github.com/blodytrav3l3r/Oferty_PV/commit/8149f19aab7b462e25395cfdac766ef085449c39))
- **studnie:** poprawa naglowkow krag_ot (z otworem), escapeHtml w tabeli Excel i dane KDB-25-75-OT ([3a0cf8d](https://github.com/blodytrav3l3r/Oferty_PV/commit/3a0cf8d4edc4fc733b7eba41b4c0356568d828b4))
- **studnie:** poprawny DN w kolumnach redukcji i wybor redukcji bez przejscia przez Brak ([fa367de](https://github.com/blodytrav3l3r/Oferty_PV/commit/fa367de41a0b3ac576043f1cfd0b8386b2fa0b33))
- **studnie:** przywrocenie kregow i dennic w tabeli Excel stycznych (DN1000/DN1200) ([91cce0c](https://github.com/blodytrav3l3r/Oferty_PV/commit/91cce0c1ec433c4caa8dfee63800102d7917d5e7))
- **studnie:** regresja krag/krag_ot - kasowanie kregu wierconego przy edycji ilosci ([4d397f1](https://github.com/blodytrav3l3r/Oferty_PV/commit/4d397f192803f68b6ff7623e642695aea97a794c))
- **studnie:** styczne ukrywa korpus (dennica/krag/krag_ot) w tabeli Excel ([584ceea](https://github.com/blodytrav3l3r/Oferty_PV/commit/584ceea157b1058605a1dffc8168d6487520435d))
- **studnie:** ukrycie kolumn glownych w tabeli Excel stycznych przy aktywnej redukcji DN1000/DN1200 ([055d0a6](https://github.com/blodytrav3l3r/Oferty_PV/commit/055d0a6c3cf4c250ee30f9bd73729c7f464a4f57))
- **studnie:** walidacja rzednej wlaczenia przejscia i duplikatow numerow studni ([0b6fc7c](https://github.com/blodytrav3l3r/Oferty_PV/commit/0b6fc7c52ebdeea8189ce8cd73015f21633e5bac))
- **zlecenia:** podwojne WHERE dla nie-adminow i AND po FROM w wyszukiwarce zlecen produkcyjnych ([8d64bf6](https://github.com/blodytrav3l3r/Oferty_PV/commit/8d64bf64244ea4efac2142d71e74d5567571468c))

## [1.9.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.8.0...v1.9.0) (2026-07-21)

### Features

- **ai-ml:** kompleksowa naprawa modulu AI/ML ([1ea8d64](https://github.com/blodytrav3l3r/Oferty_PV/commit/1ea8d64735797c220332cd09d00dac564c72e93c))
- **docs:** automatyczna generacja dokumentacji — OpenAPI, ERD, TypeDoc, skrypty npm ([31aceca](https://github.com/blodytrav3l3r/Oferty_PV/commit/31aceca21d78721aaaf4b7ce00f0688e6197beec))
- **studnie:** faza 0 - header partial + partialLoader ([c914d5e](https://github.com/blodytrav3l3r/Oferty_PV/commit/c914d5e7d5ca03d5fabd251df64d2071e737fb83))
- **validators:** podzial offerSchemas.ts na productSchemas + orderSchemas ([f893d9f](https://github.com/blodytrav3l3r/Oferty_PV/commit/f893d9f1d787c3e8310dbe8ed14db18d9632dec2))

### Bug Fixes

- **ai:** naprawa LearningEngine — zapis wasModified, originalConfig i finalConfig ([74b1ef1](https://github.com/blodytrav3l3r/Oferty_PV/commit/74b1ef13f783fc17dc2b22c198071d162d283dce))
- **bat:** naprawa skryptow startowych - wait-and-start.mjs czyta PORT z .env, dev.bat usuniete nawiasy z echo, build.bat bez wyciszania, start.bat i prod.bat z weryfikacja builda ([08d3811](https://github.com/blodytrav3l3r/Oferty_PV/commit/08d3811c388972685edde3e88e82b9a282e99c19))
- **build:** kopiuj generated/prisma do dist po tsc ([a906490](https://github.com/blodytrav3l3r/Oferty_PV/commit/a906490ae15add6a711ba1ffd2e5605d7f23a8e4))
- **install:** auto-kopiowanie .env, poprawki bat, walidacja startupu ([244b744](https://github.com/blodytrav3l3r/Oferty_PV/commit/244b744adf45c074fd3e7a84471a047bb69ebc50))
- **partialLoader:** przeniesienie na koniec body ([3d814a7](https://github.com/blodytrav3l3r/Oferty_PV/commit/3d814a70f09ae7374dd727329a2c2402a971d12e))
- **sales:** dodanie importu storageService w pvSalesActions.js ([9a124f6](https://github.com/blodytrav3l3r/Oferty_PV/commit/9a124f6a3df6a213a8c45295781dde6008614da2))
- **studnie:** add missing script tags for Phase 2 split modules ([9fb6ce0](https://github.com/blodytrav3l3r/Oferty_PV/commit/9fb6ce0a9ded3e6df2766d265bac08315f365a9e))
- **studnie:** min-height 0 na [data-partial], naprawa kodowania UTF-8 ([c0e7b34](https://github.com/blodytrav3l3r/Oferty_PV/commit/c0e7b3476af41ed0aeddbe2a6af52e770796ed01))
- **studnie:** podlaczenie orphaned partiali offer.html i pricelist.html ([582353a](https://github.com/blodytrav3l3r/Oferty_PV/commit/582353a356ab599d921a276d12c4e48e596f319e))
- **tests:** update regression tests to match refactored file structure ([838c1a3](https://github.com/blodytrav3l3r/Oferty_PV/commit/838c1a3818db73505686bf9b11c41b9302c967bb))

## [1.8.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.7.0...v1.8.0) (2026-07-19)

### Features

- **studnie:** add Excel column visibility popup with DN grid and persistence ([62ae04d](https://github.com/blodytrav3l3r/Oferty_PV/commit/62ae04ddb7838112abcea40b9ebf0c269374403f))
- **studnie:** powiaz widocznosci przejsc z Excelem ([7484699](https://github.com/blodytrav3l3r/Oferty_PV/commit/7484699b25fe63621082a96cf6baac22eac7fb9d))

### Bug Fixes

- **studnie:** poprawki UI listy studni i lock toasty ([277b739](https://github.com/blodytrav3l3r/Oferty_PV/commit/277b739531d49ce608cdebf67cd0028c2cc40f67))
- **studnie:** wizualny podziaL konusa na czesc stozkowa i pierscien laczacy ([8f04cea](https://github.com/blodytrav3l3r/Oferty_PV/commit/8f04cead465b505217054f0cb768890b9022bfab))

## [1.7.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.6.0...v1.7.0) (2026-07-19)

### Features

- **clients:** dodanie numeru klienta (clientNumber) w calym stacku ([63b0e35](https://github.com/blodytrav3l3r/Oferty_PV/commit/63b0e356e0f118ad7f6513d59fcd3c54cc77981e))
- **import-export:** eksport/import zamowien XLSX i JSON ([02703a1](https://github.com/blodytrav3l3r/Oferty_PV/commit/02703a1855e0a036dd78bd94fdc504293535a4c7))
- **kartoteka:** dodanie filtrow daty i uzytkownika z popoverem ([10df453](https://github.com/blodytrav3l3r/Oferty_PV/commit/10df453ef505964d393433ddd7ba5b8cd3b0384d))
- **kartoteka:** generalizacja notifyOrderMutation po kazdej mutacji zamowienia ([ab02ad2](https://github.com/blodytrav3l3r/Oferty_PV/commit/ab02ad258d00a839334447d4fd87ab7bffdeac2f))
- **kartoteka:** wyszukiwanie pełnotekstowe, naprawa widocznosci zamowien studni, numer klienta ([add9e82](https://github.com/blodytrav3l3r/Oferty_PV/commit/add9e829cbd176db9a191f08fd0742fd145e6b45))
- **rury:** zamowienia czastkowe — ilosciowe sledzenie i karta budowy ([64b120b](https://github.com/blodytrav3l3r/Oferty_PV/commit/64b120b1d23953582166dadf3c93f1e2e8af23e2))
- **studnie:** dodanie ikon cech studni w zestawieniu ofertowym ([70b6c99](https://github.com/blodytrav3l3r/Oferty_PV/commit/70b6c9947384004ebda37a0d78e06992398d19f8))
- **studnie:** dodanie ilości i średniej ceny studni w popup rabatów ([4ffdb07](https://github.com/blodytrav3l3r/Oferty_PV/commit/4ffdb07835d181cd00af5ab8b26cbbff55199e88))
- **zlecenia:** skalowanie kartoteki zlecen produkcyjnych - search API, cursor pagination, cache ([15fa4d9](https://github.com/blodytrav3l3r/Oferty_PV/commit/15fa4d9d26b49997db763428860186ca428e5268))

### Bug Fixes

- **kartoteka:** brakujacy skrypt pvSalesHelpers.js w kartoteka.html - ReferenceError: openPrintModal is not defined ([e9ea7fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/e9ea7fa876f6ee3a44a146255a079e807eb60dd4))
- **kartoteka:** jednolity rozmiar ikon i przyciskow w trybie kompakt ([d0037f9](https://github.com/blodytrav3l3r/Oferty_PV/commit/d0037f9a30ac250f155e438f241f18f4b6ea6ee2))
- **kartoteka:** loadOrdersMap w tle nie blokuje renderowania ([3ad34fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/3ad34fa0e6a71c9b43e867239667229629d06131))
- **kartoteka:** naprawa bledow z analizy statycznej - faza 1-5 ([04a3bf2](https://github.com/blodytrav3l3r/Oferty_PV/commit/04a3bf2ccf233b317b23146f8f5a7c0955285823))
- naprawa zniekształconych polskich znaków w komentarzach i usunięcie BOM z dokumentacji ([27e1636](https://github.com/blodytrav3l3r/Oferty_PV/commit/27e1636c6bdb427755bd3080a9a7da20e593991f))
- przeniesienie let anyRed poza blok if (ReferenceError) ([21cc339](https://github.com/blodytrav3l3r/Oferty_PV/commit/21cc3391ef6ec075ca6cdc42ad4bc576622ae0c1))
- **studnie:** domyślnie ukryte typy przejść w konfiguratorze ([d63aa27](https://github.com/blodytrav3l3r/Oferty_PV/commit/d63aa27ece34e5fcdd2cd16ce41d62e7bdb416e8))
- **studnie:** naprawa przycisku run w excel - SVG 16x16 zamiast Unicode, fix podwójnego style ([4470f64](https://github.com/blodytrav3l3r/Oferty_PV/commit/4470f64fca8fc722c5f4074360275086322361ea))
- **studnie:** naprawa zniekształconych polskich znaków w karcie budowy ([affcdf4](https://github.com/blodytrav3l3r/Oferty_PV/commit/affcdf439d78da541565d66bd7cf0b94f157b860))
- **studnie:** pasek przewijania karty budowy przy krawedzi strony ([d45bfe6](https://github.com/blodytrav3l3r/Oferty_PV/commit/d45bfe61f3ba903c05804a6e5f66bf6ec4210dbf))
- **studnie:** przywrocenie oryginalnej struktury HTML w populateZleceniaForm ([059867d](https://github.com/blodytrav3l3r/Oferty_PV/commit/059867d28bb769987abecea42e606130e2cced57))
- **studnie:** scrollbar karty budowy - szerokosc 6px i scrollbar-width:thin ([0add25a](https://github.com/blodytrav3l3r/Oferty_PV/commit/0add25a04bed24f7db28831c62ece3732ce96735))
- **studnie:** timeout w DP ringOptimizer (250ms) i backtracking wellSolver (100ms) - zabezpieczenie przed zawieszeniem ([9446312](https://github.com/blodytrav3l3r/Oferty_PV/commit/9446312efcad0eedcd3e5f5d8b273d662f8f0b9e))
- **studnie:** zamiana ikon Lucide na badge tekstowe w zestawieniu ofertowym ([5947faf](https://github.com/blodytrav3l3r/Oferty_PV/commit/5947faf00322fd076251fb8c2196596625271198))
- **ui:** ujednolicono wysokość ikon w kaflach nawigacji (21x21px) ([6e89c04](https://github.com/blodytrav3l3r/Oferty_PV/commit/6e89c04d9a4690620cc798b8961e4138577c3fd1))

## [1.6.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.5.0...v1.6.0) (2026-07-15)

### Features

- **seed:** auto-sync seed JSON z baza danych po kazdej zmianie cennika ([2011d88](https://github.com/blodytrav3l3r/Oferty_PV/commit/2011d8896abf646b15b52dce2336b10c56f37a86))
- **studnie:** dymek z rozpiska obliczen wkładki PEHD - dno/sciany dla dennicy, kwadrat dla płyt ([e186577](https://github.com/blodytrav3l3r/Oferty_PV/commit/e18657734c4c12bf0083ce9271904b82d73d933b))
- **studnie:** uwzględnienie odpadu kwadratowego w wykroju wkładki PEHD dla elementów płytowych ([91ccc4a](https://github.com/blodytrav3l3r/Oferty_PV/commit/91ccc4a315f3f32d9590994edae12d5fbd5745e7))

### Bug Fixes

- **studnie:** odpad kwadratowy dna dennicy/stycznej - area dzielone na dno (x4/pi) + sciany (x1) ([a524e4a](https://github.com/blodytrav3l3r/Oferty_PV/commit/a524e4a1217e7fb939b20f739dd967184b2492f2))
- **studnie:** pierscien_odciazajacy bez wykroju kwadratowego - pierscien to nie plyta ([647a8e6](https://github.com/blodytrav3l3r/Oferty_PV/commit/647a8e615f48528ea203da23598e01c6efb4080e))

## [1.5.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.4.0...v1.5.0) (2026-07-07)

### Features

- **ml:** implementacja AI pipeline dla konfiguratora studni ([5fb0ff3](https://github.com/blodytrav3l3r/Oferty_PV/commit/5fb0ff30c9e62a53a09a833586c3ce41f1a1f28a))
- **telemetry:** konsolidacja telemetrii AI — usunięcie popupu, przekierowanie na Express, aktywacja zdarzeń ([b1156fc](https://github.com/blodytrav3l3r/Oferty_PV/commit/b1156fcbc4d2f1a7b714667cd29c878d68e3e125))

### Bug Fixes

- **audit): chunkowany cleanup logów + indeks createdAt; fix(ui:** PvImportExportToolbar TS error ([1dd0c12](https://github.com/blodytrav3l3r/Oferty_PV/commit/1dd0c12d50eae39e7bf040ddba675a3286c2fa7e))
- **studnie:** wyrównanie kolumn w pustym wierszu tabeli Excel — 5 gołych `<select disabled>` zastąpiono `_excelOverlaySelectHtml` z `disabled` ([#16](https://github.com/blodytrav3l3r/Oferty_PV/issues/16))

## [1.4.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.3.0...v1.4.0) (2026-07-06)

### Features

- **offers:** import/eksport oferty z feature flag ([3714b0a](https://github.com/blodytrav3l3r/Oferty_PV/commit/3714b0a17849d786b5bbc0a43aef7f81e8ecc1da))
- **seed:** dodanie skryptu normalize-seed-studnie.mjs do ujednolicania nazw pol w seed studni ([0477003](https://github.com/blodytrav3l3r/Oferty_PV/commit/047700342b78f6a623addea4d9ec872f9783607a))
- **studnie:** walidacja seed przy starcie backendu — wykrywa stare polskie klucze ([1ba201c](https://github.com/blodytrav3l3r/Oferty_PV/commit/1ba201cb15bf512c018c4f3df181652cec6c3560))

### Bug Fixes

- **api:** kolejność spread w ruryCrud — DB items mają priorytet nad JSON ([c155fe3](https://github.com/blodytrav3l3r/Oferty_PV/commit/c155fe3ec6a6ad1e87f3d97694bfecb889681c82))
- **rury:** eliminacja duplikacji zt i utraty transport zero ([5fc4d02](https://github.com/blodytrav3l3r/Oferty_PV/commit/5fc4d02ee4fcf56073278e092c67120053a40c31))
- **rury:** pehd w kolumnie nr_studni eksportu xlsx zewn ([de52a33](https://github.com/blodytrav3l3r/Oferty_PV/commit/de52a33f61690b976142d28e188e0758d292186f))
- **studnie:** export XLSX — well.config zamiast well.components ([6bfd7c0](https://github.com/blodytrav3l3r/Oferty_PV/commit/6bfd7c0d9a41e7a43e6cec9f0ddbeb2a0a518745))
- **studnie:** obsluga pustych zakladek DN w Excelu + skrocone etykiety uszczelek ([7c85cbf](https://github.com/blodytrav3l3r/Oferty_PV/commit/7c85cbfb683c4f179d5ec2a7442d643a3ac51713))
- **studnie:** przycisk Przelicz zamiast oninput dla ceny PEHD ([5e5ef2e](https://github.com/blodytrav3l3r/Oferty_PV/commit/5e5ef2e3eaa86b490b3d6e4a5fa7e1bf972d7790))
- **ui:** dodanie brakującej biblioteki SheetJS w kartoteka.html ([d6974c1](https://github.com/blodytrav3l3r/Oferty_PV/commit/d6974c1c86d287ea1dc3711afd2d808dc50d53c3))
- **ui:** naprawa kodowania polskich znaków we wszystkich HTML/CSS ([4428368](https://github.com/blodytrav3l3r/Oferty_PV/commit/4428368475f5dc1c895779ecb14d3ecd6df1974a))

## [1.4.0] — 2026-07-05

### Features

- **offers:** dodanie import/eksport ofert w kartotece (XLSX zewn. + JSON 1:1) ([plan](#))
    - Nowy toolbar w sekcji kartoteki z 4 przyciskami
    - Import XLSX z kolumnami: NUMER_OFERTY, INDEKS_CZESCI, ILOSC, CENA_JEDNOSTKOWA, RABAT i inne
    - Eksport XLSX do zewnętrznego systemu (ten sam format)
    - Eksport/Import JSON 1:1 z przenoszeniem oferty + zamówień między urządzeniami
    - Feature flag w tabeli settings (`feature_import_export_enabled`)
    - Obsługa konfliktów: Pomiń / Nadpisz / Utwórz kopię
    - Dennica: RABAT pusty, cena już po rabacie
    - Audit logging wszystkich akcji importu/eksportu
    - Dokumentacja usunięcia: `docs/import-export/REMOVAL-GUIDE.md`

## [1.3.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.2.0...v1.3.0) (2026-07-05)

### Features

- **studnie:** rozbicie wkładki PRECO na wszystkie elementy w zakładce Oferta ([69bfb53](https://github.com/blodytrav3l3r/Oferty_PV/commit/69bfb53d716b00937a89a3b3bf0d62074b5ee9a4))

### Bug Fixes

- **studnie:** przeniesienie nawigacji na koniec main ([195b5df](https://github.com/blodytrav3l3r/Oferty_PV/commit/195b5df2d03042088363c9037bb13a301b940984))

## [1.2.0](https://github.com/blodytrav3l3r/Oferty_PV/compare/v1.1.0...v1.2.0) (2026-07-05)

### Features

- **audit:** AI Learning System - full audit, fixes P1-P3, CI repair, 1299 tests ([41fe769](https://github.com/blodytrav3l3r/Oferty_PV/commit/41fe769f5c050c23e1cd42f39df29ff3a0d74f25))
- **studnie:** health check python backendu z animacja statusu ([0a8b0fa](https://github.com/blodytrav3l3r/Oferty_PV/commit/0a8b0fa05c0ea47bc55af1870de2094ef6e335c5))

### Bug Fixes

- **release:** aktualizacja regex changelog w check-version.mjs ([20cc300](https://github.com/blodytrav3l3r/Oferty_PV/commit/20cc300591f4cf17fe5b9b4f5d07fdaf18d2b7b3))
- **release:** usunieto auto-bump z commit-msg hook ([a0a2d66](https://github.com/blodytrav3l3r/Oferty_PV/commit/a0a2d66c6094c2ee69b80f5b4612b1b9a3832b7e))
- **studnie:** const visiblePrzejsciaTypes -> let (blokowal push) ([4f9b5db](https://github.com/blodytrav3l3r/Oferty_PV/commit/4f9b5db57999b2a0bc5367afc6a1d285677257b0))
- **ui:** unifikacja wersji w ui i race condition vite↔backend ([0631a5b](https://github.com/blodytrav3l3r/Oferty_PV/commit/0631a5bbbf6a70025fa1883bc2eac9e6a8dd0a1d))

## 1.1.0 (2026-07-04)

### Features

- add button to add transition columns in excel table ([4a29e31](https://github.com/blodytrav3l3r/Oferty_PV/commit/4a29e31e892635c98eac679a5e30f63a72c44183))
- add minus button to remove transition column ([51bdaaa](https://github.com/blodytrav3l3r/Oferty_PV/commit/51bdaaada7c153fcc2ebe8c79efe42d0aed3824f))
- AI Dashboard w glownym toolbarze SPA (admin/pro) ([80b5893](https://github.com/blodytrav3l3r/Oferty_PV/commit/80b5893836d0670b90d3a36104a11040f1659da4))
- **ai:** Learning Engine + Knowledge Base + Cron + Audit ([38463f1](https://github.com/blodytrav3l3r/Oferty_PV/commit/38463f108d7e05f2558457ed696c905d759dc738))
- color all tab headers with DN colors ([c5110e0](https://github.com/blodytrav3l3r/Oferty_PV/commit/c5110e07f94fb03315a38ebb8f12a325258b983a))
- color duplicate rows with DN color instead of red ([27e4466](https://github.com/blodytrav3l3r/Oferty_PV/commit/27e44660d38bd1eeed37dca23c813c98924a4ff7))
- **config:** add auto-bump version from conventional commits ([e1f8ee8](https://github.com/blodytrav3l3r/Oferty_PV/commit/e1f8ee8de0ba095e8edc82169ce461ca4c05b746))
- cross-diameter duplicate detection with colored badges ([50455d2](https://github.com/blodytrav3l3r/Oferty_PV/commit/50455d239de8f267b9dd733091f7806b680d96ae))
- excel table arrow navigation with auto-create ([09443da](https://github.com/blodytrav3l3r/Oferty_PV/commit/09443da6ce7eaed11ce86373e9c79358a3cd1376))
- **excel:** paste z Excela dokleja nowe wiersze gdy dane przekraczaja tabele ([ab91298](https://github.com/blodytrav3l3r/Oferty_PV/commit/ab9129899b409cda73173f72fbf9ed4f421450bf))
- **excel:** redukcja - elementy nadbudowy w tabeli ([ef6ffd2](https://github.com/blodytrav3l3r/Oferty_PV/commit/ef6ffd2b9f5149598d48d68b15a1664d9f734a5a))
- **graphify:** install graphify 0.9.5 skill + AGENTS.md for project-scoped knowledge graph ([137669c](https://github.com/blodytrav3l3r/Oferty_PV/commit/137669cbdb52607ab57e69549f683da2dc26a2f3))
- highlight duplicate well names in red in excel table ([55535ff](https://github.com/blodytrav3l3r/Oferty_PV/commit/55535ff9ce69a8c94a81bdea530f43858e9a99ce))
- improve excel popup ux ([315d983](https://github.com/blodytrav3l3r/Oferty_PV/commit/315d983f338152c16db5625c33cf269db1d3755e))
- inline parameter popup for each well in excel ([f132765](https://github.com/blodytrav3l3r/Oferty_PV/commit/f132765c02275d6ece64d0ed5d92ae13adc6b9d2))
- match popup rules to main configurator step3 ([bb4c944](https://github.com/blodytrav3l3r/Oferty_PV/commit/bb4c944d582e4b431960427046e0263946aedd42))
- move AI Dashboard button to top navigation bar ([2039ab6](https://github.com/blodytrav3l3r/Oferty_PV/commit/2039ab6f01cf4543ae02251102d55a117604d174))
- przenies wersje z stopki iframe do toolbara obok Wyloguj ([7ec96fb](https://github.com/blodytrav3l3r/Oferty_PV/commit/7ec96fb0db4ac5dd107e925de77140f1b9e7e317))
- **skills-v2:** Context Planner 6-stage pipeline - capabilities, utility score, typed deps, computed cost, classifier SO ([dbd856f](https://github.com/blodytrav3l3r/Oferty_PV/commit/dbd856fa826b90e15a05e9d68604e2009aa99988))
- **skills-v3:** provider pattern + feedback loop + utility recalc + 4 CLI cmds ([6e90d30](https://github.com/blodytrav3l3r/Oferty_PV/commit/6e90d301e4424b180ba581a790364502f608c6fb))
- **skills:** add js-yaml devDep + 5 npm run skills: scripts ([a4aacb8](https://github.com/blodytrav3l3r/Oferty_PV/commit/a4aacb85994e0ed58b8bcb96490ed6b5c6dd7f6f))
- **skills:** manifest-as-SSoT architecture with router, conventions-lite (3.9 KB) and skill-cli (validate/stats/cost/deps) ([e8097ce](https://github.com/blodytrav3l3r/Oferty_PV/commit/e8097ced9a66a3c435036182b9ebea7fe7a8a83e))
- skrypt budujacy offline bundle (dist-bundle/ + WITROS-Oferty-PV-Offline.zip) ([a8c7dbe](https://github.com/blodytrav3l3r/Oferty_PV/commit/a8c7dbef2557adcefeaece72a90fab58fa7699c2))
- skrypty instalacyjne i startowe (install/start dla Windows i bash) ([7abdc13](https://github.com/blodytrav3l3r/Oferty_PV/commit/7abdc132e3ee330f30db9434e0ea8feceb70d1a3))
- **studnie:** add arrow key navigation in Excel table ([20f37ed](https://github.com/blodytrav3l3r/Oferty_PV/commit/20f37ed86f7ba4a57e03f2ea4cb5e6cfdb925729))
- **studnie:** add empty row at bottom for direct well entry ([0b59a2d](https://github.com/blodytrav3l3r/Oferty_PV/commit/0b59a2d2fb36101d1f070264a163331fa82e7263)), closes [#0a0c10](https://github.com/blodytrav3l3r/Oferty_PV/issues/0a0c10)
- **studnie:** add Excel table modal for bulk well configuration ([a3e882b](https://github.com/blodytrav3l3r/Oferty_PV/commit/a3e882b0dfc5d0e60aab9747a34cd736593bdcfe))
- **studnie:** Excel modal next to diagram panel, no duplicated preview ([74bd03a](https://github.com/blodytrav3l3r/Oferty_PV/commit/74bd03ab70f2dfbbd3e18063406c6416b65fa486))
- **studnie:** responsive 3-column grid — clamp() + minmax(0,1fr) ([8c30aff](https://github.com/blodytrav3l3r/Oferty_PV/commit/8c30aff8e7f8bfd75c5b627a72b6da7407720837))
- **studnie:** rewrite Excel table — all DN tabs visible, add well per tab, Excel-like styling ([0e9a740](https://github.com/blodytrav3l3r/Oferty_PV/commit/0e9a7409fa2bf2be25f32237acc13eb976bc37a4)), closes [#0e1017](https://github.com/blodytrav3l3r/Oferty_PV/issues/0e1017) [#11131](https://github.com/blodytrav3l3r/Oferty_PV/issues/11131)
- **studnie:** show all component types in Excel table ([455daab](https://github.com/blodytrav3l3r/Oferty_PV/commit/455daab29b7ed71963378c64b128cfc649f8d355))
- **telemetry:** kompletny system AI Learning Engine + Knowledge Base ([2cbf4b0](https://github.com/blodytrav3l3r/Oferty_PV/commit/2cbf4b0bf633be64aa19bf718142e41cf55e45e6))
- **telemetry:** pasywny system zbierania danych pod przyszle AI ([4b821b1](https://github.com/blodytrav3l3r/Oferty_PV/commit/4b821b1ea5d52a260564b6af862574fc45d4eda8))
- use tile-based param popup matching main config ([7ceb91d](https://github.com/blodytrav3l3r/Oferty_PV/commit/7ceb91d5dbbebe251565cae381d7e784ac90aeed))
- **version:** add Version Guardian agent + scripts/check-version + scripts/bump-version + post-commit hook ([b153987](https://github.com/blodytrav3l3r/Oferty_PV/commit/b1539871accdeb77e1377c92812c43d3dcec145e))
- **version:** dodaj skrypty version:check / version:patch / minor / major / set w package.json ([3f206eb](https://github.com/blodytrav3l3r/Oferty_PV/commit/3f206eb7907f6cf5a889c54202d642e7551a4575))
- wymuszenie app.html jako jedynego entry-point (redirect z modułów) ([52b0d9d](https://github.com/blodytrav3l3r/Oferty_PV/commit/52b0d9de5ea36cad5c5213b365486272a322e11e))

### Bug Fixes

- add missing dev:backend script for bat file ([51f768f](https://github.com/blodytrav3l3r/Oferty_PV/commit/51f768fdf437701b2863de82f6808ae8e2bba64a))
- add missing rules to excel - autolock, konus+pehd ([cde9f8c](https://github.com/blodytrav3l3r/Oferty_PV/commit/cde9f8c5c6eba5ec0884cf7e1ec030782a8f0e38))
- add missing section nav alias for spa iframe ([72a846b](https://github.com/blodytrav3l3r/Oferty_PV/commit/72a846b0798c85d7722cc8116b6026b29580f926))
- add onblur to name field to create well on cell change ([a346154](https://github.com/blodytrav3l3r/Oferty_PV/commit/a346154ba3c6f68956782e7a316f52a81ba8d199))
- AI Dashboard visibility for admin/pro roles ([f5e850a](https://github.com/blodytrav3l3r/Oferty_PV/commit/f5e850a2c9d2502d8357057acd7ece0ca48fa387))
- **ai:** montuj dashboard routes oraz CronService ([7c0eacb](https://github.com/blodytrav3l3r/Oferty_PV/commit/7c0eacbb335f7751ae09d405ac9df263409f65aa))
- align excel middle-item insertion with main config ([93700df](https://github.com/blodytrav3l3r/Oferty_PV/commit/93700df2bc3c631349cd998dc8f71e1aa32a755d))
- align table body with -/+ header columns ([3b3ab9a](https://github.com/blodytrav3l3r/Oferty_PV/commit/3b3ab9a7f2482196291aa450f6dfaea8975cad74))
- allow column removal when no wells exist ([1137782](https://github.com/blodytrav3l3r/Oferty_PV/commit/11377827cb58eb48d22301f4114a7e40bde855b4))
- also fix zlecenia container overflow blocking sticky ([9d88bc7](https://github.com/blodytrav3l3r/Oferty_PV/commit/9d88bc7154f223b212a45987ddbcbd971e0c3b5e))
- always visible action buttons + sticky sidebar ([cb47f06](https://github.com/blodytrav3l3r/Oferty_PV/commit/cb47f061c16c654f1888168634343ee4e434d21b))
- change const currentuser to let in studnie globals ([4b87405](https://github.com/blodytrav3l3r/Oferty_PV/commit/4b87405f117042ee60f55bdd27938305a9175fad))
- change const currentuser to let in studnie globals ([1a5aa48](https://github.com/blodytrav3l3r/Oferty_PV/commit/1a5aa48109d85687212b72f98ee9a44ece91213a))
- change const to let for reassigned variables in studnie ([0e6404c](https://github.com/blodytrav3l3r/Oferty_PV/commit/0e6404c16890ee7d8363b5323f3af33d3e5bd746))
- change remaining const to let for reassigned arrays ([35b3748](https://github.com/blodytrav3l3r/Oferty_PV/commit/35b3748b4bd933e4bb565063a035f8c66af1f4d0))
- change visiblePrzejsciaTypes const to let ([231db8b](https://github.com/blodytrav3l3r/Oferty_PV/commit/231db8b7c74238062d7369031957636b71af5423))
- completely remove tab duplicate badges ([842da57](https://github.com/blodytrav3l3r/Oferty_PV/commit/842da57473082fbb8a648a39025d09eab54789b9))
- compute dupNames locally in \_excelRenderTabs ([07f3148](https://github.com/blodytrav3l3r/Oferty_PV/commit/07f3148efeba0bbe020f6c2b0705cc9f8759cce3))
- **config:** add .mjs block, clean skill-cli ([8acaaae](https://github.com/blodytrav3l3r/Oferty_PV/commit/8acaaaeecee5828e49a46afd57531266e14e6da4))
- const isBackendOnline to let (pre-existing TS2588) ([3465857](https://github.com/blodytrav3l3r/Oferty_PV/commit/34658570d3bae851c5a66ddb052eb4cd650fb2d0))
- **css:** add missing --shadow variable to :root ([c051ef7](https://github.com/blodytrav3l3r/Oferty_PV/commit/c051ef7707ad919f847b85a9b37bbd3007ce647b))
- **css:** define .nav-btn base class for media query override ([7f8e096](https://github.com/blodytrav3l3r/Oferty_PV/commit/7f8e096cd85fceefb39dbfa46144dd0f9eee26ca))
- **css:** replace undefined --bg/--text with --bg-input/--text-primary ([f104292](https://github.com/blodytrav3l3r/Oferty_PV/commit/f1042928354c0f9f9a2feba17c6c24b7e3329cbe))
- **css:** resolve .action-btn conflict with style.css base ([e55f5f0](https://github.com/blodytrav3l3r/Oferty_PV/commit/e55f5f0b19c0c464dc0dace6fa046d1e2c36221d))
- **docker:** node 20→22, regenerowany package-lock ([79ec293](https://github.com/blodytrav3l3r/Oferty_PV/commit/79ec293893e88bfaace7e21d402299919c5c7e0d))
- **docker:** npm install zamiast npm ci (odporniejsze na cache buildera) ([0cb6170](https://github.com/blodytrav3l3r/Oferty_PV/commit/0cb6170a2e807250f6aab728a8df2b003da51a59))
- dont scroll/select new well row after creation from excel ([d338e29](https://github.com/blodytrav3l3r/Oferty_PV/commit/d338e2958c74c829c610f241f8adeadfb1b574e9))
- empty string in przejscia blocked column removal ([718776f](https://github.com/blodytrav3l3r/Oferty_PV/commit/718776fe86538e6fe82365939b42dc35cdf15e73))
- evaluate isActive in template literal for onmouseenter ([763b3e8](https://github.com/blodytrav3l3r/Oferty_PV/commit/763b3e8fb06485fb428579269cb899edb988c502))
- evaluate isDup isActive in template literal for onmouseenter ([b662142](https://github.com/blodytrav3l3r/Oferty_PV/commit/b6621429b160b1e6292e7ccf369e84943e50dd71))
- excel inserts components at correct position ([cb09962](https://github.com/blodytrav3l3r/Oferty_PV/commit/cb09962c1e98046c801d05cd6d00e88731d294c2))
- **excel:** \_excelUpdateHeaderProdCodes - target z well ([0453558](https://github.com/blodytrav3l3r/Oferty_PV/commit/04535584c0a90779221dcfd686de111f03e295c2))
- **excel:** \_excelUpdateHeaderProdCodes nie filtruje main kolumn ([a16851c](https://github.com/blodytrav3l3r/Oferty_PV/commit/a16851cdd9a5734d0499457960a94a8cc7414f99))
- **excel:** auto-dodawanie włazu dla wszystkich DN ([5c5daba](https://github.com/blodytrav3l3r/Oferty_PV/commit/5c5dabaaaf39e409b9e3e11399a251671a8c466f))
- **excel:** auto-konwersja krag↔krag_ot sumuje qty z istniejącym ([7967c9d](https://github.com/blodytrav3l3r/Oferty_PV/commit/7967c9dd6394bb67468287ca4b637161ccc8dc52))
- **excel:** auto-konwersja krag↔krag_ot wg przejść ([ffd5fd0](https://github.com/blodytrav3l3r/Oferty_PV/commit/ffd5fd0e9d26201dfa957852ff8e7428423cc469))
- **excel:** data-reddn dla kolumn redukcji w h3 ([11dab64](https://github.com/blodytrav3l3r/Oferty_PV/commit/11dab643d58e22afe59fad2238e7fb18b0640181))
- **excel:** dodanie redukcji dla zakladki Styczne ([ac756e8](https://github.com/blodytrav3l3r/Oferty_PV/commit/ac756e852fb4d31f562749ffe52d6f6f35fff7fa))
- **excel:** dynamiczna zmiana etykiet nadbudowy redukcji ([f174322](https://github.com/blodytrav3l3r/Oferty_PV/commit/f174322088c969e098637b79096db45769c0e304))
- **excel:** eliminacja duplikacji kolumn redukcji ([8e30711](https://github.com/blodytrav3l3r/Oferty_PV/commit/8e307110a758e85c87331f767e9c9260cdaf2151))
- **excel:** excelOnCompChange uzywa redDn dla kolumn redukcji ([9fc4a39](https://github.com/blodytrav3l3r/Oferty_PV/commit/9fc4a3960bca843c36232041a5d9ec4b3a802094))
- **excel:** filtrowanie produktow po DN dla kolumn redukcji ([0c1979c](https://github.com/blodytrav3l3r/Oferty_PV/commit/0c1979cd92881e56130a3199183524704f6301fe))
- **excel:** getHasReduction wyklucza DN1000 ([1b349bf](https://github.com/blodytrav3l3r/Oferty_PV/commit/1b349bfdbfd5808fab16be7390b431dc380af67d))
- **excel:** jedna para kolumn nadbudowy z dynamiczna zmiana ([8b20a48](https://github.com/blodytrav3l3r/Oferty_PV/commit/8b20a4811ae5ba7fe5feeb4c6d5d11c7abab30ad))
- **excel:** kolumny nadbudowy redukcji zawsze dla DN>=1200 ([08a1ca9](https://github.com/blodytrav3l3r/Oferty_PV/commit/08a1ca97f806150df912f6d89f50b1f9f9398852))
- **excel:** kolumny nadbudowy zmieniaja sie dynamicznie ([3f9241f](https://github.com/blodytrav3l3r/Oferty_PV/commit/3f9241fccd86ada0846add711ddda1cce14d61a5))
- **excel:** kolumny redukcji pokazuja target DN w h3 ([ae7fe5e](https://github.com/blodytrav3l3r/Oferty_PV/commit/ae7fe5e9b4dcdcff4b3d8e1c1f854167309a24ff))
- **excel:** kompleksowa naprawa modulu Excel Table Manager dla wszystkich DN ([59d1e10](https://github.com/blodytrav3l3r/Oferty_PV/commit/59d1e1044ac05fe978350236daaee664ae6bdc68))
- **excel:** krag/krag_ot expandowany na osobne pozycje w configu ([25583d3](https://github.com/blodytrav3l3r/Oferty_PV/commit/25583d3054a33f4b43db7f6141937750eb7d38d6))
- **excel:** main kolumny - preferuj produkty dla DN studni ([524347a](https://github.com/blodytrav3l3r/Oferty_PV/commit/524347abe3be9d1a5f76ff057df489442f011f31))
- **excel:** nadbudowa redukcji tylko gdy studnia ma redukcje ([590b2d2](https://github.com/blodytrav3l3r/Oferty_PV/commit/590b2d2d104fddab039d4b2735544fb4ea917d68))
- **excel:** naprawa struktury kolumny Redukcja w pustym wierszu ([2424d75](https://github.com/blodytrav3l3r/Oferty_PV/commit/2424d75def1bfdbf0b29ce5c706aac129b5e2db5))
- **excel:** Nr Studni sticky + solid bg ([937f75e](https://github.com/blodytrav3l3r/Oferty_PV/commit/937f75efc94179454ef973a9132f819bbbf0f599)), closes [#13151](https://github.com/blodytrav3l3r/Oferty_PV/issues/13151)
- **excel:** oninput zamiast onchange dla komórek ilości ([ae6fc49](https://github.com/blodytrav3l3r/Oferty_PV/commit/ae6fc491b53d9acb2dafd22253d1526161da8908))
- **excel:** parowanie pł.odc↔pierśc.odc z tą samą wysokością ([4a168c0](https://github.com/blodytrav3l3r/Oferty_PV/commit/4a168c0e38837488d14b3b7274bcc3ee180d0b23))
- **excel:** paste z zewn. Excela - capture listener, startWIdx, dedup cleanup ([ad9a55e](https://github.com/blodytrav3l3r/Oferty_PV/commit/ad9a55e083e50a0f816c6a1459cb87fc1cd07ed1))
- **excel:** pelna zgodnosc nadbudowy redukcji z glownym systemem ([2a4659f](https://github.com/blodytrav3l3r/Oferty_PV/commit/2a4659f963be4f5b09229e4aaea7e6b62f3fcdf4))
- **excel:** pełna obsługa redukcji w Excel Table Manager ([b55b203](https://github.com/blodytrav3l3r/Oferty_PV/commit/b55b2034fafcb9949ca5d062a4f6c8cb9b2d9016))
- **excel:** poprawki etykiet kolumn ([ad68e7b](https://github.com/blodytrav3l3r/Oferty_PV/commit/ad68e7b7c1889f5651ada5ddf1fb39182d8328bd))
- **excel:** poprawki filtrowania DN w kolumnach redukcji ([417eabe](https://github.com/blodytrav3l3r/Oferty_PV/commit/417eabe7a5466df1d0d166206d6db0f7b3c95044))
- **excel:** poprawki tabel dla wszystkich srednic ([5f9b789](https://github.com/blodytrav3l3r/Oferty_PV/commit/5f9b789e90f5cbbee2b053879eba168d36c18324))
- **excel:** poprawna detekcja zmiany target redukcji ([e622171](https://github.com/blodytrav3l3r/Oferty_PV/commit/e6221718f706ef6633f4819eaf28094372dad0c5))
- **excel:** poprawny znak Unicode strzalki w matchesTargetDn ([40dfac8](https://github.com/blodytrav3l3r/Oferty_PV/commit/40dfac89da26cc4e90bdc84c8bfa1ce987030896))
- **excel:** R.Plyty redukcyjne - count bez filtra DN ([b4e218f](https://github.com/blodytrav3l3r/Oferty_PV/commit/b4e218f51694ed5681a0b726008ad7aff980bd07))
- **excel:** redukcja - autoSelectComponents przy zmianie w Excelu ([4ce3b10](https://github.com/blodytrav3l3r/Oferty_PV/commit/4ce3b10db6ddee6ea134eb6504514cabd2e551b5))
- **excel:** redukcja - zgodnosc z glownym systemem ([50480c0](https://github.com/blodytrav3l3r/Oferty_PV/commit/50480c0756d4cdfb6afd232a018c8aaa974463d3))
- **excel:** uproszczenie redukcji - jedna kolumna z selectem ([5c93c20](https://github.com/blodytrav3l3r/Oferty_PV/commit/5c93c204243c1b9bdcfe570757dd870d5b30c43f))
- **excel:** usuniecie duplikacji uniwersalnych produktow w redukcji ([5668d6f](https://github.com/blodytrav3l3r/Oferty_PV/commit/5668d6f268ebfd46f87b76f6681285c6092e3051))
- **excel:** usunieta przezroczystosc - solidne tla ([8b1384b](https://github.com/blodytrav3l3r/Oferty_PV/commit/8b1384b4d348ad5477f3e9adfde24126d572f8ed)), closes [#13151](https://github.com/blodytrav3l3r/Oferty_PV/issues/13151) [#13151](https://github.com/blodytrav3l3r/Oferty_PV/issues/13151) [#13151](https://github.com/blodytrav3l3r/Oferty_PV/issues/13151) [#13151](https://github.com/blodytrav3l3r/Oferty_PV/issues/13151) [#13151](https://github.com/blodytrav3l3r/Oferty_PV/issues/13151)
- **excel:** usuniete kody produktow w komorkach (cellCode) ([7e165eb](https://github.com/blodytrav3l3r/Oferty_PV/commit/7e165ebd439638417573d8d65c557bc1c5b0f4c8))
- **excel:** usuniete ostatnie transparent w button hover ([b3024e3](https://github.com/blodytrav3l3r/Oferty_PV/commit/b3024e30359b1f3f6cdf6e66bb9d8c3ca4f47515))
- **excel:** wszystkie inputy redukcji zawsze aktywne ([801a020](https://github.com/blodytrav3l3r/Oferty_PV/commit/801a0203adf539fd23eec53c6ef5c65f5deb556a))
- **excel:** wymuś właz na indeks 0, dodaj auto-parowanie pł.odc↔pierśc.odc ([7bf88d0](https://github.com/blodytrav3l3r/Oferty_PV/commit/7bf88d0d077200242aecbb3b6848e0358ecbe981))
- focus to new wells rz wlazu field after creation ([1b02698](https://github.com/blodytrav3l3r/Oferty_PV/commit/1b026984cb73cd2aacdeaf1024f65999bbe300e5))
- handle relief ring/plate pair in excel ([1bb4b8a](https://github.com/blodytrav3l3r/Oferty_PV/commit/1bb4b8a55e30df30bf9fda70a7d4475e710d1c2e))
- insert top closures after wlaz, not at position 0 ([a013a7b](https://github.com/blodytrav3l3r/Oferty_PV/commit/a013a7bfd9ff0dc81363337c49cffb38f0d38135))
- only create well from name field enter key ([c234583](https://github.com/blodytrav3l3r/Oferty_PV/commit/c234583fa66aad4db2aa99e49294f3d87383ea22))
- opaque sticky column for well names ([adaf676](https://github.com/blodytrav3l3r/Oferty_PV/commit/adaf676123f55d142edb7a50daf5c3561d031e7a))
- pin left panels with position sticky ([817e02e](https://github.com/blodytrav3l3r/Oferty_PV/commit/817e02e1ccc5c3ee4205e51f7580bc48eb6aba0b))
- pin left panels with position sticky ([a1bbc30](https://github.com/blodytrav3l3r/Oferty_PV/commit/a1bbc3065f1a443cd06aae41fe64966a4abe7a55))
- plyta_redukcyjna order 4->2.5 w sortWellConfigByOrder ([92327f6](https://github.com/blodytrav3l3r/Oferty_PV/commit/92327f63ee27e668b3a2775b71515a2335a21ba5))
- prevent tiles from wrapping in popup grid ([2fc0fe9](https://github.com/blodytrav3l3r/Oferty_PV/commit/2fc0fe90e3a260314e52dc384701dc1647d285e7))
- remove empty title containers from left panels ([f1bbbcc](https://github.com/blodytrav3l3r/Oferty_PV/commit/f1bbbccbe91a664c33dfcd5693fc8171a067b888))
- remove focus after creating well from excel empty row ([cd70d41](https://github.com/blodytrav3l3r/Oferty_PV/commit/cd70d416627c193cfa79ac614ddcc0c3adb4c8d7))
- remove main padding-bottom when builder section active to prevent body scroll ([f8a6a82](https://github.com/blodytrav3l3r/Oferty_PV/commit/f8a6a8273409c2a08b72f9124900f3976874a264))
- remove Podgląd studni title from left panel ([d93739e](https://github.com/blodytrav3l3r/Oferty_PV/commit/d93739e9d576025689e8abc6b4dd143e17a94fee))
- remove relatedTarget guard from excelCreateFromEmpty ([a4a994a](https://github.com/blodytrav3l3r/Oferty_PV/commit/a4a994ae31b2b6aa9c9bf4ab63cd526acca02cb3))
- remove remaining Podgląd studni title from h3 tag ([8928d0d](https://github.com/blodytrav3l3r/Oferty_PV/commit/8928d0da3ffd4d9face93fc3d321292f262a5339))
- reorder AI Dashboard button before Cennik in nav bar ([c4372be](https://github.com/blodytrav3l3r/Oferty_PV/commit/c4372bec28a5a7f18c8032d0490a2b54df1cb496))
- restore empty row name focus after well creation ([8b497a4](https://github.com/blodytrav3l3r/Oferty_PV/commit/8b497a46ec4e0f096506ee843bcf9a54ffcee564))
- security fixes - sql injection, xss, validation, rate limiting ([0616e29](https://github.com/blodytrav3l3r/Oferty_PV/commit/0616e299bd2fd4085268ed702b1863aa6839c202))
- set well-app-layout height + box-sizing for stable grid without scroll ([d0d5ad6](https://github.com/blodytrav3l3r/Oferty_PV/commit/d0d5ad607e73947d13ff12c4bee5b1bc0f9431e1))
- set zlecenia-container height + box-sizing, fix zlecenia-center overflow-y:auto ([13bba3f](https://github.com/blodytrav3l3r/Oferty_PV/commit/13bba3fd7bac6b10bda1d544cc27119456a80ee9))
- **studnie:** body margin zero w app.html + cache-bust css ([2b906bf](https://github.com/blodytrav3l3r/Oferty_PV/commit/2b906bf8b1fadd259a1fa7b4d8e6bce430717307))
- **studnie:** column mismatch in Excel table — Właz rendered twice in header ([bd4c5a3](https://github.com/blodytrav3l3r/Oferty_PV/commit/bd4c5a33d4ee7dfdf50d7ed96bd6543b1b04f969))
- **studnie:** double well creation in Excel empty row ([283f166](https://github.com/blodytrav3l3r/Oferty_PV/commit/283f166095a22220ea9ce2c1be22d77041e1b8e7))
- **studnie:** Excel table cell fill, reduction cols, Tab/Arrow, outline ([d85fe01](https://github.com/blodytrav3l3r/Oferty_PV/commit/d85fe01bff1c0fb57fd0d3827d9540e5762e388e))
- **studnie:** flex chain layout — sidebars touch bottom nav ([5701886](https://github.com/blodytrav3l3r/Oferty_PV/commit/570188673c3d276a8b5c287c179e3abc7192ebd6))
- **studnie:** flush panels + full-width bottom nav ([2ff0403](https://github.com/blodytrav3l3r/Oferty_PV/commit/2ff04032fca1794608b3dc0888cff60a882500c9))
- **studnie:** force full-bleed with !important, bump CSS version ([1e50ba6](https://github.com/blodytrav3l3r/Oferty_PV/commit/1e50ba654ecb4905d9cae65281253581fe0ba803))
- **studnie:** format bottom bar prices with 2 decimal places ([2d918df](https://github.com/blodytrav3l3r/Oferty_PV/commit/2d918df23bdb1c2701773b347287423dd051a815))
- **studnie:** format prices with 2 decimal places in offer summary ([d7671e7](https://github.com/blodytrav3l3r/Oferty_PV/commit/d7671e7c0dcec7ca036673d70dfd4ca571264e42))
- **studnie:** full-bleed — zeruj padding horizontal .main ([d280beb](https://github.com/blodytrav3l3r/Oferty_PV/commit/d280beb88401a83f3cabbfaa88812298f82debe1))
- **studnie:** full-bleed layout — width:100% + max-width:none on parents ([9fffc12](https://github.com/blodytrav3l3r/Oferty_PV/commit/9fffc1237cb5ffdd4d60ee51c3dbdf15ee6af46a))
- **studnie:** full-height flex chain + grid-template-rows: 1fr ([58f6967](https://github.com/blodytrav3l3r/Oferty_PV/commit/58f696787d01414086a12f53561b15bff4eafd8e))
- **studnie:** hide all scrollbars while keeping scroll functionality ([0fb5929](https://github.com/blodytrav3l3r/Oferty_PV/commit/0fb59297a1d5855daedfd854fd68b162e55e27d8))
- **studnie:** highlight entire row on cell focus via :focus-within ([c50f7a4](https://github.com/blodytrav3l3r/Oferty_PV/commit/c50f7a44fa59f41e24a7a011c41637195fb41a04))
- **studnie:** inputs fill entire cell in Excel table ([815a333](https://github.com/blodytrav3l3r/Oferty_PV/commit/815a333df6b94d6d9d004ffb6f7a8ac2892ccd4b))
- **studnie:** preserve user-entered name when creating well from Excel ([4fd960c](https://github.com/blodytrav3l3r/Oferty_PV/commit/4fd960c7a86a90aa9fe425322cfa9884d8d78fe1))
- **studnie:** remove automatic W+ prefix and cleanup DB ([fcf1fc6](https://github.com/blodytrav3l3r/Oferty_PV/commit/fcf1fc67a60fd801d36b6635dfba02d46c2018e0))
- **studnie:** remove center column scrollbar, page scrolls naturally ([3d9488a](https://github.com/blodytrav3l3r/Oferty_PV/commit/3d9488a4643e6eee180ff910336821e94fb2f5b1))
- **studnie:** remove number spinners in Excel table inputs ([79abd96](https://github.com/blodytrav3l3r/Oferty_PV/commit/79abd96a6dee6f889b2a9451638bb09459550b78))
- **studnie:** remove sidebar wells list scrollbar ([d66a4de](https://github.com/blodytrav3l3r/Oferty_PV/commit/d66a4de780dac3cb0eab0101d15f0de6bef5e223))
- **studnie:** robust empty row creation for Excel table ([bf1633b](https://github.com/blodytrav3l3r/Oferty_PV/commit/bf1633bf4bd22f7213c117ad047dfb793dd82fe4))
- **types:** naprawa 16 bledow TS w excelTableManager.js ([0ec8a7b](https://github.com/blodytrav3l3r/Oferty_PV/commit/0ec8a7bbf76bf1992d07e2c871ef96381a429fa8))
- **types:** networkidle0 as any dla puppeteer na node22 ([0206f1a](https://github.com/blodytrav3l3r/Oferty_PV/commit/0206f1a18fda839c8f572593c3811510a92f7e68))
- use \_excelCreatePrzejscie for new transition columns ([4a2cdd7](https://github.com/blodytrav3l3r/Oferty_PV/commit/4a2cdd7aee901d44d990940708cae0bcc875f772))
- usun stopke #app-footer z iframe (v2.0.0 przeniesiony do toolbara) ([0b213e6](https://github.com/blodytrav3l3r/Oferty_PV/commit/0b213e69db92b86c80f9dd655b641e6ac921584d))
- well name input background inherit ([bc436d6](https://github.com/blodytrav3l3r/Oferty_PV/commit/bc436d6743b44712e5cc63673ed75bda450184d6))

## [1.0.0] — 2026-07-04

### Changed

- **Reset numeracji** — nowy start wersjonowania od 1.0.0. Poprzednie wydanie 2.0.0 zachowane w historii poniżej.

---

## [2.0.0] — 2026-06-30

### Added

- **Excel Table** — interaktywna tabela Excel z trybem Auto/Manual, dwukierunkową synchronizacją z konfiguratorem, pollingiem 200 ms, per-wiersz przełączaniem Auto/Manual oraz przyciskiem Run Auto.
- **Auto/Manual** — system automatycznego i ręcznego sterowania konfiguracją studni; każda ręczna zmiana przestawia wiersz w tryb MANUAL, przełączenie na Auto przywraca synchronizację z solverem.
- **Eksport PDF/DOCX** — pełny eksport ofert (studnie + rury) do formatów PDF (przez Puppeteer) i DOCX (przez docx.js) z kartą budowy i zamówieniem.
- **Prisma ORM** — migracja z raw SQL na Prisma ORM z automatycznymi migracjami, seedem, generacją typów i integracją z TypeScript.
- **System autoryzacji** — sesje oparte na cookie + bcrypt, role użytkowników (admin/user), ochrona endpointów middleware.
- **Cenniki** — zarządzanie cenami produktów (rury, studnie) z walidacją, edycją katalogów i synchronizacją z ofertami.
- **Kartoteka klientów** — zapis, wczytywanie i zarządzanie danymi klientów z poziomu kreatora ofert.
- **Backend API** — Express.js z pełną dokumentacją Swagger, walidacją Zod, Sentry, helmet, compression.
- **Offline bundle** — skrypt `build_offline_bundle.py` generujący dystrybucję offline (zip) wraz ze skryptami instalacyjnymi (install.sh / install.bat, start.sh / start.bat).
- **Git Hooks** — commitlint + husky + lint-staged dla zapewnienia jakości kodu i konwencjonalnych commitów.
- **CI/CD Pipeline** — GitHub Actions z lintem, typecheck, testami (Jest), budową Docker i health check.
- **Skrypty backupu** — automatyczny backup bazy danych z instalacją cron-a na Windows.

### Changed

- **Przebudowa frontendu** — migracja z pojedynczych stron na SPA z routingiem hash (#/studnie, #/rury, #/kartoteka) i nawigacją w headerze.
- **Ujednolicenie API** — wszystkie endpointy zwracają spójny format JSON, błędy przez error handler.
- **Wersja produkcyjna** — bump do v2.0.0 jako stabilne wydanie produkcyjne.

### Fixed

- Naprawiona nieskończona rekurencja w `_excelSyncAutoManualUI`.
- Poprawiony overlap layoutu (100vh-120 zamiast 100vh-60) dla dolnego paska nawigacji.
- Usunięcie licznika z przycisków Auto/Manual w Excel UI.
- Synchronizacja autoSelect z configSource — poprawiona dwukierunkowość.

### Performance

- Polling Excel: 5s → 200 ms dla real-time sync konfiguratora z Excelem.
- CSS panels width awareness 60px (zamiast 57) — eliminacja overlapu.

### Refactor

- Reorganizacja nagłówków Excel (H1/H2/H3) dla czytelniejszego układu Auto/Manual.
- Katalog `graphify-out` z reprezentacją grafu zależności projektu.

---

## [1.0.0] — 2026-05

### Added

- Pierwsze wydanie aplikacji WITROS Oferty PV.
- Generator ofert dla studni betonowych i żelbetowych.
- Generator ofert dla rur (betonowe, żelbetowe, jajowe).
- Podstawowy kreator ofert z kalkulacją kosztów.
- Eksport PDF przez Puppeteer.
- Panel administratora i użytkownika.

---

_Pełna historia commitów dostępna w repozytorium Git._

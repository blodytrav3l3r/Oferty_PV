# Statystyki AI/ML według grup technologicznych

**Weryfikacja implementacji:** 2026-11-29 · kod na HEAD `4f35a2b4`

Ta funkcja pokazuje dwie osobne perspektywy: zagregowaną telemetrię z wybranego
okresu oraz diagnostykę grup zapisaną dla konkretnych przebiegów treningu.
Obie dotyczą wspólnego modelu S.O.K. i nie oznaczają, że dla każdej grupy działa
osobny model.

## Klasyfikacja grup

Źródłem klasyfikacji są zapisane średnica nominalna studni i jej typ, obsługiwane
przez [`technologyGroup.ts`](../src/services/ml/technologyGroup.ts). DN jest
dynamiczne — kod nie ogranicza go do zamkniętej listy średnic.

| Dane wejściowe                                                                        | Klasyfikacja                                                        |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Dodatnie całkowite DN i typ standardowy albo niepodany                                | Grupa `dn:<wartość>`, np. `dn:1000`                                 |
| Rozpoznany typ `styczna` w polu typu studni albo dokładna wartość `styczna` w polu DN | Jedna grupa `type:styczna`, niezależna od DN                        |
| Typ „psia buda” i poprawne DN                                                         | Grupa specjalna rozdzielona według DN, np. `type:psia_buda:dn:1000` |
| Brak DN                                                                               | `data:unknown`                                                      |
| Niepoprawne DN                                                                        | `data:invalid`                                                      |
| Nieznany typ i poprawne DN                                                            | `data:unknown_type:dn:<wartość>`                                    |

Nieznane ani niepoprawne dane nie są przypisywane do domyślnej średnicy. Średnica
przejścia, redukcji lub innego elementu nie zastępuje DN studni.

## Endpoint i filtry

`GET /api/telemetry/ai/technology-groups/training-stats` wymaga zalogowanego
administratora. Szczegóły walidacji parametrów i odpowiedzi są w
[`API.md`](API.md), w sekcji endpointu statystyk grup technologicznych.

- `from` i `to` ograniczają okres telemetrii oraz czas rozpoczęcia przebiegów.
  Daty muszą być ISO z offsetem, a zakres telemetrii nie może przekroczyć 366 dni.
- Bez dat telemetria obejmuje ostatnie 90 dni. Lista przebiegów bez filtra dat
  zawiera do 100 najnowszych zapisanych runów.
- `modelVersion` filtruje przebiegi według wersji kandydata. Telemetria nie
  zapisuje wersji modelu, więc jej wynik nie jest filtrowany tą wartością.
- Odpowiedź ogranicza historię do 100 przebiegów; `truncated` informuje o
  pominięciu starszych wyników.

## Telemetria

`telemetryStats` pochodzi z `ai_telemetry_logs` oraz zdarzeń
`ai_telemetry_events` powiązanych przez `telemetryId`. Dla każdej grupy zawiera:

- liczbę logów, unikalnych studni, unikalnych ofert i unikalnych snapshotów
  konfiguracji;
- logi źródła `AI_SUGGEST`, zapisane flagi accept/reject/modify oraz liczbę
  strukturalnie kwalifikowalnych logów;
- powiązane zdarzenia ogółem oraz typy `label_accept`, `label_reject` i
  `label_modify`;
- liczniki brakującego DN, typu, feature snapshotu i komponentów;
- datę pierwszego i ostatniego logu w okresie.

Niepowiązane zdarzenia są liczone jako `unattributedTelemetryEvents`. Flagi decyzji
zapisane na logu i zdarzenia label to różne źródła; nie należy ich dodawać do
siebie. Liczba unikalnych ofert może powtórzyć tę samą ofertę w kilku grupach.
Licznik `structurallyTrainingEligibleLogs` opisuje kompletność strukturalną, a nie
historyczną zgodę użytkownika ani liczbę rekordów użytych w treningu.

Telemetria opisuje zapisane logi, nie wszystkie wywołania solvera. Zawiera
`modelVersion: null`, ponieważ wersja modelu nie jest przypisana do tych logów.

## Diagnostyka przebiegu treningu

Nowy trening zapisuje `technologyGroupDiagnostics` w snapshotcie lineage. Endpoint
odczytuje ten snapshot dla każdego runu. Diagnostyka obejmuje:

- liczbę próbek train, validation i test oraz ich rozkład klas;
- udział grupy w zbiorze, sumę wag efektywnych, unikalne studnie i oferty w każdym
  splicie oraz zakres dat próbek;
- wykluczenia z powodu braku czasu etykiety, niepoprawnej tożsamości grupy oraz
  usuniętych próbek/grup dla zachowania podziału chronologicznego;
- metryki holdoutu testowego: Accuracy, Precision, Recall, F1, ROC-AUC, PR-AUC,
  Log Loss, Brier Score, ECE i macierz pomyłek.

Metryki grupowe są obliczane z wyników próbek testowych zapisanych podczas tego
treningu, przy progu klasyfikacji `0,5`. Gdy test nie zawiera próbek, jednej z klas
lub kompletnych score, metryki i macierz są `null`, a status wynosi
`insufficient_data`. Status `available` oznacza, że metrykę dało się obliczyć; nie
potwierdza minimalnej liczebności ani jakości modelu. System nie ustala progu
liczebności dla grupowych metryk.

Starsze runy, które nie zawierają diagnostyki grup w lineage, zwracają `groups: null`.
Status całości może być `partial`, gdy część próbek nie ma rozpoznanej grupy, albo
`unavailable`, gdy nie ma próbek diagnostycznych. Nieznane i błędne grupy są
raportowane, nie przypisywane do DN.

## Dashboard i ograniczenia interpretacji

Panel administratora udostępnia filtry okresu i wersji modelu, wybór runu i grupy,
tabelę telemetrii, rozkład próbek treningowych oraz historię metryk holdoutu. Puste
metryki są pokazywane jako `N/A — niewystarczające dane`.

Wskaźniki accept/reject/modify opisują zapisane sygnały użytkownika, a nie Accuracy
modelu ani potwierdzoną poprawność technologiczną. Dane dotyczące próbek treningu
i metryk testowych pochodzą z rzeczywistego podziału danego runu, a nie z agregatu
wszystkich wierszy bazy.

Dashboard nie wylicza driftu per grupa: kolumna driftu pokazuje brak baseline’u
grupowego. Te statystyki są obserwacyjne — nie zmieniają predykcji, procesu
trenowania, aktywnego modelu, promocji ani rollbacku. Nie oznaczają gotowości do
wdrożenia osobnych modeli dla średnic.

## Źródła implementacji i testy

- Agregacja i filtr okresu: [`technologyGroupTelemetry.ts`](../src/services/ml/technologyGroupTelemetry.ts).
- Metryki per split i diagnostyka lineage: [`technologyGroupDiagnostics.ts`](../src/services/ml/technologyGroupDiagnostics.ts), [`TrainingPipeline.ts`](../src/services/ml/TrainingPipeline.ts).
- Endpoint i walidacja query: [`telemetryAiMl.ts`](../src/routes/telemetryAiMl.ts).
- Renderowanie panelu: [`mlPanels.js`](../public/js/admin/mlPanels.js), [`aiDashboardCore.js`](../public/js/admin/aiDashboardCore.js).
- Testy klasyfikacji, agregacji, API, podziału i widoku: `tests/ml/technologyGroup*.test.ts`, `tests/frontend/technologyGroupDashboard.test.ts` oraz `tests/ml/temporalGroupSplit.test.ts`.

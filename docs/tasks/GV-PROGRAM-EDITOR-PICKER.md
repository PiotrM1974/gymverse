# Edycja programu i wybór ćwiczeń

## Poprawki po audycie — 02.12.2026

Usuwanie dołączonego wcześniej treningu archiwizuje go po zapisie; usuwanie nowo utworzonego dnia szkicu nie tworzy zbędnego rekordu. Przed archiwizacją sprawdzany jest konflikt z innymi programami i aktualny stan dnia. Komunikat błędu nazwy jest wyświetlany wewnątrz okna wyboru.

Zgodność szkiców: zbiór szkiców z oczekującym usunięciem ma teraz wersję 2, którą starszy walidator odrzuca, zamiast cicho utracić operację. Nowy kod czyta wersję 1 i 2; przy zapisie, imporcie i usuwaniu szkiców dobiera wersję do zawartości. Po usunięciu ostatniej oczekującej operacji zbiór wraca do wersji 1. ZIP pozostaje wersji 5, plany i historia nie zmieniają schematu. Wcześniej utworzony przez lokalnego kandydata v70 szkic wersji 1 z `deletedDayIds` dostaje ochronę dopiero przy ponownym zapisie nową wersją; do tego czasu nie należy otwierać go w starszej aplikacji. Starsza aplikacja nie odczyta kopii zawierającej szkic w wersji 2; trzeba najpierw zakończyć lub odrzucić taki szkic w nowej wersji. Brak masowej migracji i modyfikacji istniejących danych użytkownika.

Cache PWA v71 ma wersjonowane zależności edytora, generatora, profili i kopii. Weryfikacja: npm test 250/250, Edge/Chromium 7/7 na danych syntetycznych, w tym ponowne otwarcie offline. Fizycznego Safari/iPhone nie sprawdzono. Zmiany lokalne, bez publikacji.

## Zlecenie właściciela — 02.12.2026
W edycji udostępnić usunięcie zapisanego programu, dnia i ćwiczenia. Dodawanie ćwiczenia otwiera osobne okno z wyszukiwaniem nazwy, grupami ciała i istniejącymi miniaturami.

## Zasady
Zachować historię, aktywny trening, inne programy, wersjonowanie zapisów i istniejące szkice. Usunięcie zapisanego programu wykorzystuje archiwizację dni; usunięcie dnia ze szkicu stosuje archiwizację przy zapisie programu, a odłączenie pozostaje osobną operacją. Zmiany w szkicu nie modyfikują zapisanego programu przed zapisem. Nowe okno działa na telefonie, w jasnym i ciemnym motywie, z obsługą klawiatury, własnych ćwiczeń i dostępnych miniatur. Testy wyłącznie na danych syntetycznych. Publikacja wymaga osobnego polecenia.

## Wykonanie i zgodność

- W edytorze dnia i widoku programu dodano usunięcie dnia lub całego zapisanego programu; usuwanie ćwiczenia ma czytelną etykietę. Usunięcie programu jest transakcją z kontrolą profilu, aktywnego treningu, migawki programu i jego dni oraz szkicu; wpisy dni pozostają dla historii.
- Usunięcie dnia ze szkicu jest zatwierdzane przy zapisie programu, a odłączenie nadal może zachować dzień jako samodzielny trening. Ostatniego dnia nie można usunąć osobno: można usunąć cały program.
- Do istniejącego zapisu szkicu wersji 1 dodano opcjonalną listę `deletedDayIds`; stare szkice bez tego pola działają bez migracji. Plan, historia, rejestr programów i ZIP v5 zachowują dotychczasowe schematy; test potwierdza round-trip nowego pola przez ZIP. Starszy edytor nie interpretuje nowej informacji, więc nie należy nim zapisywać szkicu z oczekującym usunięciem dnia; przed powrotem do starszej wersji należy zapisać albo odrzucić taki szkic.
- Wybór ćwiczenia używa miniatur zapisanych w aplikacji, a dla pozycji bez ilustracji neutralnego placeholdera. Wyszukiwarka przyjmuje nazwy polskie i wyświetlane bez uwzględniania wielkości liter i polskich znaków. Własne ćwiczenia pozostają dostępne.
- Cache PWA v70 obejmuje nowe pliki i wersjonowane zależności edytora.

## Weryfikacja

- npm test: 247/247; walidator wcześniejszych ilustracji PASS.
- Edge/Chromium: końcowy zestaw edytora 5/5, w tym offline, konflikt zapisu, zachowanie historii, wyszukiwanie i miniatury w obu motywach przy 320 px. Osobno regresja dodawania, usuwania ćwiczeń i planu 1/1; tworzenie 1/3/6 dni, aktywny trening, zapis IndexedDB i nazwy 6/6; test odmowy zapisu własnego ćwiczenia 1/1 po naprawie przestarzałej fixture.
- Obejrzano okno w Chrome; poprawiono szerokość nagłówka i przewijanie. Fizycznego iPhone/Safari nie sprawdzono.
- Zmiany lokalne, bez commita i publikacji.

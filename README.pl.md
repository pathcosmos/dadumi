<p align="center"><img src="docs/images/logo.png" width="128" alt="Ikona Dadumi"></p>

# Dadumi (다듬이)

[English](README.en.md) · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Русский](README.ru.md) · **Polski** · [Nederlands](README.nl.md) · [Tiếng Việt](README.vi.md) · [ไทย](README.th.md) · [Bahasa Indonesia](README.id.md)

> **Cut. Refine. Create.** — lekki edytor wideo dla macOS do cięcia, dopracowywania i wykańczania · by pathcosmos

**Połącz kilka filmów, wytnij to, czego nie potrzebujesz, podłóż muzykę zamiast oryginalnego dźwięku, automatycznie dopasuj kolory i zakoduj — wszystko na jednym ekranie, w lekkim edytorze wideo dla macOS.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=pobierz&style=for-the-badge" alt="Pobierz najnowszą wersję"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Pobierz najnowszą wersję (.dmg)</a></b><br>Mac z Apple Silicon · macOS 13 lub nowszy · podpisane Developer ID i poświadczone przez Apple · bezpłatne (MIT)</p>

Na stronie wydania pobierz `Dadumi_<version>_aarch64.dmg` z sekcji **Assets**. ffmpeg jest wbudowany w aplikację, więc nie trzeba niczego więcej instalować. Instalację i uprawnienia, o które aplikacja pyta przy pierwszym uruchomieniu, opisuje sekcja [Instalacja i pierwsze uruchomienie](#instalacja-i-pierwsze-uruchomienie).

Dadumi powstało z myślą o powtarzalnej pracy „wiele nagranych plików → jedno wideo gotowe do publikacji”, na przykład nagrań z podróży lub z kamery samochodowej. Kroki, które w ciężkim edytorze powtarza się za każdym razem — tworzenie klipu złożonego, cięcie, usuwanie ścieżki z głosem, łączenie muzyki i dopasowanie jej do długości wideo, automatyczna korekcja kolorów, dodanie do kolejki renderowania — sprowadzają się do kilku kliknięć.

![Główne okno Dadumi](docs/images/main.jpg)

> Po lewej: tryb wyjścia, lista klipów (w tym złożonych) i lista muzyki · Pośrodku: podgląd z korekcją kolorów i jedna oś czasu (ścieżki wideo i muzyki) · Po prawej: ustawienia wyjścia i kolejka kodowania
>
> Zrzuty ekranu pokazują koreański interfejs. Aplikacja może działać w 16 językach — zobacz [Język](#język).
>
> To README zostało przetłumaczone z wersji koreańskiej i angielskiej i nie zostało jeszcze sprawdzone przez rodzimego użytkownika języka.

---

## W skrócie

| Co robiło się dotąd (w typowym edytorze) | W Dadumi |
|---|---|
| Umieścić pliki na osi czasu i zgrupować je w klip złożony | Upuść pliki, a zostaną połączone po kolei; „Wszystko w klip złożony” robi z nich jeden klip |
| Ciąć ostrzem, usunąć, a potem zamknąć lukę | Tnij klawiszem `B` i naciśnij `Delete` — następny fragment przesunie się sam |
| Ponownie zgrupować w klip złożony | Uruchom ponownie „Utwórz klip złożony”, a podzielone fragmenty się połączą |
| Usunąć oryginalną ścieżkę z głosem | Domyślnie oryginalny dźwięk jest usuwany i używana jest tylko muzyka. Można też zachować oryginalny dźwięk i zmiksować go z muzyką (z regulacją głośności) |
| Połączyć utwory i przyciąć je do długości wideo | Muzyka wypełnia wideo w kolejności listy lub losowo (w razie potrzeby powtarzając się) i jest ucinana na końcu wideo; można wybrać utwór startowy; pojawianie się i zanikanie |
| Kliknąć przycisk automatycznej korekcji kolorów „Auto” | Jedna stała korekcja na klip (plik lub klip złożony), 6 stylów |
| Eksportować każdy plik osobno | Tryb wyjścia „Po jednym na klip” — jedno wideo na klip z tą samą muzyką i ustawieniami |
| Dodać do kolejki renderowania i zakodować | „Dodaj do kolejki” → kodowanie sprzętowe, jakość dobierana automatycznie dla każdego wideo |

---

## Funkcje

### 1. Edycja — jedna oś czasu

- Dodane pliki wideo są łączone po kolei w jedną oś czasu. Kolejność klipów zmienisz przyciskami ↑ ↓ na liście.
- **Ostrze (`B`)**: dzieli fragment w miejscu głowicy odtwarzania.
- **Usuwanie z przesunięciem (`Delete`)**: usunięcie zaznaczonego fragmentu przesuwa kolejne fragmenty do przodu, tak że grają zaraz po poprzednich.
- **Wycinanie zakresu (`I` / `O`)**: zaznacz początek i koniec i usuń tylko ten zakres za jednym razem.
- **Przycinanie fragmentów**: przeciągnij dowolną krawędź fragmentu, aby zmienić jego długość.
- **Taśma filmowa**: każdy fragment na ścieżce wideo pokazuje małe miniatury swoich scen (cienki pasek u góry zachowuje kolor pliku). Najedź na oś czasu, aby zobaczyć scenę i czas w tym miejscu tuż nad nią; działa to także podczas przeciągania, więc widzisz, gdzie jesteś, zanim źródło 4K nadąży. Miniatury powstają w tle w dwóch etapach po dodaniu pliku. Najpierw **części używane przez oś czasu** (plus 5 sekund wokół każdego fragmentu) dostają około 40 miniatur na plik dzięki przeskakiwaniu od razu do tych miejsc (15–25 sekund na plik nawet dla 30-minutowego źródła 4K na karcie SD). Gdy każdy plik ma to za sobą, cały plik jest czytany po kolei, z jedną miniaturą co 2 sekundy (czytane są tylko klatki kluczowe: około 1 sekundy na minutę 4K na wewnętrznym SSD, ponad 20 minut dla 30-minutowego źródła na karcie SD). Miniatury pojawiają się, gdy tylko powstaną, a miejsca jeszcze bez nich zachowują zwykły pasek w kolorze klipu. Jeśli rozciągniesz fragment na część bez miniatur, ta część znów powstaje jako pierwsza. Gotowe miniatury są przechowywane w folderze pamięci podręcznej aplikacji (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`), więc następnym razem pojawiają się od razu. Te nieużywane przez 60 dni oraz wszystko ponad 1 GB są usuwane przy uruchomieniu aplikacji.
- **Klip złożony**: grupuje wybrane fragmenty (nawet z kilku plików) lub całą oś czasu w jeden klip. Na liście po lewej zajmuje jeden wiersz i jest przenoszony, usuwany i korygowany kolorystycznie jako całość. Dzielenie i usuwanie wewnątrz nadal działa, a ponowne „Utwórz klip złożony” łączy podzielone fragmenty. To ostateczne scalenie na potrzeby kodowania, więc **nie można go rozgrupować** (cofnąć można tylko dopiero co utworzony klip złożony); Dadumi najpierw wyjaśnia, co się zmieni, i prosi o potwierdzenie.
- **Tryb wyjścia**: przy dwóch lub więcej klipach wybierz nad listą po lewej **Połącz w jedno** (cała oś czasu jako jedno wideo) lub **Po jednym na klip** (jedno wideo na klip z tą samą muzyką i ustawieniami). Wybór jest zapisywany w pliku projektu, a „Dodaj do kolejki” tworzy zadania w ten sposób. Każde zadanie w kolejce pokazuje, z jakiego projektu i w jaki sposób powstało (dla „Po jednym na klip” — który to klip).
- Kliknij fragment, aby go zaznaczyć, `Shift`/`⌘`-kliknięcie zaznacza kilka, prawy przycisk otwiera menu.
- Cofnij / Przywróć (`⌘Z` / `⇧⌘Z`).

![Taśma filmowa na osi czasu i podgląd pozycji](docs/images/timeline-preview.jpg)

> Każdy fragment na ścieżce wideo pokazuje taśmę filmową ze scenami w danym miejscu (u góry pasek w kolorze pliku, zaznaczony klip złożony obrysowany na biało), a poniżej jest ścieżka muzyki z kształtem fali. Scena i czas (0:55.21) pod wskaźnikiem myszy pojawiają się tuż nad osią czasu

### 2. Muzyka — zastępuje lub miesza oryginalny dźwięk, dopasowana do długości

![Panel muzyki i oś czasu](docs/images/music.jpg)

> Kolejność losowa z utworem startowym (utwór 1), faktyczna kolejność odtwarzania (1 → 2), wyrównanie głośności każdego utworu (LUFS), informacja, że utwór 2 jest ucinany w 4:09, a utwór 3 nie jest używany, oraz ścieżka muzyki z kształtami fal na osi czasu

- Domyślnie oryginalny dźwięk wideo jest usuwany i dodawana jest tylko muzyka. Włącz **Zachowaj oryginalny dźwięk wideo**, aby zachować oryginalny dźwięk i zmiksować go z muzyką; głośność każdego z nich ustawisz w zakresie 0–200% (dwukrotne kliknięcie suwaka ustawia 100%). Można też zostawić sam oryginalny dźwięk bez muzyki. Fragmenty z plików źródłowych bez dźwięku są wypełniane ciszą.
- Utwory są łączone w kolejności listy, a jeśli muzyka jest krótsza niż wideo, **powtarza się od pierwszego utworu, aby je wypełnić** (można to wyłączyć).
- **Losowo**: przy dwóch lub więcej utworach wybierz „Kolejność listy / Losowo”. Tryb losowy tasuje wszystkie utwory raz na rundę, więc zanim utwór wróci, każdy inny zagra raz, a ten sam utwór nigdy nie gra dwa razy z rzędu (przy jednym utworze ten utwór się powtarza). Wylosowana kolejność jest zapisywana w projekcie, więc oś czasu, informacje i zakodowany wynik są zgodne, a panel muzyki pokazuje faktyczną kolejność odtwarzania. „Potasuj ponownie” tworzy nową kolejność. W trybie wyjścia „Po jednym na klip” każde wideo dostaje inną kolejność. Przycinanie do długości wideo działa tak samo jak przy kolejności listy.
- **Utwór startowy**: przycisk „Start” przy każdym utworze wybiera utwór, który gra na samym początku. Czy to w kolejności listy, czy losowo, wideo zaczyna się od tego utworu, a resztę pierwszej rundy wypełniają pozostałe utwory (utwór startowy nie wraca od razu). Od następnej rundy utwór startowy powtarza się jak każdy inny.
- Muzyka jest ucinana tam, gdzie kończy się wideo. Początek dostaje **pojawianie się**, a koniec **zanikanie**, każde z własną długością w sekundach (domyślnie pojawianie się 0 s · zanikanie 3 s). Zakresy pojawiania się i zanikania są pokazane ciemniej na ścieżce muzyki osi czasu.
- Włącz **Wyrównaj głośność utworów**, aby zmierzyć głośność każdego utworu i sprowadzić wszystkie do -16 LUFS. Lista pokazuje, o ile każdy utwór jest podgłośniony lub ściszony, a głośne szczyty w podgłośnionych utworach są ograniczane, aby nie było przesterowania (do +15 dB).
- Jeśli muzyka jest dłuższa niż wideo, panel muzyki informuje, **który utwór jest ucinany i w którym momencie** oraz które utwory nie są używane (każdy utwór ma oznaczenie „Ucięty w …” lub „Nieużywany”). Jeśli jest krótsza, pokazuje, ile rund się powtarza, a przy wyłączonym powtarzaniu — ile sekund ciszy zostaje na końcu.
- Ścieżka muzyki pod osią czasu pokazuje, jak daleko sięga każdy utwór, oraz jego **kształt fali (głośność)**. Utwór, który zostanie ucięty, ma pomarańczową linię na prawym końcu. Kształty fal za pierwszym razem powstają przez kilka sekund, a potem są zapisywane.
- Gdy dodasz muzykę, **podgląd też ją odtwarza**: utwory ułożone na ścieżce muzyki osi czasu grają w swoich miejscach, z tym samym pojawianiem się i zanikaniem, głośnością muzyki i wyrównaniem głośności utworów co przy kodowaniu. Jeśli oryginalny dźwięk jest usunięty, słychać tylko muzykę; jeśli jest zachowany — oba zmiksowane. Bez muzyki słychać oryginalny dźwięk. (Ustawienia powyżej 100% są w podglądzie zmniejszane razem, aby zachować proporcje; ograniczanie szczytów występuje tylko w zakodowanym wyniku.)
- **Odsłuchiwanie utworów z listy muzyki**: przycisk ▶ przy każdym utworze odtwarza tylko ten utwór od początku. Naraz gra tylko jeden utwór (kliknięcie innego zatrzymuje pierwszy), a ponowne kliknięcie (■) go zatrzymuje. Przycisk jest nieaktywny dla utworów, których pliku brakuje.
  - **Pasek postępu**: pod odtwarzanym utworem widać cały jego kształt fali, już odtworzoną część i czas (`0:14 / 2:30`). Kliknij pasek, aby tam przeskoczyć.
  - **Odsłuchaj cięcie**: utwór ucinany na końcu wideo ma przycisk „Odsłuchaj cięcie w 0:30”. Odtwarza od 10 sekund przed cięciem (lub od początku zanikania, jeśli jest dłuższe), z takim samym zanikaniem jak przy kodowaniu, i zatrzymuje się w miejscu cięcia. Pasek oznacza cięcie pomarańczową linią i przyciemnia to, co po nim. Dzięki temu od razu sprawdzisz, czy ostatni utwór nie kończy się niezręcznie.
  - **Wyrównana głośność**: gdy „Wyrównaj głośność utworów” jest włączone, każdy utwór gra z wyrównanym poziomem. Odtwarzacz nie może przekroczyć 100%, więc jeśli którykolwiek utwór trzeba podgłośnić, wszystkie utwory są ściszane w tej samej proporcji, a różnice między utworami pozostają takie jak przy kodowaniu.
  - **Oddzielnie od podglądu**: odsłuchiwanie na liście wstrzymuje główny podgląd, a odtworzenie podglądu zatrzymuje listę, więc nigdy się nie nakładają.

![Odsłuchiwanie utworu z listy muzyki](docs/images/music-listen.jpg)

> Odsłuchiwanie miejsca, w którym utwór 2 jest ucinany: przycisk „Zatrzymaj” i pasek postępu z kształtem fali (biała linia = pozycja 4:02, pomarańczowa linia = 4:09, gdzie ucina go koniec wideo, dalej przyciemnione)

### 3. Kolor — automatyczna korekcja analizowana dla każdego klipu

![Porównanie stylów kolorów](docs/images/color-compare.jpg)

> Scena z jazdy z błękitnym niebem: oryginał porównany z 6 stylami, renderowanymi dokładnie tymi samymi filtrami co przy kodowaniu. „Sugerowany” wybrał dla tego pliku „Pogodny dzień”. Ponieważ tryb wyjścia to „Po jednym na klip”, można wybrać, czego dotyczy zmiana (tylko ten plik / wszystko)

- Po dodaniu pliku Dadumi mierzy zakres jasności, średnią jasność i nasycenie w kilku miejscach i tworzy dla tego pliku **stałą korekcję** (kontrast, jasność, nasycenie). Nie migocze między scenami i ma limity chroniące przed nadmierną korekcją. **Klip złożony używa jednej korekcji, w której pomiary jego plików są ważone tym, jak długo każdy z nich jest używany.**
- **6 stylów**: Sugerowany (auto) · Naturalny · Standard · Żywy · Pogodny dzień · Noc. „Sugerowany” wybiera „Noc” dla ciemnych klipów (nie podnosi jasności, co ogranicza szum), „Pogodny dzień”, gdy w górnej części kadru wyraźnie widać błękitne niebo, a dla pozostałych „Standard”.
- **Pogodny dzień**: zwiększa nasycenie niebieskich i błękitnych odcieni i lekko przyciemnia obraz, dzięki czemu niebo jest głębokie i nasycone, a inne kolory nieco żywsze. Przetwarza tylko płaszczyzny chrominancji, więc jest prawie tak szybki jak „Standard”.
- **Okno „Porównaj style kolorów”**: renderuje bieżącą klatkę w każdym stylu tymi samymi filtrami co koder i pokazuje je obok siebie. Przy „Po jednym na klip” wybierasz, czego dotyczy zmiana: tylko ten plik (klip złożony) / klipy zaznaczonych fragmentów / wszystko. Przy „Połącz w jedno” zmiana dotyczy wszystkiego (ustawienie projektu).
- **Style dla poszczególnych klipów**: gdy tryb wyjścia to „Po jednym na klip”, można ustawić styl dla każdego klipu (pliku lub klipu złożonego) na liście po lewej albo użyć sugerowanego. Przy „Połącz w jedno” używany jest jeden styl, aby wygląd wyniku się nie mieszał, a dla pojedynczego klipu można wybrać tylko „Bez korekcji” (style ustawione wcześniej dla klipów są widoczne na liście i można je usunąć).
- Obsługiwane są też siła (0–100%), „Podgląd korekcji” w odtwarzaczu oraz zewnętrzne LUT 3D (`.cube`).

### 4. Kodowanie — akceleracja sprzętowa i automatyczna jakość

![Kolejka kodowania](docs/images/queue.jpg)

> Trzy zadania dodane w trybie „Po jednym na klip”: każde zadanie pokazuje, skąd pochodzi (projekt · Po jednym na klip n/3 · klip), postęp, pozostały czas, szacowany rozmiar, czy jest podzielone do kodowania równoległego, oraz wynik jakości automatycznej (VMAF 93.9, cel osiągnięty)

- **Domyślnie wynik ma tę samą rozdzielczość i liczbę klatek na sekundę co źródło** (ułamkowe wartości, np. 60000/1001, są zachowywane bez zmian). W razie potrzeby można przełączyć na 4K, 1080p, 720p lub inną liczbę klatek na sekundę.
- **Jakość automatyczna (domyślnie)**: używa sprzętowego kodera HEVC (10-bit) Apple Silicon. Gdy zadanie się rozpoczyna, Dadumi koduje próbnie kilka fragmentów wideo i na podstawie **wskaźnika jakości VMAF** znajduje ustawienia, które osiągają docelową jakość. Poziomy jakości: Zrównoważona (VMAF 93, średni limit 60 Mbps) / Wysoka jakość (VMAF 96, limit 90 Mbps).
- Inne tryby: **Stała przepływność** (H.265/H.264, sprzętowo/programowo) i **Programowy 2-pass (x265)**.
- **Kolejka kodowania**: dodaj kilka zadań, a zostaną przetworzone po kolei, **gdy klikniesz „Rozpocznij kodowanie”** (dodanie zadania go nie uruchamia, a po ukończeniu wszystkiego kolejka znów się zatrzymuje). Gdy zadania czekają na rozpoczęcie, karta pokazuje „Oczekujące: N”. Postęp, pozostały czas, szacowany rozmiar pliku, wstrzymywanie, anulowanie, powiadomienie po zakończeniu, „Pokaż w Finderze”. Kolejka jest przywracana po ponownym otwarciu aplikacji.
- **Akceleracja sprzętowa**: dekodowanie źródła też odbywa się sprzętowo (VideoToolbox), a koder sprzętowy działa w trybie priorytetu szybkości (pomiar na M4 Max 4K60: 1.85× → 2.33×, VMAF -0.2).
- **Pomijanie zbędnego skalowania**: po dodaniu pliku odczytywane są jego zakres kolorów (limited/full), proporcje piksela i obrót. Jeśli klip ma już rozmiar wyjściowy i potwierdzono ograniczony zakres, kwadratowe piksele i brak obrotu, jest kodowany bez scale/pad. Jeśli którakolwiek wartość jest nieznana (także w starszych plikach projektu), działa pełny łańcuch, jak dotąd. Obraz jest taki sam (wszystkie 300 klatek zgodne przy 10-bitowym wyjściu o ograniczonym zakresie); oryginały z kamer mają pełny zakres, więc ich to nie dotyczy.
- **Koduje dalej, gdy cię nie ma**: Mac nie przechodzi w stan uśpienia podczas kodowania (wyświetlacz może się wyłączyć), a kolejka przechodzi do następnego zadania nawet przy wyłączonym wyświetlaczu.
- **Automatyczny wybór szybkości**: podczas sprawdzania systemu Dadumi mierzy przepustowość sprzętowego dekodera i kodera tego Maca (około 20 s) i zapisuje ją jako profil urządzenia. Gdy dodajesz zadanie, profil i krótka analiza źródła (około 2 s) decydują, na ile części (1–3) oś czasu jest dzielona do kodowania równoległego, a faktyczna szybkość ukończonych zadań jest zapamiętywana na następny raz. Dla zadań trwających 5 minut lub dłużej Dadumi zamiast przewidywać mierzy szybkość kodowania dzielonego na faktycznym źródle (około 8 s). Metody o tej samej jakości są używane automatycznie, gdy są szybsze o co najmniej 15%; metody zmieniające wynik (jakość automatyczna → stała przepływność) są proponowane w oknie wyboru, gdy są wyraźnie szybsze.
- **Reguła nazwy pliku**: `{name}`, `{project}`, `{file}`, `{date}` (data nagrania z nazwy pliku, np. `VID_20261004_…`), `{today}`. Jeśli nazwa jest zajęta, dodawane jest `_2`, `_3`….
- Dadumi sprawdza czip, rdzenie, pamięć i dostępne kodery tego Maca i automatycznie stosuje **zalecane ustawienia**.

![Okno wyboru szybkości](docs/images/speed-plan.jpg)

> Przy dodawaniu do kolejki pokazywany jest szacowany czas każdej metody na podstawie pomiarów na tym Macu. Domyślna jest najszybsza metoda o tej samej jakości, a metody zmieniające wynik są oznaczone

### 5. Projekty i zabezpieczenia

- **Pliki projektu (`.dadumi`)**: zapisuj stan edycji, muzykę i ustawienia wyjścia i otwieraj je ponownie. Lista ostatnich projektów. Pliki `.minicut` z czasów wcześniejszej nazwy (MiniCut) nadal się otwierają.
- **Autozapis**: nawet bez zapisywania ostatni stan edycji jest zachowywany, więc po ponownym otwarciu aplikacji można kontynuować pracę.
- **Brakujące źródła**: jeśli plik źródłowy zniknął, bo dysk zewnętrzny został odłączony lub plik przeniesiono, jest oznaczany, a „Połącz ponownie…” pozwala wskazać jego nowe położenie. Plik zablokowany przez macOS nie jest pokazywany jako brakujący; przy próbie otwarcia dowiesz się, gdzie zezwolić na dostęp.
- **Sprawdzanie plików projektu**: otwarcie pliku projektu sprawdza ścieżki źródeł (tylko bezwzględne), liczby klatek na sekundę i ustawienia wyjścia, więc plik projektu otrzymany od kogoś innego nie przemyci innych poleceń do przetwarzania wideo (ffmpeg).
- **Presety**: zachowuj ustawienia wyjścia i listę muzyki pod wybraną nazwą.
- **Ochrona pliku wyjściowego**: podczas kodowania Dadumi zapisuje do pliku tymczasowego (`.part`) i zmienia jego nazwę na docelową dopiero po powodzeniu. Nawet jeśli aplikacja zostanie wymuszenie zamknięta, pozostałe procesy ffmpeg i pliki tymczasowe są sprzątane. Zakończenie w trakcie kodowania wymaga potwierdzenia.

### 6. Sprawdzanie systemu

![Sprawdzanie systemu](docs/images/self-check.jpg)

> Kompilacja wydania (v0.1.1, LGPL ffmpeg 9.0.2). Kodery programowe (x265 · x264) nie są dołączone, więc ukryta jest tylko ta metoda, a powiadomienia o zakończeniu są pokazane jako zależne od ustawień macOS

Przy pierwszym uruchomieniu (i w dowolnej chwili z Pomoc > Sprawdzanie systemu…) aplikacja faktycznie testuje używane komponenty: uruchamianie ffmpeg i ffprobe, próbne kodowanie sprzętowe H.265/H.264, analizę jakości (VMAF), zapis do folderu wyjściowego i wolne miejsce oraz wydajność kodowania (przepustowość sprzętowego dekodera i kodera). Metody kodowania, których nie można użyć na tym Macu, są zablokowane w opcjach, a zalecane ustawienia są odpowiednio dostosowywane.

- **Folder wyjściowy**: jeśli folder wyjściowy jest na dysku zewnętrznym lub NAS albo w folderze Dokumenty, Biurko lub Pobrane, automatyczne sprawdzanie przy starcie go pomija, aby zaraz po uruchomieniu nie pojawiło się pytanie o uprawnienia. Takie foldery są sprawdzane, gdy ponownie uruchomisz sprawdzanie lub dodasz zadanie do kolejki. Jeśli dysk nie jest podłączony, pojawia się komunikat „Dysk nie jest podłączony”.
- **Powiadomienia o zakończeniu**: włącza się je i wyłącza w macOS w Ustawienia systemowe > Powiadomienia > Dadumi. Aplikacja nie może sprawdzić, czy są włączone, więc wskazuje to miejsce.

### 7. Uprawnienia macOS

- **Jedyne potrzebne uprawnienie to dostęp do plików i folderów**: foldery Biurko, Dokumenty i Pobrane, karty SD i dyski zewnętrzne (woluminy wymienne) oraz NAS (woluminy sieciowe). Dadumi nie korzysta z pełnego dostępu do dysku, Zdjęć, kamery, mikrofonu, nagrywania ekranu ani sieci lokalnej.
- **Pytania z wyjaśnieniem**: gdy macOS prosi o dostęp, pokazuje, do czego Dadumi go potrzebuje (aby otwierać dodane wideo i muzykę oraz zapisywać wyniki w wybranym folderze wyjściowym), w 16 językach.
- **Naprawa od razu**: gdy coś się nie uda, bo dostęp został zablokowany, baner błędu, kolejka kodowania i sprawdzanie systemu pokazują, gdzie na niego zezwolić, oraz przycisk **Otwórz ustawienia**, który otwiera Ustawienia systemowe > Prywatność i ochrona > Pliki i foldery.
- **Zachowywane przy aktualizacjach**: każda wersja jest podpisana tym samym Developer ID, więc instalacja nowej wersji na starszą zachowuje przyznane uprawnienia.

---

## Język

Interfejs jest dostępny w 16 językach: 한국어 (domyślny) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- Na początku Dadumi używa **języka macOS** (pierwszego języka w Ustawienia systemowe > Ogólne > Język i region). Jeśli ten język nie jest obsługiwany, używany jest angielski.
- Aby go zmienić, wybierz język z **menu języka na górnym pasku** lub z **Widok > Język (Language)** na pasku menu. Zmiana następuje od razu (także w menu aplikacji) i jest zapamiętywana na następny raz. Wybierz **Automatycznie (język systemu)**, aby znów używać języka macOS.
- Elementy rysowane przez sam macOS, np. przyciski w panelach otwierania i zachowywania, są w języku macOS. Wyjaśnienia w pytaniach macOS o dostęp do folderów i dysków również są dostępne we wszystkich 16 językach, więc pojawiają się w języku macOS.
- Notatki i komunikaty o błędach zadań, które już były w kolejce, pozostają w języku, w którym je utworzono.
- Tłumaczenia znajdują się w `app/src/locales/<language>/*.json`; językiem źródłowym jest koreański (`ko`). Tłumaczenia inne niż koreańskie nie zostały jeszcze sprawdzone przez rodzimych użytkowników języka. Gdy zmieniasz teksty, każdy język musi mieć te same klucze; test katalogu w `npx vitest run` wychwytuje brakujące klucze i symbole zastępcze.

---

## Skróty klawiszowe

| Klawisz | Działanie |
|---|---|
| `Space` | Odtwarzaj / pauza (także przyciski ⏮ ▶ ⏭ pod podglądem) |
| Naciśnij i przeciągnij w lewo/prawo na osi czasu | Przesuwa głowicę odtwarzania (w dowolnym miejscu linijki czasu, ścieżki wideo lub muzyki). Przyciąga do granic, początku, końca i znaczników I/O |
| Przeciąganie z `⌥` / z `⌘` | Precyzyjny ruch z prędkością 1/10 / bez przyciągania |
| Przesunięcie dwoma palcami w lewo/prawo na gładziku | Lekko przesuwa głowicę odtwarzania (z `⌥`: precyzyjniej) |
| Najechanie na oś czasu | Scena (miniatura) i czas w tym miejscu |
| `←` / `→` | O jedną klatkę (według fps źródła; z `Shift`: o 5 sekund) |
| `Home` / `End` | Na początek / na koniec |
| `B` | Podziel w miejscu głowicy odtwarzania |
| `Delete` | Usuń zaznaczone fragmenty (kolejne się przesuwają) |
| `I` / `O` | Początek / koniec zakresu |
| `Esc` | Usuń zaznaczenie |
| `⌘Z` / `⇧⌘Z` | Cofnij / Przywróć |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | Nowy projekt / Otwórz / Zachowaj / Zachowaj jako |
| `⇧⌘I` / `⇧⌘M` | Dodaj wideo / Dodaj muzykę |
| `⌘E` | Dodaj do kolejki (według trybu wyjścia) |
| `⌘/` | Skróty i obsługa |

Skróty działają także przy aktywnym polskim (lub innym) źródle wprowadzania, bo opierają się na fizycznych klawiszach.

---

## Sposób pracy

1. Kliknij **Dodaj pliki** lub przeciągnij pliki wideo na okno → zostaną połączone po kolei na osi czasu
2. Wytnij niepotrzebne części klawiszem `B` i naciśnij `Delete` (albo zaznacz zakres klawiszami `I`/`O` i wytnij go)
3. Przy kilku klipach wybierz **tryb wyjścia** — Połącz w jedno (jedno wideo) / Po jednym na klip (jedno wideo na klip)
4. Kliknij **Dodaj muzykę** → muzyka automatycznie wypełni długość wideo i zostanie ucięta na końcu (w razie potrzeby włącz kolejność losową lub wybierz utwór startowy)
5. Sprawdź styl kolorów — wybierz go w **Porównaj style kolorów…** i zastosuj do wszystkiego (przy „Po jednym na klip” można go też ustawić dla każdego klipu)
6. **Dodaj do kolejki** (`⌘E`) → kliknij **Rozpocznij kodowanie** w kolejce kodowania, obserwuj postęp i otrzymaj powiadomienie po zakończeniu

Obsługiwane formaty: wideo `mp4 mov m4v mkv avi mts m2ts`, muzyka `mp3 wav m4a aac flac ogg aif aiff`.

---

## Wymagania

- **Mac z Apple Silicon** (arm64)
- **macOS 13 (Ventura) lub nowszy** — dla kompilacji zawierających ffmpeg na licencji LGPL do dystrybucji ([docs/runtime-deps.md](docs/runtime-deps.md)). Lokalna kompilacja deweloperska (kopiująca ffmpeg z Homebrew) działa tylko na tej wersji macOS, na której ją zbudowano, lub nowszej.
- Nic więcej nie trzeba instalować. ffmpeg i ffprobe są dołączone do aplikacji.

## Instalacja i pierwsze uruchomienie

1. Pobierz `Dadumi_<version>_aarch64.dmg` z [Releases](https://github.com/pathcosmos/dadumi/releases), otwórz go i przeciągnij Dadumi do folderu `Aplikacje`. Aplikacja jest podpisana Developer ID i poświadczona przez Apple, więc przy pierwszym uruchomieniu trzeba tylko raz potwierdzić otwarcie aplikacji pobranej z internetu.
2. Przy pierwszym uruchomieniu otwiera się sprawdzanie systemu i przez około 20 sekund mierzy szybkość kodowania sprzętowego (zapisuje tylko do folderu tymczasowego).
3. **Zezwól na dostęp do plików i folderów**: macOS pyta, gdy Dadumi po raz pierwszy otwiera folder Biurko, Dokumenty lub Pobrane, kartę SD lub dysk zewnętrzny (wolumin wymienny) albo NAS (wolumin sieciowy). Kliknij Zezwól. Aktualizacje zachowują te uprawnienia.
   - Jeśli kliknięto Nie zezwalaj, włącz dostęp w **Ustawienia systemowe > Prywatność i ochrona > Pliki i foldery > Dadumi**. Gdy coś się nie uda, bo dostęp został zablokowany, obok błędu pojawia się przycisk „Otwórz ustawienia”.
   - Dadumi nie korzysta z pełnego dostępu do dysku, Zdjęć, kamery, mikrofonu ani nagrywania ekranu.
   - Pierwsze zadanie z karty SD lub NAS uruchamiaj przy odblokowanym ekranie; na zablokowanym ekranie nikt nie odpowie na pytanie o uprawnienia.
4. **Powiadomienia o zakończeniu** włącza się i wyłącza w macOS w Ustawienia systemowe > Powiadomienia > Dadumi.
5. **Aktualizacje**: gdy wyjdzie nowa wersja, Dadumi przy uruchomieniu pokaże powiadomienie w prawym górnym rogu. Aktualizacje instaluje się z menu: w **Aktualizacja > Sprawdź uaktualnienia…** (lub **Aktualizacja > Zainstaluj Dadumi 0.x…**, gdy nowa wersja została już znaleziona) kliknij **Aktualizuj teraz** — pobierze aktualizację, podmieni się i uruchomi ponownie (edytowany projekt i kolejka zostaną zachowane). Nic nie jest pobierane ani instalowane samoczynnie, a podczas kodowania zaktualizujesz po jego zakończeniu. Wersje 0.1.2 i starsze nie mają tej funkcji, więc raz zastąp je z pliku dmg.

## Budowanie

Narzędzia deweloperskie: Node.js + pnpm, Rust, Python 3. Lokalna kompilacja deweloperska wymaga też `ffmpeg` z Homebrew.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` kopiuje ffmpeg z Homebrew i potrzebne mu biblioteki do `src-tauri/resources` za pomocą `scripts/bundle-ffmpeg.py`, a następnie buduje aplikację (lokalny rozwój, GPL). Wynik: `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Stały podpis (zalecane)**: kompilacja bez certyfikatu dostaje podpis ad-hoc, więc macOS może traktować każdą kompilację jak inną aplikację.
Jeśli w pęku kluczy masz certyfikat do podpisywania kodu, podczas budowania przekaż jego SHA-1 (lub nazwę) w `APPLE_SIGNING_IDENTITY`.
Aplikacja (`tauri build`) oraz dołączony ffmpeg i biblioteki (`bundle-ffmpeg.py`) są podpisywane tym samym certyfikatem, a designated requirement aplikacji
ma wtedy postać „bundle ID + nazwa certyfikatu”, więc przebudowana aplikacja jest rozpoznawana jako ta sama.

1. Utwórz certyfikat (raz): w Xcode > Settings > Accounts zaloguj się swoim Apple ID → wybierz zespół → Manage Certificates… → + → Apple Development. Wystarczy darmowe Apple ID.
2. Znajdź SHA-1: to 40-znakowa wartość w wierszu `Apple Development: <name> (<ID>)` w wyniku poniższego polecenia. Jeśli dwa certyfikaty mają tę samą nazwę, użyj SHA-1 zamiast nazwy.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Kompilacje dystrybucyjne działają tak samo (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
Certyfikat Apple Development służy do programowania na własnym Macu. Aby dystrybuować aplikację innym osobom, potrzebny jest certyfikat Developer ID i notaryzacja ([docs/distribution.md](docs/distribution.md)).
Sprawdzenie: `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` powinno pokazać `Authority=Apple Development: …` i `TeamIdentifier`.

**Kompilacja dystrybucyjna (macOS 13 lub nowszy, ffmpeg LGPL)**: buduje aplikację i dmg do wydania w serwisie GitHub jednym poleceniem.

```bash
pnpm build:release
```

Co robi `scripts/build-release.py`:
- Pobiera ffmpeg LGPL z wydania [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), weryfikuje go za pomocą `.sha256` i dodaje. Plik pochodzi z workflow GitHub Actions „Build ffmpeg” (lub z `scripts/build-ffmpeg.sh`). Aby użyć pliku, który już masz, przekaż `--prebuilt <tar.gz>`.
- Buduje aplikację i dmg w `app/src-tauri/target/dist/release/bundle/`, oddzielnie od kompilacji deweloperskich. Nie nadpisuje uruchomionej kompilacji deweloperskiej, a po zakończeniu przywraca deweloperski ffmpeg (`src-tauri/resources`).
- Sprawdza, czy podpis pakietu jest nienaruszony, czy ffmpeg jest na licencji LGPL i używa tylko bibliotek systemowych, czy minimalny macOS to 13 oraz czy licencje są dołączone. Jeśli któreś sprawdzenie się nie powiedzie, wypisuje problemy i kończy działanie z błędem.

Bez certyfikatu cały pakiet dostaje podpis ad-hoc (`signingIdentity: "-"` w `tauri.conf.json`). Ponieważ nie jest poświadczony, osoby, które go pobiorą, muszą raz kliknąć **Ustawienia systemowe > Prywatność i ochrona > Otwórz mimo to**.

**Podpis Developer ID i notaryzacja (po dołączeniu do Apple Developer Program, zalecane)**: tworzy dmg, który otwiera się bez ostrzeżeń.

1. Certyfikat (raz): Xcode > Settings > Accounts > wybierz zespół > Manage Certificates… > + > **Developer ID Application**. Może go utworzyć tylko Account Holder.
2. Konto do notaryzacji (raz): utwórz hasło dla aplikacji na appleid.apple.com > Sign-In and Security > App-Specific Passwords, a następnie zapisz je w pęku kluczy (polecenie zapyta o hasło). Swój Team ID znajdziesz na developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Zbuduj, przekazując SHA-1 certyfikatu `Developer ID Application: …`:

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

Aplikacja i dołączony ffmpeg są podpisywane z hardened runtime i bezpiecznym znacznikiem czasu (oba są wymagane do notaryzacji), a profil notaryzacji jest sprawdzany przed rozpoczęciem budowania. Jeśli sprawdzenia przejdą, dmg jest podpisywany, wysyłany do notaryzacji (zwykle kilka minut), zszywany (staple) i sprawdzany przez Gatekeeper pod kątem „Notarized Developer ID”. Jeśli Apple go odrzuci, skrypt wypisuje dziennik Apple i kończy działanie. Użyj `--notary-profile` dla innej nazwy profilu lub `--no-notarize`, aby przetestować tylko podpisywanie.
Nie dystrybuuj aplikacji zbudowanej przez `pnpm build:app` (lokalny rozwój, GPL).

**Pliki automatycznych aktualizacji**: przy notaryzacji skrypt tworzy też `Dadumi_<wersja>_aarch64.app.tar.gz`, `.sig` i `latest.json` w `release/bundle/updater/` (aplikacja jest osobno notaryzowana i zszywana z wynikiem, a potem pakowana i podpisywana). Zainstalowane kopie czytają `latest.json` z najnowszego wydania na GitHubie, więc prześlij te trzy pliki do wydania razem z dmg. Klucz podpisu aktualizacji jest niezależny od certyfikatów Apple: utwórz go raz (poniżej) i wpisz zawartość pliku `.pub` w `plugins.updater.pubkey` w `tauri.conf.json`. **Po utracie klucza nie da się już wysyłać aktualizacji do zainstalowanych kopii**, więc zrób kopię zapasową. Ścieżka klucza: `--updater-key`; hasło: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` lub element pęku kluczy `dadumi-updater`; bez tych plików: `--no-updater` ([docs/distribution.md](docs/distribution.md), sekcja 10, po koreańsku).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

Kompilacja LGPL nie zawiera x264 ani x265, więc tryb „Programowy 2-pass” jest ukryty. Nie dotyczy to trybu domyślnego (sprzętowa jakość automatyczna HEVC).

Uruchamianie w trybie deweloperskim:

```bash
pnpm tauri dev
```

## Testy

```bash
cd app && npx vitest run
```

```bash
cd app/src-tauri && cargo test
```

Testy, które kodują prawdziwe wideo (`src/core/e2e*.test.ts`), uruchamiają się tylko wtedy, gdy podasz ścieżkę do przykładowego wideo w zmiennej środowiskowej.

## Struktura

```
app/
  src/core/         główna logika: edycja, układ muzyki, korekcja kolorów, budowanie poleceń, kolejka, dobór jakości (z testami)
  src/components/   komponenty UI (edytor osi czasu, ustawienia wyjścia, kolejka, porównanie kolorów, sprawdzanie systemu)
  src/i18n/         konfiguracja i18next, wybór języka i test katalogu
  src/locales/      teksty UI dla każdego języka (ko = źródło; native.json jest używany po stronie Rust)
  src-tauri/        backend w Rust (uruchamianie ffmpeg i postęp, pliki, menu, obsługa zamykania)
  scripts/          skrypty dołączania ffmpeg
docs/               plany projektu i usprawnień, kontrole dystrybucji i publikacji, zależności uruchomieniowe (po koreańsku)
```

Zbudowane z użyciem [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite i [i18next](https://www.i18next.com); przetwarzanie wideo: [FFmpeg](https://ffmpeg.org).

## Dokumenty (po koreańsku)

- [docs/agents.en.md](docs/agents.en.md) (po angielsku) — korzystanie z Dadumi przez agentów AI (Claude, Codex, …): podłączanie serwera MCP, przekazywanie plików przez `open`, format pliku projektu (.dadumi) i jego [schemat JSON](docs/dadumi-project.schema.json)
- [docs/dev-setup.md](docs/dev-setup.md) — kontynuowanie pracy na innym Macu: narzędzia, budowanie, testy, tryby pomiarowe i testowe
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — pomiary i wyniki wydajności kodowania, goal text dla kolejnej pracy (sekcja 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — plan usprawnień i wyniki
- [docs/distribution.md](docs/distribution.md) — wydania w serwisie GitHub i dystrybucja w App Store
- [docs/runtime-deps.md](docs/runtime-deps.md) — komponenty potrzebne w czasie działania i sposób dostarczania ffmpeg
- [docs/publish-check.md](docs/publish-check.md) — kontrole przed upublicznieniem, badanie nazwy i znaków towarowych

## Zmiany

Funkcje widoczne dla użytkownika według dat (najnowsze na górze). Pełna historia znajduje się w [koreańskim README](README.md#변경-이력).

### 2026-11-30
- **Informacje o uprawnieniach przy pierwszej instalacji**: gdy macOS pyta o dostęp do folderu lub dysku, pokazuje teraz powód w 16 językach (Info.plist i `InfoPlist.strings`). Gdy dostęp jest zablokowany, błędy, kolejka i sprawdzanie systemu pokazują, gdzie na niego zezwolić, oraz przycisk „Otwórz ustawienia”. Automatyczne sprawdzanie przy starcie nie dotyka już folderu wyjściowego na dysku zewnętrznym, NAS ani w folderze Dokumenty, więc zaraz po uruchomieniu nie pojawia się pytanie. Źródła zablokowane przez macOS nie są już pokazywane jako „brak oryginału”, folder wyjściowy na odłączonym dysku pokazuje teraz „Dysk nie jest podłączony” zamiast „brak uprawnień”, a wiersz powiadomień w sprawdzaniu systemu, który zawsze pokazywał „Dozwolone”, wskazuje teraz Ustawienia systemowe.
- **Kompilacje wydań**: `pnpm build:release` buduje z ffmpeg LGPL, sprawdza podpis, licencje i minimalną wersję macOS, a po podaniu certyfikatu Developer ID przeprowadza notaryzację. Pierwsze wydanie: [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Sprawdzanie plików projektu**: wyrażenie liczby klatek na sekundę, ustawienia i ścieżki źródeł w plikach projektu są sprawdzane, więc spreparowany plik nie może dołączyć filtrów ffmpeg.
- **Odsłuchiwanie utworów z listy muzyki** ([#8](https://github.com/pathcosmos/dadumi/pull/8)): przycisk ▶/■ przy każdym utworze odtwarza tylko ten utwór, jeden naraz.
  - Pod odtwarzanym utworem pasek postępu z kształtem fali i czas; kliknięcie paska przeskakuje w to miejsce.
  - Utwór ucinany na końcu wideo ma „Odsłuchaj cięcie”, które odtwarza 10 sekund przed cięciem z takim samym zanikaniem jak przy kodowaniu i zatrzymuje się w miejscu cięcia, oznaczonym pomarańczową linią na pasku.
  - Gdy „Wyrównaj głośność utworów” jest włączone, utwory grają z wyrównaną głośnością (wszystkie są ściszane w tej samej proporcji, jeśli któryś przekroczyłby 100%), a lista i główny podgląd zatrzymują się nawzajem, więc nigdy nie grają razem.
  - Nowe teksty we wszystkich 16 językach.
- **Taśma filmowa** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)): fragmenty na ścieżce wideo pokazują miniatury scen, a najechanie na oś czasu lub przeciąganie po niej pokazuje scenę i czas w tym miejscu.
  - Jedno przejście ffmpeg czyta tylko klatki kluczowe (dekodowanie sprzętowe, niski priorytet) i zapisuje miniaturę co 2 sekundy, z pamięcią podręczną dla każdego pliku (ścieżka, rozmiar, czas modyfikacji). Zestawy nieużywane przez 60 dni i wszystko ponad 1 GB są usuwane przy uruchomieniu.
  - Podczas tworzenia miniatur te już gotowe pojawiają się co 1.5 sekundy. 30-minutowe źródło na karcie SD potrzebuje ponad 20 minut na ukończenie, a wcześniej do tego czasu nic się nie pokazywało.
  - **Najpierw używane części**: miniatury nadal powstawały od początku pliku, więc jeśli oś czasu używała późnej części (np. 24. minuty), jej miniatury pojawiały się po ponad 20 minutach, a do tego czasu fragment był ciemnym pustym miejscem. Teraz używane części (5 sekund wokół każdego fragmentu) najpierw dostają około 40 miniatur na plik dzięki przeskakiwaniu od razu do tych miejsc (około 0.6 s na każdą), a wypełnianie po kolei rusza, gdy każdy plik ma to za sobą. Przy trzech 30-minutowych źródłach 4K na karcie SD używane części wypełniły się w 15–25 sekund na plik, wszystkie trzy w niecałą minutę (wcześniej: ponad 25 minut na plik). Gdy oba etapy czytają to samo źródło naraz, na karcie SD oba zwalniają, więc działają jeden po drugim.
  - Miejsca jeszcze bez miniatury zachowują pasek w kolorze klipu zamiast ciemnego pustego miejsca.
  - Zamknięcie aplikacji zatrzymuje też ffmpeg, który tworzy miniatury.
- **Pomijanie zbędnego skalowania** ([#6](https://github.com/pathcosmos/dadumi/pull/6)): klip, który już pasuje do wyjścia (rozmiar, ograniczony zakres, kwadratowe piksele, bez obrotu), jest kodowany bez scale/pad. Gdy coś jest nieznane, pozostaje pełny łańcuch; wartości są zapisywane w plikach projektu (i odczytywane ponownie po ponownym połączeniu pliku). Próbne kodowania do sprawdzania jakości używają tego samego filtra.
- **Język przy pierwszym uruchomieniu** ([#7](https://github.com/pathcosmos/dadumi/pull/7)): pierwszy ekran i sprawdzanie systemu nie migają już po koreańsku; bez zapisanego wyboru aplikacja uruchamia się w języku macOS (po angielsku, jeśli ten nie jest obsługiwany).
- **Stały podpis dla kompilacji deweloperskich**: gdy ustawiono `APPLE_SIGNING_IDENTITY`, dołączone ffmpeg, ffprobe i biblioteki są podpisywane tym samym certyfikatem co aplikacja, więc macOS traktuje przebudowaną aplikację jako tę samą (zobacz [Budowanie](#budowanie)).
- **Bez pozostałości w folderach wyjściowych na NAS**: sprawdzanie zapisu w folderze wyjściowym nie zostawia już plików `._.dadumi-check-…` na woluminach SMB.

### 2026-11-29
- **Przeciąganie głowicy odtwarzania**: przy dużych ruchach najpierw pokazywana jest najbliższa klatka kluczowa, więc nawet źródła 4K nadążają od razu, a zatrzymanie lub puszczenie ustawia dokładną klatkę. Głowica przyciąga do granic, początku, końca i znaczników I/O (`⌘`: wyłączone), `⌥` daje precyzyjny ruch z prędkością 1/10, a przesunięcie palcami na gładziku lekko ją przesuwa. Krok klawiszem strzałki to jedna klatka według fps źródła.
- **Muzyka w podglądzie**: po dodaniu muzyki odtwarzanie gra ustawioną muzykę zamiast oryginalnego dźwięku (lub zmiksowaną z nim, gdy jest zachowany), w tych samych miejscach, z tymi samymi poziomami, pojawianiem się i zanikaniem co przy kodowaniu.
- **Języki**: interfejs jest dostępny w 16 językach, domyślnie używa języka macOS i można go przełączyć na górnym pasku lub w Widok > Język (Language).
- **Tryb wyjścia**: w każdym projekcie wybiera się „Połącz w jedno / Po jednym na klip”, a „Dodaj do kolejki” stosuje się do tego wyboru.
- **Style kolorów**: style dla poszczególnych klipów wybiera się tylko przy „Po jednym na klip”. „Połącz w jedno” używa jednego stylu, a dla pojedynczego klipu dostępne jest tylko „Bez korekcji”.
- **Pochodzenie zadań w kolejce**: każde zadanie pokazuje, z jakiego projektu i trybu pochodzi, a przy „Po jednym na klip” — który to klip.
- **Losowa kolejność muzyki**: utwory są tasowane tak, aby ten sam utwór nigdy nie grał dwa razy z rzędu; „Potasuj ponownie” tworzy nową kolejność. Przy „Po jednym na klip” każde wideo dostaje inną kolejność.
- **Utwór startowy**: wybierz utwór, który gra na samym początku, w kolejności listy lub losowo.
- **Wybór szybkości dla długich zadań**: zadania trwające 5 minut lub dłużej mierzą szybkość kodowania dzielonego na faktycznym źródle (szacunek z dokładnością ±5% dla 30-minutowego zadania na Mac mini M6).
- **Postęp dodawania do kolejki**: po „Dodaj do kolejki” (⌘E) aplikacja pokazuje każdy krok aż do umieszczenia zadania w kolejce (testy szybkości, sprawdzanie dekodowania/odczytu/zapisu, oczekiwanie na test porównawczy urządzenia) wraz z czasem, który upłynął, postępem i pozostałym czasem, a następnie potwierdza „✓ Dodano do kolejki”. Podczas dodawania przycisk jest zablokowany, a „Anuluj” od razu przerywa pomiar.
- **Dolny pasek karty kolejki kodowania**: pokazuje „▶ Rozpocznij kodowanie / ⏸ Wstrzymaj” i „Wyczyść ukończone” zamiast „Dodaj do kolejki”. Anulowanie i usuwanie pojedynczych zadań pozostaje na liście.

## Licencja i informacje

- Kod Dadumi jest udostępniany na [licencji MIT](LICENSE).
- FFmpeg dołączony do aplikacji działa jako osobny program. Kompilacje dystrybucyjne używają ffmpeg na licencji **LGPL** i zawierają tekst licencji oraz informacje o kompilacji (`Contents/Resources/licenses/`). ffmpeg z Homebrew w lokalnych kompilacjach deweloperskich jest na licencji **GPLv3** z x264 i x265, więc nie jest używany do dystrybucji.
- Dadumi nie jest powiązane z Blackmagic Design ani DaVinci Resolve.

## Nazwa

„Dadumi” (다듬이) to tradycyjne koreańskie narzędzie do wygładzania tkaniny przez wyklepywanie, a słowo pochodzi od „다듬다” (przycinać, dopracowywać). Aplikacja nosi nazwę od tego, co robi: tnie i łączy nagrane filmy, dopracowując je w jedną całość. Wczesna robocza nazwa to MiniCut (zmieniona, bo istnieją aplikacje i projekty o tej nazwie; zobacz [docs/publish-check.md](docs/publish-check.md), sekcja 6).

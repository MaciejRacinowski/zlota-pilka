# Złota Piłka – strona głosowania i tryb gali

Strona do głosowania na klipy roku z Discorda, w klimacie gali Ballon d'Or: czerń, złoto, scena i reflektory.

- **index.html** – głosowanie. Na wejściu reflektor zapala się nad złotym trofeum 3D (z rokiem wygrawerowanym na tabliczce). Po oddaniu głosu reflektor pada na wybrany klip, a reszta przygasa. Za komplet głosów jest imienne zaproszenie na galę z przyciskiem „dodaj do kalendarza”. Po gali zwycięzcy stoją w świetle z procentami głosów.
- **gala.html** – prezentacja do udostępnienia ekranu: nominowani ustawieni w łuk jak na scenie (klik = odtwarzanie), koperta otwierana w 3D przy werblu, a przy nagrodzie głównej nazwa zwycięskiego klipu graweruje się na trofeum. Na koniec lecą napisy końcowe ze wszystkimi zwycięzcami. Dźwięki (werbel, fanfara, oklaski, grawerowanie) są generowane w przeglądarce, bez plików.
- **config.js** – jedyny plik, który edytujesz: nazwa, daty, kategorie, klipy. Kolejność kategorii w pliku = kolejność na stronie i na gali, a nagroda główna (`glowna: true`) zawsze idzie na koniec.
- **supabase.sql** – baza głosów (wklejasz raz)
- **assets/** – style, skrypty, fonty i biblioteki (wszystko lokalnie, bez zewnętrznych CDN-ów)
- **src/trophy3d.src.js** – źródło trofeum 3D (niepotrzebne do działania strony)

## Jak działa głosowanie: dwa etapy

1. **Kategorie** (do `glosowanieDo` w config.js, w bazie `voting_ends`). Każdy oddaje po jednym głosie w każdej kategorii: Fail roku, Rage roku, Poliglota roku itd.
2. **Finał** (od końca kategorii do `finalDo`, w bazie `final_ends`). Zwycięzcy wszystkich kategorii stają się nominowanymi do nagrody głównej i każdy oddaje jeszcze jeden głos. Remis w kategorii oznacza, że do finału wchodzą wszyscy remisujący. Jeśli jeden klip wygra dwie kategorie, w finale jest raz.

Strona sama przełącza się między etapami według dat. W trakcie finału wyniki kategorii są dalej tajne: widać tylko, które klipy przeszły dalej, a nie które kategorie wygrały. Na gali najpierw otwierane są koperty kategorii, a na końcu finał z trofeum.

**Daty muszą się zgadzać** w dwóch miejscach: `glosowanieDo` = `voting_ends` i `finalDo` = `final_ends`. Strona pokazuje terminy z config.js, ale pilnuje ich baza.

## 0. Podgląd od razu (tryb demo)

Otwórz `index.html` w przeglądarce. Bez uzupełnionego Supabase strona działa w **trybie demo**: głosy zapisują się tylko u Ciebie, a `gala.html` pokazuje losowe wyniki. Dzięki temu przećwiczysz galę i sprawdzisz klipy jeszcze przed konfiguracją.

W demo możesz podejrzeć każdy etap: `index.html?final=1` to finał, a `index.html?wyniki=1` to strona po gali z wynikami.

> Jeśli coś się nie wczytuje z `file://`, uruchom lokalny serwer w folderze: `npx serve` albo `python -m http.server` i wejdź na `http://localhost:...`

---

## 1. Baza – Supabase (ok. 5 min)

1. Załóż konto na **supabase.com** → **New project** (region: Frankfurt albo inny w Europie).
2. Otwórz `supabase.sql` i zmień rzeczy oznaczone `>>> ZMIEŃ <<<`:
   - **kod dostępu** (wrzucisz go na #ballon-dor, żeby głosowali tylko swoi),
   - **koniec głosowania w kategoriach i koniec finału** (`voting_ends`, `final_ends`, te same daty co w config.js),
   - **swoje Discord ID** (Discord → Ustawienia → Zaawansowane → *Tryb dewelopera*, potem PPM na siebie → *Kopiuj ID użytkownika*). Tylko osoby z tej listy widzą wyniki przed galą.
3. W Supabase: **SQL Editor** → wklej cały plik → **Run**.
4. **Project Settings → API** (albo **Data API**): skopiuj **Project URL** i klucz **anon / publishable** do `config.js` → `supabase.url` i `supabase.anonKey`.

> Klucz anon jest publiczny z założenia. Głosów pilnują reguły w bazie: każdy widzi tylko swoje głosy, nie da się dopisać głosu bez kodu ani po terminie, a wyniki widzą tylko admini.

## 2. Logowanie przez Discord (ok. 5 min)

1. **discord.com/developers/applications** → **New Application** (nazwa np. „Złota Piłka”).
2. Zakładka **OAuth2** → **Redirects** → dodaj:
   `https://TWOJ-PROJEKT.supabase.co/auth/v1/callback`
   (adres projektu masz w Supabase). Zapisz.
3. Skopiuj **Client ID**, kliknij **Reset Secret** i skopiuj **Client Secret**.
4. Supabase → **Authentication → Sign In / Providers → Discord** → włącz, wklej ID i Secret → Save.
5. Supabase → **Authentication → URL Configuration**:
   - **Site URL**: adres Twojej strony (np. `https://twojnick.github.io/zlota-pilka/`)
   - **Redirect URLs**: dodaj ten sam adres z `**` na końcu, np. `https://twojnick.github.io/zlota-pilka/**`
     (do testów lokalnych dodaj też `http://localhost:3000/**` albo port, którego używasz)

## 3. Hosting – GitHub Pages (ok. 3 min)

1. GitHub → **New repository** (np. `zlota-pilka`, Public).
2. **Add file → Upload files** → przeciągnij **całą zawartość** tego folderu (razem z folderem `assets`) → Commit.
3. **Settings → Pages** → *Deploy from a branch* → `main` / `(root)` → Save.
4. Po minucie strona działa pod `https://twojnick.github.io/zlota-pilka/`.

Później `config.js` możesz edytować prosto w przeglądarce na GitHubie (ikonka ołówka), a strona sama się zaktualizuje.

*Alternatywa:* **Netlify** (app.netlify.com) → załóż konto → przeciągnij folder. Bez konta strona znika po godzinie.

## 4. Klipy i kategorie

**Najszybciej: kreator `narzedzie.html`.** Otwórz go w przeglądarce (najlepiej przez `npx serve`, tak jak podgląd), przeciągnij wszystkie pliki z klipami, popraw tytuły, zaznacz ptaszkami kategorie i kliknij „Pobierz config.js”. Podmień nim plik w folderze strony, a same filmy skopiuj do folderu `klipy/` bez zmieniania nazw. **Nie musisz zmieniać nazw plików:** tytuły powstają same, z daty w nazwie pliku („Klip z 12 marca”), z czytelnej nazwy albo z numeru („Klip 12”), a autor jest opcjonalny. Pliki nazwane `Autor - Tytuł.mp4` dostaną autora i tytuł automatycznie. Postęp zapisuje się w przeglądarce, więc możesz robić to na raty.

**Szybkie przypisywanie.** W kreatorze kliknij „Szybkie przypisywanie”: klipy lecą jeden po drugim na dużym odtwarzaczu, a kategorie zaznaczasz klawiszami.

| Klawisz | Co robi |
|---|---|
| 1–9, 0 | zaznacza lub odznacza kategorię (1 = pierwsza na liście, 0 = dziesiąta, dalej Q, W, E…) |
| Enter lub → | następny klip |
| ← | poprzedni klip |
| Spacja | pauza |
| A | od początku |
| ↑ / ↓ | 5 sekund do tyłu / do przodu |
| S | prędkość 1×, 1,5×, 2× |
| Esc | zamknij (wraca do tabeli) |

Lista „Przeglądaj” po prawej zawęża klipy: same bez kategorii, same w kilku kategoriach albo tylko z jednej kategorii (dobre do sprawdzenia, czy nic tam nie trafiło przez pomyłkę). Pasek na górze pokazuje, ile klipów ma już kategorię.

**Kategorie poprawiasz w kroku 2**, w liście nad tabelą: zmiana nazwy i opisu, kolejność strzałkami ↑ ↓ (od niej zależą klawisze i kolejność na gali), ✕ usuwa, a „Scal z…” przenosi wszystkie klipy do innej kategorii i usuwa tę. Kreator podświetla kategorie o tej samej nazwie, np. „Random roku” i „Random Roku”. Kategoria z 0 klipami jest oznaczona jako „otwarta”, czyli głosujący wybiorą do niej klipy sami z całej galerii. Jeden klip może trafić do kilku kategorii. Klip bez żadnej kategorii nie ma szansy na finał, bo do finału wchodzą tylko zwycięzcy kategorii. Po zamknięciu karty wracasz w to samo miejsce, ale żeby znowu widzieć filmy, wrzuć pliki jeszcze raz w kroku 1 (przypisania zostają).

Jeśli wolisz ręcznie, poniżej jest opis formatu.

W `config.js` są dwie listy:

**`klipy`** – wszystkie klipy z roku, każdy wpisany **raz**:

```js
{ id: "k01", tytul: "Spadł z krzesła na callu", autor: "Nick", wideo: "https://youtu.be/xxxxxxxxxxx" },
```

W polu `wideo` możesz wpisać:

- **YouTube** (najlepiej jako *niepubliczny*), także Shorts: `https://youtu.be/xxxxxxxxxxx`
- **Streamable**: `https://streamable.com/abc123`
- **własny plik mp4**: wrzuć go do folderu `klipy/` w repo i wpisz `klipy/k01.mp4` (na GitHubie limit to 100 MB na plik)

**Za duże pliki?** GitHub Pages mieści do 1 GB na całą stronę, a przez przeglądarkę przyjmuje pliki do 25 MB. Uruchom `kompresuj-klipy.bat` (dwuklik w folderze strony; wymaga ffmpeg: `winget install Gyan.FFmpeg`). Zmniejsza klipy do 720p, zwykle 3–5 razy, i zapisuje je w folderze `klipy-male` z tymi samymi nazwami. Potem zamień foldery nazwami. Oryginały zostają nietknięte.

⚠️ **Nie używaj linków do załączników z Discorda** (`cdn.discordapp.com/...`). Wygasają po ok. 24 h.

**`kategorie`** – każda kategoria wskazuje klipy po `id`:

```js
{ id: "fail", nazwa: "Fail roku", opis: "…", nominowani: ["k03", "k11", "k19"] },
{ id: "zlota-pilka", nazwa: "Złota Piłka", glowna: true, nominowani: "zwyciezcy" },
```

Nagroda główna ma `nominowani: "zwyciezcy"`, czyli finał zwycięzców kategorii (opis wyżej, w „Jak działa głosowanie”). Jeśli wolisz jedno głosowanie bez finału, wpisz tam `"wszystkie"` i ustaw `final_ends` w bazie na tę samą datę co `voting_ends`.

`"wszystkie"` (w kategorii bez żadnego ptaszka w kreatorze) oznacza, że **głosujący sami przypisują klipy do kategorii**: na stronie jest jedna galeria wszystkich klipów, otwierasz klip i klikasz kategorię, w której na niego głosujesz (jeden głos na kategorię, ten sam klip może być w kilku). Na gali w takiej kategorii finalistami zostaje 5 klipów z największą liczbą głosów, a potem otwierana jest koperta. Listę id wpisz tylko wtedy, gdy chcesz sam wskazać nominacje w danej kategorii. W kategoriach z więcej niż 12 klipami strona sama pokazuje wyszukiwarkę i przycisk „Pokaż wszystkie”, a na gali zamiast łuku pojawia się ściana miniatur. Klipy oglądasz w okienku i możesz przechodzić strzałkami (na telefonie przesunięciem palca), a przycisk głosowania jest od razu pod filmem.

Jeśli w kategorii wpiszesz `id`, którego nie ma na liście klipów, w konsoli przeglądarki (F12) pojawi się ostrzeżenie z jego nazwą.

**Nie zmieniaj `id` klipów ani kategorii po starcie głosowania**, bo głosy są zapisane właśnie pod tymi id. Tytuły, opisy i linki możesz zmieniać kiedy chcesz.

## 5. Na Discordzie

1. Wrzuć link do strony i **kod dostępu** na #ballon-dor.
2. Każdy: loguje się przez Discord → wpisuje kod (raz) → głosuje.
3. Na hero widać frekwencję („X osób już zagłosowało”), więc można motywować spóźnialskich 😄

## 6. Gala

1. Otwórz `twoja-strona/gala.html` → **Zaloguj (prowadzący)** → powinno pojawić się „✓ Wyniki załadowane”.
2. **F** – pełny ekran. Na Discordzie udostępnij **ekran/okno z dźwiękiem**, żeby było słychać klipy i efekty.
3. Sterowanie: **→ / spacja** dalej (na kopercie i trofeum pierwsze naciśnięcie odpala odsłonięcie), **←** wstecz, **L** pokaż/ukryj liczbę głosów, **M** dźwięk, **Esc** zamknij klip.
4. Nagroda główna (kategoria z `glowna: true`) jest zawsze na końcu. Na slajdzie finalistów przy każdym klipie widać, którą kategorię wygrał. Na ostatnim slajdzie lecą napisy końcowe.

Pozycja w prezentacji jest w adresie (`gala.html#7`), więc po przypadkowym odświeżeniu wracasz w to samo miejsce.

## 7. Po gali

Żeby wyniki pojawiły się na stronie dla wszystkich (zwycięzcy w świetle reflektora, z procentami), w Supabase → SQL Editor uruchom:

```sql
update public.settings set results_public = true;
```

Inne przydatne komendy (przedłużenie głosowania, zmiana kodu) są na dole pliku `supabase.sql`.

---

**Uwaga:** darmowy projekt Supabase „zasypia” po tygodniu bez żadnego ruchu. Jeśli tak się stanie, wystarczy kliknąć *Restore* w panelu Supabase.

---

**Licencje:** fonty Marcellus i Jost (SIL Open Font License), three.js (MIT), supabase-js (MIT).

# Informacje ze świata technologii — wersja 3 (nowy wygląd)

## Co się zmieniło
- **Nowy wygląd**: jaśniejsze, bardziej "macOS Sonoma/Sequoia" tło z delikatnym kolorowym gradientem, szklane (frosted) karty, odświeżony pasek górny z polem wyszukiwania i przyciskiem odświeżania zamiast dużego tekstu "Twój dashboard".
- **Pasek "Na czasie"**: przewijany poziomo pasek z kilkoma najświeższymi newsami zebranymi ze wszystkich portali naraz.
- **Filtry portali**: klikalne „chipy" pod paskiem „Na czasie" — kliknij nazwę portalu, żeby pokazać tylko jego newsy; kliknij ponownie (albo „Wszystkie"), żeby wrócić do widoku pełnego.
- **Wyszukiwarka**: pole w górnym pasku filtruje newsy na żywo po tytule, we wszystkich kolumnach jednocześnie.
- **Odwiedzone newsy**: kliknięte artykuły są zapamiętywane w przeglądarce (localStorage) i later wyświetlane w przygaszonym kolorze, żeby łatwiej odróżnić to, co już czytałeś.
- **Odświeżanie**: działa dokładnie tak jak wcześniej — dane z RSS są cache'owane po stronie Workera na 15 minut, przycisk odświeżania pobiera je ponownie.

## Naprawione źródła
- **MyApple.pl** — portal przeszedł redesign, stary adres `/news_posts.atom` przestał działać. Nowy, potwierdzony adres to `https://myapple.pl/posts/rodzaj/news/feed`.
- **Tablety.pl** — zostawiłem standardowy `/feed`, ale dodałem mechanizm, który **automatycznie próbuje kilku adresów** dla jednego portalu, jeśli pierwszy zawiedzie (np. gdy portal czasowo blokuje zapytania albo zmienia adres kanału). To samo zabezpieczenie dodałem teraz do wszystkich portali, więc podobne problemy w przyszłości powinny się naprawiać same, bez mojej interwencji — a jeśli żaden z adresów nie zadziała, zobaczysz to samo co dotąd: komunikat "Nie udało się pobrać danych z tego portalu" przy tej jednej kolumnie.

## Struktura projektu (bez zmian względem poprzedniej wersji)
```
newsproject/
├── public/
│   └── index.html        ← cały nowy wygląd strony
├── src/
│   └── index.js           ← pobieranie/parsowanie RSS + serwowanie strony
├── wrangler.jsonc          ← konfiguracja (bez zmian)
└── README.md
```

Ponieważ struktura plików jest identyczna jak w działającej już wersji, **wystarczy podmienić zawartość trzech plików** (`public/index.html`, `src/index.js`, `README.md`) na GitHubie — nie trzeba nic przenosić ani zakładać od nowa. `wrangler.jsonc` możesz zostawić bez zmian (chyba że zmieniłeś nazwę projektu w Cloudflare).

## Jak podmienić pliki na GitHubie
1. Wejdź w plik `public/index.html` w repozytorium → ikona ołówka (✏️) → zaznacz całość (Ctrl+A) → wklej nową treść → **Commit changes**.
2. To samo dla `src/index.js`.
3. Cloudflare automatycznie wykryje push i zbuduje nową wersję (1–2 minuty).

## Jak później coś zmienić
- **Dodać/usunąć portal**: tablica `SOURCES` na górze `src/index.js`. Każdy portal może mieć teraz kilka adresów w polu `feeds: [...]` — pierwszy działający zostanie użyty.
- **Liczba newsów na portal**: stała `ITEMS_PER_SOURCE` (nadal 5).
- **Czas cache'owania**: stała `CACHE_TTL_SECONDS` (nadal 900 = 15 minut).
- **Liczba newsów w pasku "Na czasie"**: w `public/index.html`, w funkcji `buildHighlights`, liczba `8` na końcu (`pool.slice(0, 8)`).

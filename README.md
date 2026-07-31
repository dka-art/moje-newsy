# Informacje ze świata technologii — instrukcja wdrożenia (Workers + Static Assets)

Cloudflare od pewnego czasu domyślnie zakłada nowe projekty jako **Workers** (z tzw. Static Assets), a nie jako klasyczne "Pages". Dlatego struktura projektu wygląda teraz inaczej niż poprzednio — folder `functions/` nie jest już potrzebny.

## Struktura projektu
```
newsproject/
├── public/
│   └── index.html        ← strona, którą widzisz w przeglądarce
├── src/
│   └── index.js           ← Worker: obsługuje /api/news i serwuje resztę jako pliki statyczne
├── wrangler.jsonc          ← konfiguracja Cloudflare (nazwa projektu, katalog z plikami)
└── README.md
```

## Co zrobić w Twoim repozytorium GitHub
1. **Usuń** stary folder `functions/` (jeśli go wgrałeś) — nie jest już używany.
2. Wgraj/podmień pliki na powyższą strukturę: `public/index.html`, `src/index.js`, `wrangler.jsonc`.
3. Zacommituj i wypchnij zmiany (`git add . && git commit -m "Nowa struktura Workers" && git push`), albo wgraj pliki bezpośrednio przez interfejs GitHub, jeśli nie korzystasz z gita lokalnie.

Cloudflare automatycznie wykryje push i uruchomi nowy build. Tym razem polecenie `npx wrangler deploy` (które już widziałeś w logach) znajdzie plik `wrangler.jsonc` i będzie wiedziało:
- gdzie jest kod Workera (`src/index.js`),
- gdzie są pliki statyczne (`public`),
- jak nazywa się projekt (`moje-newsy` — musi się zgadzać z nazwą, pod jaką już go założyłeś na Cloudflare, inaczej powstanie nowy, osobny projekt).

## Sprawdzenie nazwy projektu
Twój adres to `moje-newsy.dkabartek.workers.dev`, więc nazwa projektu to `moje-newsy` — w pliku `wrangler.jsonc` już to ustawiłem. Jeśli Twój projekt w Cloudflare nazywa się inaczej, zmień wartość `"name"` w `wrangler.jsonc` tak, żeby dokładnie pasowała.

## Po wdrożeniu
Wejdź ponownie na `https://moje-newsy.dkabartek.workers.dev/` — powinna pojawić się strona z 10 kolumnami newsów.

## Ważna uwaga o adresach RSS
Dla większości portali użyłem standardowego adresu `/feed` (typowy dla WordPressa). Dla `bankier.pl` i `spidersweb.pl` mam potwierdzone, konkretne adresy. Jeśli po wdrożeniu któryś portal pokaże błąd pobierania — daj znać, sprawdzę dokładny adres RSS i podmienimy go w `src/index.js` (tablica `SOURCES` na górze pliku).

## Jak później coś zmienić
- **Dodać/usunąć portal**: edytuj tablicę `SOURCES` na górze pliku `src/index.js`.
- **Zmienić liczbę newsów na portal**: stała `ITEMS_PER_SOURCE` (obecnie 5).
- **Zmienić częstotliwość odświeżania danych w cache**: stała `CACHE_TTL_SECONDS` (obecnie 900 = 15 minut).

Każdy push do repozytorium automatycznie uruchomi nowe wdrożenie.

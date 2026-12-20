# Technoid – nowa strona (podgląd)

Strona główna dla technoid.pl z dużą liczbą animacji, w stylu filmu z TikToka (@mbm_webinity):

- łuk produktów nad postumentem z lampą,
- latarka śledząca mysz w ofercie tygodnia,
- żółta scena drona z HUD-em,
- napis „do 7 lat gwarancji” na tle dymu,
- taśmociąg z nowościami,
- strumień produktów w FAQ.

Produkty, ceny, opisy i zdjęcia pochodzą ze sklepu technoid.pl. Strona tylko je pokazuje: każdy przycisk „Kup” prowadzi do produktu w sklepie.

## Jak otworzyć

- Kliknij dwa razy **`uruchom.bat`**. Uruchomi się lokalny serwer, a gdy już nasłuchuje, w przeglądarce otworzy się `http://127.0.0.1:5195/`. Okno serwera czeka zminimalizowane na pasku zadań; zamknięcie go wyłącza podgląd. Ponowne kliknięcie, gdy podgląd już działa, tylko otwiera stronę.
- Możesz też otworzyć `index.html` bezpośrednio z dysku.

## W internecie

Link do wysłania: **https://diketes.github.io/technoid/** (GitHub Pages).

- Każdy `git push` na gałąź `main` sam publikuje stronę w około minutę (`.github/workflows/strona.yml`).
- Do internetu trafiają tylko pliki strony: `index.html`, `css/`, `js/`, `vendor/`, `fonts/`, `assets/`. Narzędzia, README i `_sklep_cache/` zostają w repozytorium albo na dysku.
- GitHub sam nie pyta sklepu o ceny, bo Shoper blokuje za częste zapytania. Świeże ceny: `aktualizuj-dane.py --odswiez` na komputerze, potem commit i push.
- Strona ma `noindex`, żeby Google nie pokazywał tej kopii zamiast prawdziwego sklepu.
- Miniatura linku to `assets/podglad.jpg` (1200×630).

## Odświeżanie cen i produktów (powoli!)

Sklep na Shoperze **blokuje adres IP na kilka godzin, jeśli zapytania lecą zbyt szybko**. Dlatego skrypt pyta sklep po kolei i z przerwami:

- strony HTML co 20 s,
- API co 6 s,
- zdjęcia co 2 s,
- najwyżej 260 zapytań na jedno uruchomienie.

Przy pierwszym błędzie albo podejrzanej stronie skrypt od razu przestaje pytać.

```
python -I narzedzia/aktualizuj-dane.py --odswiez     # świeże ceny i produkty, około 5 min
python -I narzedzia/aktualizuj-dane.py               # tylko z pamięci podręcznej (_sklep_cache), bez sieci do sklepu
python -I narzedzia/aktualizuj-dane.py --bez-sieci   # składa js/dane.js wyłącznie z plików na dysku
```

Wynik trafia do `js/dane.js`. Strona czyta go przy starcie.

## Zdjęcia bez tła (łuk, taśmociąg, strumień)

```
python narzedzia/wytnij-tlo.py 100 94          # wybrane produkty
python narzedzia/wytnij-tlo.py --wszystkie
python -I narzedzia/aktualizuj-dane.py --bez-sieci
```

- Narzędzie korzysta z rembg (model isnet-general-use, na procesorze). Mapa produkt → czyste zdjęcie źródłowe jest w `ZRODLA` w skrypcie.
- Produkty bez czystego ujęcia pokazują się w zaokrąglonej ramce: fotele, projektor, aparat, prostownik, poker i Dron Iran 500.

## Pliki

- `index.html`, `css/style.css` – układ strony.
- `js/app.js` – treść i wszystkie animacje (GSAP + Lenis). Strona działa także bez nich.
- `js/dym.js` – dym WebGL.
- `js/tresci.js` – pytania i odpowiedzi w FAQ (z regulaminu i stron informacyjnych sklepu).
- `vendor/` – GSAP 3.15 (darmowa licencja „standard no charge”) i Lenis 1.3 (MIT).
- `fonts/` – Sora i JetBrains Mono (OFL).

## Zasady treści

- Ceny promocyjne zawsze pokazują „Najniższą cenę z 30 dni przed obniżką” (Omnibus).
- Na stronie nie ma zmyślonych opinii. Liczba i średnia ocen pochodzą z danych sklepu, a samych opinii sklep nie udostępnia w kodzie strony.
- Sekcja świąteczna i napis o Wigilii same znikają 22.12 po 14:00.

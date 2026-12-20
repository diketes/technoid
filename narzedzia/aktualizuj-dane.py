# -*- coding: utf-8 -*-
"""
Dane do nowej strony Technoid z ŻYWEGO sklepu https://technoid.pl/.

UWAGA: sklep (Shoper) blokuje adres IP na kilka godzin, gdy dostaje za dużo zapytań naraz.
Dlatego ten skrypt:
  * pyta sklep po kolei (nigdy równolegle) i robi przerwy:
      strony HTML co 20 s, API co 6 s, zdjęcia co 2 s (i zawsze min. 2 s między dowolnymi zapytaniami),
  * zapisuje każdą odpowiedź w _sklep_cache/ i przy kolejnym uruchomieniu bierze ją stamtąd
    (świeże ceny tylko z --odswiez; zdjęcia, które już są, nigdy nie są pobierane drugi raz),
  * przerywa przy pierwszym nietypowym kodzie (403, 429, 5xx…), braku odpowiedzi albo stronie blokady
    i NICZEGO nie ponawia,
  * ma bezpiecznik: najwyżej LIMIT_ZAPYTAN zapytań w jednym uruchomieniu.

Uruchomienie (z katalogu TechnoidStrona):
    python narzedzia/aktualizuj-dane.py               # bierze z pamięci, dociąga tylko brakujące rzeczy
    python narzedzia/aktualizuj-dane.py --odswiez     # świeże ceny, oferty i opisy (ok. 5 min przerw)
    python narzedzia/aktualizuj-dane.py --bez-sieci   # tylko przebudowa js/dane.js z pamięci

Potem (jeśli doszły nowe produkty): python narzedzia/wytnij-tlo.py  (zdjęcia bez tła do łuku 3D).

Nic nie zmyśla: każda wartość w js/dane.js pochodzi z odpowiedzi sklepu.
"""
import argparse
import html as H
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

SKLEP = 'https://technoid.pl'
API = SKLEP + '/webapi/front/pl_PL'
KATEGORIA_WSZYSTKO = 62

TU = os.path.dirname(os.path.abspath(__file__))
KORZEN = os.path.dirname(TU)
CACHE = os.path.join(KORZEN, '_sklep_cache')
PRODUKTY = os.path.join(KORZEN, 'assets', 'produkty')
WYCIETE = os.path.join(KORZEN, 'assets', 'wyciete')
GRAFIKI_SKLEPU = os.path.join(KORZEN, 'assets', 'sklep')
DANE_JS = os.path.join(KORZEN, 'js', 'dane.js')

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')
ODSTEP = {'html': 20.0, 'api': 6.0, 'img': 2.0}
ODSTEP_MIN = 2.0
LIMIT_ZAPYTAN = 260

ROZMIAR_GLOWNE = 1000     # zdjęcie główne (karty, łuk 3D, wycinanie tła)
ROZMIAR_GALERIA = 750     # kolejne zdjęcia (podgląd produktu)
ZDJEC_GALERII = 4         # ile zdjęć produktu łącznie (z głównym)

STRONY_INFO = {
    'o-firmie': '/pl/i/O-firmie/8',
    'gwarancja': '/pl/i/Wydluzona-Gwarancja-7-Lat/12',
    'dostawa': '/pl/i/Czas-i-koszty-dostawy/4',
    'zwroty': '/pl/i/Zwroty-i-reklamacje/7',
    'platnosci': '/pl/i/Metody-platnosci/10',
    'kontakt': '/pl/i/Kontakt-i-dane-firmy/9',
}
# karty produktów (HTML), z których próbujemy wziąć opinie klientów. 20.12.2026: opinie na karcie
# doczytują się skryptem, w HTML ich nie ma – więc nie pytamy sklepu o karty (lista pusta).
OPINIE_Z = []

# Kroki opowieści o „produkcie tygodnia” (sekcja z dronem) – tylko fakty z karty produktu w sklepie
# (punkty opisu i parametry). Dla innego produktu tygodnia kroki powstają z jego statystyk ze strony głównej.
KROKI_RECZNE = {
    '94': [
        {'wartosc': '2000', 'jednostka': 'm', 'etykieta': 'Zasięg',
         'tekst': 'Zasięg kontroli lotu do 2000 m. Obraz z kamery 1080p widzisz na żywo na ekranie swojego telefonu.',
         'hud': 'DYST 2000 m'},
        {'wartosc': '30', 'jednostka': 'min', 'etykieta': 'Czas lotu',
         'tekst': 'Akumulator 1600 mAh wystarcza na 30 minut lotu. W zawisie dron sam trzyma wysokość, a Ty skupiasz się na kierunku i kadrze.',
         'hud': 'LOT 30 min'},
        {'wartosc': '45', 'jednostka': 'km/h', 'etykieta': 'Prędkość',
         'tekst': 'Silniki bezszczotkowe rozpędzają go do 45 km/h. Start jednym przyciskiem, tryb headless i tryb dla początkujących.',
         'hud': 'V 45 km/h'},
        {'wartosc': 'GPS', 'jednostka': '', 'etykieta': 'Powrót do startu',
         'tekst': 'GPS sam sprowadzi drona do miejsca startu: z przycisku, przy słabej baterii i po utracie sygnału. Składany, waży mniej niż 250 g.',
         'hud': 'GPS ●●●● RTH'},
    ],
}

ZNAKI_BLOKADY = ('too many requests', 'zbyt wiele', 'zbyt dużo zapytań', 'captcha', 'access denied',
                 'twój adres ip', 'zablokowan', 'rate limit')


class Blokada(Exception):
    pass


def log(*a):
    print(datetime.now().strftime('%H:%M:%S'), *a, flush=True)


class Pobieracz:
    def __init__(self, odswiez=False, bez_sieci=False):
        self.odswiez = odswiez
        self.bez_sieci = bez_sieci
        self.ostatnio = {}
        self.ostatnie = 0.0
        self.licznik = 0
        os.makedirs(CACHE, exist_ok=True)

    # ------------------------------------------------------------ sieć
    def _czekaj(self, rodzaj):
        nast = max(self.ostatnio.get(rodzaj, 0.0) + ODSTEP[rodzaj], self.ostatnie + ODSTEP_MIN)
        teraz = time.monotonic()
        if self.ostatnie and nast > teraz:
            time.sleep(nast - teraz)

    def _zapytaj(self, url, rodzaj, accept):
        if self.bez_sieci:
            raise Blokada(f'tryb --bez-sieci, a brakuje w pamięci: {url}')
        if self.licznik >= LIMIT_ZAPYTAN:
            raise Blokada(f'bezpiecznik: {LIMIT_ZAPYTAN} zapytań w jednym uruchomieniu')
        self._czekaj(rodzaj)
        self.licznik += 1
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': accept,
                                                   'Accept-Language': 'pl-PL,pl;q=0.9'})
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                kod, typ, tresc = r.status, r.headers.get('Content-Type', ''), r.read()
        except urllib.error.HTTPError as e:
            raise Blokada(f'kod {e.code} przy {url} – przerywam, nic nie ponawiam')
        except Exception as e:  # noqa: BLE001 – każda inna awaria sieci też kończy pracę
            raise Blokada(f'brak odpowiedzi ({e}) przy {url} – przerywam')
        finally:
            t = time.monotonic()
            self.ostatnio[rodzaj] = t
            self.ostatnie = t
        if kod != 200:
            raise Blokada(f'kod {kod} przy {url}')
        log(f'  [{self.licznik:3d}] {rodzaj:4s} {len(tresc):8d} B  {url}')
        return typ, tresc

    # ------------------------------------------------------------ pamięć podręczna
    def _plik(self, nazwa):
        return os.path.join(CACHE, nazwa)

    def html(self, sciezka, nazwa, odswiez=None):
        p = self._plik(nazwa)
        if os.path.exists(p) and not (self.odswiez if odswiez is None else odswiez):
            return open(p, encoding='utf-8').read()
        typ, tresc = self._zapytaj(SKLEP + sciezka, 'html', 'text/html,application/xhtml+xml')
        s = tresc.decode('utf-8', 'replace')
        maly = s[:4000].lower()
        if len(s) < 3000 or (any(z in maly for z in ZNAKI_BLOKADY) and '</footer>' not in s):
            open(p + '.podejrzane', 'w', encoding='utf-8').write(s)
            raise Blokada(f'podejrzana odpowiedź (blokada?) przy {sciezka} – zapisana jako {nazwa}.podejrzane')
        open(p, 'w', encoding='utf-8').write(s)
        return s

    def api(self, sciezka, nazwa, odswiez=None):
        p = self._plik(nazwa)
        if os.path.exists(p) and not (self.odswiez if odswiez is None else odswiez):
            return json.load(open(p, encoding='utf-8'))
        typ, tresc = self._zapytaj(API + sciezka, 'api', 'application/json')
        try:
            dane = json.loads(tresc.decode('utf-8'))
        except ValueError:
            open(p + '.podejrzane', 'wb').write(tresc)
            raise Blokada(f'API nie zwróciło JSON-a przy {sciezka} (blokada?)')
        open(p, 'w', encoding='utf-8').write(json.dumps(dane, ensure_ascii=False))
        return dane

    def obraz(self, url, cel):
        if os.path.exists(cel) and os.path.getsize(cel) > 0:
            return True
        if self.bez_sieci:
            return False
        typ, tresc = self._zapytaj(url, 'img', 'image/avif,image/webp,image/*,*/*;q=0.8')
        if not typ.startswith('image/'):
            raise Blokada(f'zamiast obrazu przyszło {typ!r} przy {url} (blokada?)')
        os.makedirs(os.path.dirname(cel), exist_ok=True)
        open(cel + '.tmp', 'wb').write(tresc)
        os.replace(cel + '.tmp', cel)
        return True


# ================================================================ czytanie HTML
def tekst(s):
    s = re.sub(r'<br\s*/?>', ' ', s or '', flags=re.I)
    s = re.sub(r'<[^>]+>', ' ', s)
    s = H.unescape(s).replace('\xa0', ' ')
    s = re.sub(r'\s+', ' ', s).strip()
    return re.sub(r'\s+([.,;:!?])', r'\1', s)


def bez_stylow(s):
    s = re.sub(r'<style\b.*?</style>', ' ', s, flags=re.S | re.I)
    s = re.sub(r'<script\b.*?</script>', ' ', s, flags=re.S | re.I)
    s = re.sub(r'<svg\b.*?</svg>', ' ', s, flags=re.S | re.I)
    return s


def blok(s, klasa_sekcji):
    """Treść <section class="KLASA …"> … </section> (sekcje modułów strony nie są zagnieżdżone)."""
    m = re.search(r'<section\b[^>]*class="' + re.escape(klasa_sekcji) + r'(?:\s[^"]*)?"[^>]*>(.*?)</section>', s, re.S)
    return m.group(1) if m else ''


def klasa(s, nazwa, wszystkie=False):
    rx = r'<(\w+)\b[^>]*class="(?:[^"]*\s)?' + re.escape(nazwa) + r'(?:\s[^"]*)?"[^>]*>(.*?)</\1>'
    if wszystkie:
        return [tekst(m.group(2)) for m in re.finditer(rx, s, re.S)]
    m = re.search(rx, s, re.S)
    return tekst(m.group(2)) if m else ''


def id_z_linku(href):
    m = re.search(r'/(\d+)(?:[#?].*)?$', href or '')
    return m.group(1) if m else None


def strona_glowna(s):
    s = bez_stylow(s)
    w = {}
    # pasek górny
    m = re.search(r'tnh-topbar__claims">(.*?)</p>', s, re.S)
    w['pasekGorny'] = [tekst(x) for x in re.findall(r'<a\b[^>]*>(.*?)</a>', m.group(1), re.S)] if m else []
    w['godziny'] = klasa(s, 'tnh-topbar__hours')

    # oferta tygodnia (sekcja tnH)
    b = blok(s, 'tnH')
    if b:
        href = re.search(r'class="tnH__tLink" href="([^"]+)"', b)
        img = re.search(r'class="tnH__img" src="([^"]+)"', b)
        koniec = re.search(r'data-end-ts="(\d+)"', b)
        ocena = re.search(r'tnH__star[^>]*>[^<]*</span>\s*([\d.,]+)', b)
        opinie = re.search(r'tnH__rateCount">[^<]*?(\d+)\s*opin', b)
        w['ofertaTygodnia'] = {
            'id': id_z_linku(href.group(1)) if href else None,
            'nadtytul': klasa(b, 'tnH__badge'),
            'tytul': klasa(b, 'tnH__tLink') or klasa(b, 'tnH__title'),
            'opis': klasa(b, 'tnH__lead'),
            'etykietaLicznika': klasa(b, 'tnH__cdLabel'),
            'koniec': int(koniec.group(1)) if koniec else None,
            'ocena': ocena.group(1) if ocena else None,
            'opinie': int(opinie.group(1)) if opinie else None,
            'cena': klasa(b, 'tnH__priceNow'),
            'cenaRegularna': klasa(b, 'tnH__priceOld'),
            'zdjecieSklepu': img.group(1) if img else None,
        }
    # przewijany napis pod ofertą
    m = re.search(r'class="tnHmq__set">(.*?)</div>', s, re.S)
    napisy = []
    if m:
        for x in re.findall(r'<span>(.*?)</span>', m.group(1), re.S):
            t = tekst(x)
            if t and t not in napisy:
                napisy.append(t)
    w['napisy'] = napisy

    # wyróżnione kategorie (tnK)
    b = blok(s, 'tnK')
    w['kategorieTytul'] = klasa(b, 'tnK__title')
    w['kategorieWyroznione'] = []
    for m in re.finditer(r'<a class="tnK__tile([^"]*)" href="([^"]+)">(.*?)</a>', b, re.S):
        img = re.search(r'src="([^"]+)"', m.group(3))
        w['kategorieWyroznione'].append({
            'id': id_z_linku(m.group(2)), 'link': urllib.parse.urljoin(SKLEP, m.group(2)),
            'nazwa': klasa(m.group(3), 'tnK__name'), 'opis': klasa(m.group(3), 'tnK__sub'),
            'ciemna': 'dark' in m.group(1), 'zdjecieSklepu': img.group(1) if img else None})

    # listy produktów (tnB): bestsellery i nowości
    w['listy'] = []
    for m in re.finditer(r'<section class="tnB" id="([^"]+)">(.*?)</section>', s, re.S):
        b = m.group(2)
        ids = []
        for a in re.finditer(r'<article class="tnB__card">(.*?)</article>', b, re.S):
            h = re.search(r'href="([^"]+)"', a.group(1))
            pid = id_z_linku(h.group(1)) if h else None
            if pid and pid not in ids:
                ids.append(pid)
        w['listy'].append({'klucz': m.group(1), 'tytul': klasa(b, 'tnB__title'), 'produkty': ids,
                           'etykieta': (klasa(b, 'tnB__tag') or ''),
                           'link': urllib.parse.urljoin(SKLEP, (re.search(r'tnB__headCta" href="([^"]+)"', b) or [None, ''])[1] or '/')})

    # produkt tygodnia (tnP): dron
    b = blok(s, 'tnP')
    if b:
        cta = re.search(r'class="tnP__cta" href="([^"]+)"', b)
        img = re.search(r'class="tnP__img" src="([^"]+)"', b)
        disc = re.search(r'class="tnP__disc">([^<]*)<span>([^<]*)</span>', b)
        staty = []
        for st in re.finditer(r'<div class="tnP__stat[^"]*">\s*<div class="tnP__statV">(.*?)</div>\s*<div class="tnP__statL">(.*?)</div>', b, re.S):
            v = st.group(1)
            jedn = re.search(r'<span>(.*?)</span>', v, re.S)
            staty.append({'wartosc': tekst(re.sub(r'<span>.*?</span>', '', v, flags=re.S)),
                          'jednostka': tekst(jedn.group(1)) if jedn else '', 'etykieta': tekst(st.group(2))})
        w['produktTygodnia'] = {
            'id': id_z_linku(cta.group(1)) if cta else None, 'tytul': klasa(b, 'tnP__title'),
            'opis': klasa(b, 'tnP__lead'), 'statystyki': staty,
            'cena': klasa(b, 'tnP__priceNew'), 'cenaRegularna': klasa(b, 'tnP__priceOld'),
            'rabat': tekst(disc.group(1)) if disc else '', 'rabatOpis': tekst(disc.group(2)) if disc else '',
            'zdjecieSklepu': img.group(1) if img else None}

    # gwarancje i zalety (tnG)
    b = blok(s, 'tnG')
    w['zalety'] = []
    for m in re.finditer(r'<div class="tnG__card([^"]*)">(.*?)</p>\s*</div>', b, re.S):
        c = m.group(2) + '</p>'
        w['zalety'].append({'duzy': klasa(c, 'tnG__big'), 'tytul': klasa(c, 'tnG__title'),
                            'tekst': klasa(c, 'tnG__text'), 'ciemna': 'dark' in m.group(1)})

    # święta + darmowa dostawa (tnR)
    b = blok(s, 'tnR')
    if b:
        img = re.search(r'class="tnR__aPhoto" src="([^"]+)"', b)
        cta = re.search(r'class="tnR__aCta" href="([^"]+)">(.*?)</a>', b, re.S)
        prog = re.search(r'data-tnr-max="([\d.,]+)', b)
        w['swieta'] = {'nadtytul': klasa(b, 'tnR__kicker'), 'tytul': klasa(b, 'tnR__aTitle'),
                       'cta': tekst(cta.group(2)) if cta else '', 'link': urllib.parse.urljoin(SKLEP, cta.group(1)) if cta else SKLEP,
                       'zdjecieSklepu': img.group(1) if img else None}
        w['dostawa'] = {'tytul': klasa(b, 'tnR__bTitle'), 'tekst': klasa(b, 'tnR__bText'),
                        'prog': float(prog.group(1).replace(',', '.')) if prog else None}
    # pomoc (tnH7)
    b = blok(s, 'tnH7')
    w['pomoc'] = {'tytul': klasa(b, 'tnH7__title'), 'tekst': klasa(b, 'tnH7__lead')}

    # stopka (tnF)
    m = re.search(r'<footer class="tnF">(.*?)</footer>', s, re.S)
    f = m.group(1) if m else ''
    w['opisFirmy'] = klasa(f, 'tnF__about')
    w['platnosci'] = klasa(f, 'tnF__pay', wszystkie=True)
    w['stopka'] = []
    for kol in re.split(r'(?=<div class="tnF__colTitle">)', f)[1:]:
        tyt = klasa(kol, 'tnF__colTitle')
        linki = []
        for h, t in re.findall(r'<a\b[^>]*href="([^"]+)"[^>]*>(.*?)</a>', kol, re.S):
            t = tekst(t)
            if t and not h.startswith(('tel:', 'mailto:', 'javascript')) and '/pl/i/' in h:
                linki.append({'tekst': t, 'link': urllib.parse.urljoin(SKLEP, h)})
        if tyt and linki:
            w['stopka'].append({'tytul': tyt, 'linki': linki})
    # logo sklepu (pierwszy obrazek nagłówka)
    lg = re.search(r'<img\b[^>]*src="([^"]*storefrontImages_[^"]+)"', s)
    w['logoSklepu'] = lg.group(1) if lg else None
    # dane firmy z całej strony
    t = tekst(s)
    firma = re.search(r'(Future Invest [^©]*?)\s+(Podkamień[^©]*?\d{2}-\d{3} \w+)\s+NIP:\s*(\d{10})', t)
    w['firma'] = {'nazwa': firma.group(1).strip(), 'adres': firma.group(2).strip(), 'nip': firma.group(3)} if firma else {}
    tel = re.search(r'href="tel:(\+?\d+)"[^>]*>([^<]+)<', s)
    mail = re.search(r'href="mailto:([^"]+)"', s)
    infolinia = re.search(r'(Infolinia [^<]{5,40}?Sob\.)', t)
    w['kontakt'] = {'tel': tel.group(1) if tel else '', 'telefon': tekst(tel.group(2)) if tel else '',
                    'email': mail.group(1) if mail else '', 'infolinia': infolinia.group(1) if infolinia else ''}
    # menu kategorii
    w['kategorie'] = []
    for h, n in re.findall(r'<a\b[^>]*href="(/pl/c/[^"]+/\d+)"[^>]*>(.*?)</a>', s, re.S):
        n = tekst(n)
        pid = id_z_linku(h)
        if n and pid and all(k['id'] != pid for k in w['kategorie']):
            w['kategorie'].append({'id': pid, 'nazwa': n, 'link': SKLEP + h})
    return w


# ================================================================ produkty
def krotka_nazwa(x):
    kod = re.sub(r'\s+', ' ', (x.get('code') or '')).strip()
    if kod and not kod.isdigit():
        return kod
    n = re.sub(r'\s+', ' ', H.unescape(x.get('name') or '')).strip()
    n = re.split(r'\s+[–-]\s+|,', n)[0].strip()
    if len(n) > 52:
        n = n[:52].rsplit(' ', 1)[0]
    return n


def cena_f(s):
    if not s:
        return None
    try:
        return float(s.replace('zł', '').replace('\xa0', '').replace(' ', '').replace(',', '.'))
    except ValueError:
        return None


def karta(x):
    cena = x.get('price') or {}
    g = cena.get('gross') or {}
    final, base, promo = g.get('final_float'), g.get('base_float'), g.get('promo_float')
    stara = stara_f = None
    if promo is not None and base and final and base > final + 0.004:
        stara, stara_f = g.get('base'), base
    rabat = round((1 - final / stara_f) * 100) if stara_f and final else 0
    kat = x.get('category') or {}
    return {
        'id': str(x.get('id')),
        'nazwa': re.sub(r'\s+', ' ', H.unescape(x.get('name') or '')).strip(),
        'krotka': krotka_nazwa(x),
        'kategoria': (kat.get('name') or '').strip(),
        'kategoriaId': str(kat.get('id') or ''),
        'cena': g.get('final'),
        'cenaF': final,
        'cenaRegularna': stara,
        # najniższa cena z 30 dni przed obniżką (Omnibus) – pokazujemy tylko przy promocji
        'najnizsza': (g.get('historical_lowest_price') or x.get('historical_lowest_price')) if stara else None,
        'rabat': rabat,
        'dostepny': bool(x.get('can_buy')),
        'dostepnosc': ((x.get('availability') or {}).get('name') or '').strip(),
        'nowosc': bool(x.get('newProduct')),
        'ocena': x.get('rate') or 0,
        'opinie': x.get('votes') or 0,
        'link': x.get('url') or f'{SKLEP}/pl/p/x/{x.get("id")}',
        'zdjecieId': str(x.get('main_image') or ''),
    }


def punkty_z_opisu(opis):
    """Krótkie punkty „✅ …” z opisu sklepu (bez zmian w treści)."""
    t = re.sub(r'<(?:/p|br\s*/?|/li|/div|/h\d)>', '\n', opis or '', flags=re.I)
    t = H.unescape(re.sub(r'<[^>]+>', '', t)).replace('\xa0', ' ')
    wynik = []
    for linia in t.split('\n'):
        linia = re.sub(r'\s+', ' ', linia).strip()
        if linia.startswith('✅'):
            p = linia.lstrip('✅').strip()
            if 8 < len(p) < 220 and p not in wynik:
                wynik.append(p)
    return wynik[:8]


def naglowki_i_wstep(opis):
    """Pierwszy nagłówek z hasłem i pierwszy dłuższy akapit opisu (po bloku o dostawie)."""
    s = bez_stylow(opis or '')
    haslo = ''
    for m in re.finditer(r'<h[1-4]\b[^>]*>(.*?)</h[1-4]>', s, re.S | re.I):
        t = tekst(m.group(1))
        if t and not re.search(r'zamów do|dostaw|wigili', t, re.I) and len(t) < 90:
            haslo = t
            break
    wstep = ''
    for m in re.finditer(r'<p\b[^>]*>(.*?)</p>', s, re.S | re.I):
        t = tekst(m.group(1))
        if len(t) > 90 and not re.search(r'zamówienia złożone do|darmowa dostawa', t, re.I):
            wstep = t
            break
    return haslo, wstep


def info_tekst(s):
    """Główna treść strony informacyjnej sklepu jako akapity tekstu."""
    s = bez_stylow(s)
    m = re.search(r'<main\b[^>]*>(.*?)</main>', s, re.S)
    s = m.group(1) if m else s
    tytul = ''
    h = re.search(r'<h1\b[^>]*>(.*?)</h1>', s, re.S)
    if h:
        tytul = tekst(h.group(1))
    s = re.sub(r'<(?:/p|br\s*/?|/li|/h\d|/div|/tr)>', '\n', s, flags=re.I)
    s = re.sub(r'<li\b[^>]*>', '\n• ', s, flags=re.I)
    s = H.unescape(re.sub(r'<[^>]+>', ' ', s)).replace('\xa0', ' ')
    akapity = []
    for linia in s.split('\n'):
        linia = re.sub(r'\s+', ' ', linia).strip()
        if len(linia) > 2 and linia not in akapity:
            akapity.append(linia)
    return {'tytul': tytul, 'akapity': akapity[:120]}


def opinie_z_karty(s):
    """Opinie klientów z karty produktu: imię/podpis, ocena, data, treść (bez zmian)."""
    s = bez_stylow(s)
    wynik = []
    for m in re.finditer(r'<(?:li|div|article)\b[^>]*class="[^"]*(?:opinion|review|comment)[^"]*"[^>]*>(.*?)</(?:li|div|article)>', s, re.S | re.I):
        t = tekst(m.group(1))
        if 15 < len(t) < 1200 and t not in wynik:
            wynik.append(t)
    return wynik[:40]


# ================================================================ główny przebieg
def pobierz(p, opcje):
    log('Strona główna…')
    glowna = strona_glowna(p.html('/', 'strona_glowna.html'))

    log('Lista produktów…')
    lista = p.api(f'/categories/{KATEGORIA_WSZYSTKO}/products/PLN?limit=50&page=1', f'api_lista_{KATEGORIA_WSZYSTKO}_p1.json')
    surowe = list(lista.get('list') or [])
    for strona in range(2, int(lista.get('pages') or 1) + 1):
        d = p.api(f'/categories/{KATEGORIA_WSZYSTKO}/products/PLN?limit=50&page={strona}',
                  f'api_lista_{KATEGORIA_WSZYSTKO}_p{strona}.json')
        surowe += d.get('list') or []
    ids = [str(x['id']) for x in surowe]
    # produkty z wyróżnionych miejsc strony głównej, gdyby nie było ich w „Wszystko”
    for pid in [(glowna.get('ofertaTygodnia') or {}).get('id'), (glowna.get('produktTygodnia') or {}).get('id')] + \
            [i for l in glowna.get('listy', []) for i in l['produkty']]:
        if pid and pid not in ids:
            ids.append(pid)
    log(f'Produktów: {len(ids)}')

    log('Karty produktów (API)…')
    szczegoly = {}
    for pid in ids:
        szczegoly[pid] = p.api(f'/products/PLN/{pid}', f'api_produkt_{pid}.json')

    log('Strony informacyjne…')
    info = {}
    for klucz, sciezka in STRONY_INFO.items():
        info[klucz] = info_tekst(p.html(sciezka, f'info_{klucz}.html', odswiez=False))

    log('Opinie (karty produktów HTML)…')
    opinie = {}
    for pid in OPINIE_Z:
        x = szczegoly.get(pid) or {}
        sciezka = urllib.parse.urlsplit(x.get('url') or f'{SKLEP}/pl/p/x/{pid}').path
        opinie[pid] = opinie_z_karty(p.html(sciezka, f'karta_{pid}.html', odswiez=False))

    log('Zdjęcia…')
    # grafiki strony głównej sklepu (oferta, kategorie, święta)
    def grafika(src, nazwa):
        if not src:
            return None
        ext = os.path.splitext(urllib.parse.urlsplit(src).path)[1] or '.webp'
        cel = os.path.join(GRAFIKI_SKLEPU, nazwa + ext)
        ok = p.obraz(urllib.parse.urljoin(SKLEP, src), cel)
        return f'assets/sklep/{nazwa}{ext}' if ok else None

    o = glowna.get('ofertaTygodnia')
    if o:
        o['zdjecie'] = grafika(o.pop('zdjecieSklepu'), f'oferta_{o.get("id")}')
    for k in glowna.get('kategorieWyroznione', []):
        src = k.pop('zdjecieSklepu')
        k['zdjecie'] = grafika(src, f'kategoria_{k["id"]}')
        # większa wersja tej samej grafiki (do wycinania tła i dużych scen)
        if src and '_480_480' in src:
            grafika(src.replace('_480_480', '_1200_0'), f'kategoria_{k["id"]}_duza')
    glowna['logo'] = grafika(glowna.pop('logoSklepu', None), 'logo')
    pt = glowna.get('produktTygodnia')
    if pt:
        pt['zdjecie'] = grafika(pt.pop('zdjecieSklepu'), f'produkt_tygodnia_{pt.get("id")}')
        pt['kroki'] = KROKI_RECZNE.get(pt.get('id')) or [
            {'wartosc': s['wartosc'], 'jednostka': s['jednostka'], 'etykieta': s['etykieta'].capitalize(),
             'tekst': '', 'hud': f"{s['etykieta'][:4]} {s['wartosc']} {s['jednostka']}".strip()}
            for s in pt.get('statystyki', [])]
    sw = glowna.get('swieta')
    if sw:
        sw['zdjecie'] = grafika(sw.pop('zdjecieSklepu'), 'swieta')

    try:
        mapa_wyc = json.load(open(os.path.join(WYCIETE, 'mapa.json'), encoding='utf-8'))
    except (OSError, ValueError):
        mapa_wyc = {}
    produkty = {}
    for pid in ids:
        x = szczegoly[pid]
        k = karta(x)
        galeria_ids = [str(i) for i in (x.get('images') or [])] or ([k['zdjecieId']] if k['zdjecieId'] else [])
        if k['zdjecieId'] and k['zdjecieId'] in galeria_ids:
            galeria_ids.remove(k['zdjecieId'])
        galeria_ids = ([k['zdjecieId']] if k['zdjecieId'] else []) + galeria_ids
        zdjecia = []
        for n, g in enumerate(galeria_ids[:ZDJEC_GALERII]):
            roz = ROZMIAR_GLOWNE if n == 0 else ROZMIAR_GALERIA
            cel = os.path.join(PRODUKTY, f'{g}_{roz}.webp')
            if p.obraz(f'{SKLEP}/environment/cache/images/productGfx_{g}_{roz}_{roz}.webp', cel):
                zdjecia.append(f'assets/produkty/{g}_{roz}.webp')
        haslo, wstep = naglowki_i_wstep(x.get('description'))
        k.update({
            'zdjecia': zdjecia,
            'wysylka': ((x.get('delivery') or {}).get('name') or '').strip(),
            'dostawaOd': (x.get('lowest_shipping_cost') or {}).get('price'),
            'atrybuty': [{'nazwa': a.get('name'), 'wartosc': a.get('value')} for a in (x.get('attributes') or [])
                         if a.get('name') and a.get('value')],
            'punkty': punkty_z_opisu(x.get('description')),
            'haslo': haslo,
            'wstep': wstep,
            'ean': (x.get('ean') or '').strip(),
        })
        w = mapa_wyc.get(pid)
        k['wyciete'] = w['plik'] if w and os.path.exists(os.path.join(KORZEN, w['plik'])) else None
        k['wycieteProporcje'] = round(w['szer'] / w['wys'], 3) if k['wyciete'] else None
        produkty[pid] = k
    return glowna, ids, produkty, info, opinie


def zapisz(glowna, ids, produkty, info, opinie):
    dane = {'aktualizacja': datetime.now().strftime('%d.%m.%Y %H:%M'), 'sklep': SKLEP}
    dane.update(glowna)
    dane['kolejnosc'] = ids
    dane['produkty'] = produkty
    dane['info'] = info
    dane['opinieSurowe'] = opinie
    os.makedirs(os.path.dirname(DANE_JS), exist_ok=True)
    js = ('/* Wygenerowane przez narzedzia/aktualizuj-dane.py z https://technoid.pl/ '
          f"({dane['aktualizacja']}). Nie edytuj ręcznie – uruchom skrypt ponownie. */\n"
          'window.TECHNOID = ' + json.dumps(dane, ensure_ascii=False, indent=1) + ';\n')
    open(DANE_JS, 'w', encoding='utf-8').write(js)
    log(f'Zapisano {os.path.relpath(DANE_JS, KORZEN)}: {len(produkty)} produktów')


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser()
    ap.add_argument('--odswiez', action='store_true', help='pobierz od nowa strony i API (zdjęcia zostają)')
    ap.add_argument('--bez-sieci', action='store_true', help='nie pytaj sklepu, tylko przebuduj js/dane.js')
    a = ap.parse_args()
    p = Pobieracz(odswiez=a.odswiez, bez_sieci=a.bez_sieci)
    start = time.time()
    try:
        wynik = pobierz(p, a)
    except Blokada as e:
        log(f'STOP: {e}')
        log(f'Zapytań w tym uruchomieniu: {p.licznik}. Odczekaj kilka godzin, zanim spróbujesz ponownie.')
        sys.exit(2)
    zapisz(*wynik)
    log(f'Gotowe. Zapytań do sklepu: {p.licznik}, czas {time.time() - start:.0f} s.')


if __name__ == '__main__':
    main()

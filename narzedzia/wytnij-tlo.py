# -*- coding: utf-8 -*-
"""
Zdjęcia produktów bez tła (do lewitującego łuku 3D, lecących produktów i sceny drona).

Bierze zdjęcie produktu ze sklepu (assets/produkty/<nr>_1000.webp albo wybrane w WYBOR),
wycina tło modelem rembg (isnet-general-use, na CPU – bez karty graficznej), przycina do produktu
z małym marginesem i zapisuje jako assets/wyciete/<nr>.webp (z przezroczystością).
Sam produkt na zdjęciu się nie zmienia – znika tylko tło.

Uruchomienie (z katalogu TechnoidStrona; rembg jest w pakietach użytkownika, więc bez -I):
    python narzedzia/wytnij-tlo.py            # tylko brakujące
    python narzedzia/wytnij-tlo.py --wszystkie
    python narzedzia/wytnij-tlo.py 1119 1093  # wybrane numery zdjęć
Potem: python -I narzedzia/aktualizuj-dane.py --bez-sieci  (wpisze wycięte zdjęcia do js/dane.js)
"""
import argparse
import glob
import json
import os
import re
import sys

TU = os.path.dirname(os.path.abspath(__file__))
KORZEN = os.path.dirname(TU)
PRODUKTY = os.path.join(KORZEN, 'assets', 'produkty')
WYCIETE = os.path.join(KORZEN, 'assets', 'wyciete')
CACHE = os.path.join(KORZEN, '_sklep_cache')

# Główne zdjęcia sklepu to świąteczne kadry reklamowe (napisy, ludzie, scenerie), więc do wycięcia
# bierzemy czyste ujęcia produktu na jasnym tle: z galerii produktu albo z grafik kategorii/oferty
# strony głównej sklepu (sprawdzone na oko 20.12.2026). '=94' – ten sam produkt na zdjęciu co 94.
# Produkty bez czystego ujęcia (fotele, projektor, aparat, prostownik, poker, dron 500) nie mają
# wycinanki – strona pokazuje je jako zwykłe zdjęcia w ramce.
ZRODLA = {
    '93': 'assets/sklep/kategoria_46_duza.webp',    # odkurzacz 400T
    # dron Iran 2000: grafika kategorii ma tylko 480 px, więc bierzemy górną połowę dużej grafiki
    # „produkt tygodnia” (1000 px) i wymazujemy z niej głowę dziewczynki w lewym dolnym rogu kadru
    '94': {'plik': 'assets/sklep/produkt_tygodnia_94.webp', 'kadr': (0, 0, 1, .5),
           'wymaz': [(0, 353), (140, 353), (172, 407), (262, 407), (262, 500), (0, 500)]},
    '95': '=94',                                     # dron Iran 2000 (3 akumulatory)
    '97': 'assets/sklep/kategoria_51_duza.webp',    # lornetka 7x50
    '98': 'assets/produkty/325_750.webp',           # czołówka 5 LED
    '99': 'assets/produkty/1149_750.webp',          # czołówka 1 LED
    # czołówka 500L: grafika oferty ma w tle cienkie poziome linie, które model zostawia w środku pętli
    # paska – zdejmujemy je otwarciem maski pionowym jądrem, tylko w obszarze nad głowicą
    # Do tego czarne tło grafiki zostaje w środku dolnej pętli paska – usuwamy duże, jednolicie czarne plamy.
    '100': {'plik': 'assets/sklep/oferta_100.webp', 'linie': {'wys': 9, 'obszar': (.3, 0, .7, .46)},
            'czarne_tlo': {'prog': 14, 'min': 20000}},
    '101': 'assets/sklep/kategoria_49_duza.webp',   # myjka
    '102': 'assets/produkty/388_750.webp',          # lornetka 50x50
    '104': 'assets/produkty/422_750.webp',          # smartwatch Fit Ultra
    '106': 'assets/produkty/453_750.webp',          # smartwatch Fit One
    '108': 'assets/sklep/kategoria_48_duza.webp',   # smartwatch damski Fit Pro
    '110': 'assets/produkty/503_750.webp',          # laser 400 Pro
    '112': 'assets/produkty/519_750.webp',          # akumulator do drona
    '113': 'assets/produkty/520_750.webp',          # filtr HEPA
    '170': 'assets/produkty/994_750.webp',          # basen + pompa
    '171': 'assets/produkty/1160_750.webp',         # basen
    '182': 'assets/produkty/1373_750.webp',         # wiertarko-wkrętarka (zestaw)
    '184': 'assets/produkty/1357_750.webp',         # pinpointer
}
MAKS_BOK = 900


def zrodlo(pid):
    s = ZRODLA.get(pid)
    if isinstance(s, dict):
        s = s['plik']
    if not s or s.startswith('='):
        return None
    p = os.path.join(KORZEN, s)
    if not os.path.exists(p) and s.endswith('_duza.webp'):
        p = os.path.join(KORZEN, s.replace('_duza.webp', '.webp'))
    return p if os.path.exists(p) else None


def bez_cienkich_linii(alfa, wys, obszar):
    """Usuwa z maski poziome kreski cieńsze niż `wys` px (otwarcie pionowym jądrem) w podanym obszarze (0..1)."""
    import numpy as np
    from PIL import Image
    a = np.asarray(alfa, dtype=np.uint8).copy()
    h, w = a.shape
    x0, y0, x1, y1 = round(obszar[0] * w), round(obszar[1] * h), round(obszar[2] * w), round(obszar[3] * h)
    kaw = a[y0:y1, x0:x1]
    r = wys // 2
    p = np.pad(kaw, ((r, r), (0, 0)))
    er = p[0:kaw.shape[0]].copy()
    for k in range(1, wys):
        np.minimum(er, p[k:k + kaw.shape[0]], out=er)
    p2 = np.pad(er, ((r, r), (0, 0)))
    dil = p2[0:kaw.shape[0]].copy()
    for k in range(1, wys):
        np.maximum(dil, p2[k:k + kaw.shape[0]], out=dil)
    a[y0:y1, x0:x1] = np.minimum(kaw, dil)
    return Image.fromarray(a)


def bez_czarnych_plam(obraz, prog, minimum):
    """Zeruje alfę dużych spójnych plam prawie czystej czerni (resztki czarnego tła w dziurach produktu)."""
    import numpy as np
    from PIL import Image
    from scipy import ndimage
    a = np.asarray(obraz.convert('RGBA')).copy()
    czarne = (a[..., 3] > 0) & (a[..., :3].max(axis=2) < prog)
    etykiety, ile = ndimage.label(czarne)
    if ile:
        rozmiary = ndimage.sum(czarne, etykiety, range(1, ile + 1))
        duze = [i + 1 for i, r in enumerate(rozmiary) if r >= minimum]
        maska = np.isin(etykiety, duze)
        # łagodny brzeg: plama poszerzona o 1 px, żeby nie został czarny rąbek
        maska = ndimage.binary_dilation(maska, iterations=1) & (a[..., :3].max(axis=2) < prog * 3)
        a[..., 3][maska] = 0
        print(f'    usunięto czarne plamy: {len(duze)} ({int(maska.sum())} px)')
    return Image.fromarray(a)


def zdjecia_do_wyciecia():
    """[(id_produktu, ścieżka źródła)] dla produktów z ZRODLA."""
    return [(pid, zrodlo(pid)) for pid in ZRODLA if zrodlo(pid)]


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser()
    ap.add_argument('numery', nargs='*', help='numery zdjęć do wycięcia (domyślnie brakujące)')
    ap.add_argument('--wszystkie', action='store_true')
    ap.add_argument('--model', default='isnet-general-use')
    a = ap.parse_args()

    from PIL import Image
    from rembg import new_session, remove

    os.makedirs(WYCIETE, exist_ok=True)
    lista = zdjecia_do_wyciecia()
    if a.numery:
        lista = [z for z in lista if z[0] in a.numery]
    elif not a.wszystkie:
        lista = [z for z in lista if not os.path.exists(os.path.join(WYCIETE, f'p{z[0]}.webp'))]
    if lista:
        sesja = new_session(a.model)
    else:
        print('Nic nowego do wycięcia.')
    from PIL import ImageDraw
    for pid, sciezka in lista:
        nr = pid
        img = Image.open(sciezka).convert('RGB')
        opis = ZRODLA.get(pid) if isinstance(ZRODLA.get(pid), dict) else {}
        if opis.get('kadr'):
            x0, y0, x1, y1 = opis['kadr']
            img = img.crop((round(x0 * img.width), round(y0 * img.height), round(x1 * img.width), round(y1 * img.height)))
        out = remove(img, session=sesja, post_process_mask=True)
        if opis.get('czarne_tlo'):
            out = bez_czarnych_plam(out, opis['czarne_tlo']['prog'], opis['czarne_tlo']['min'])
        if opis.get('linie'):
            out.putalpha(bez_cienkich_linii(out.getchannel('A'), opis['linie']['wys'], opis['linie']['obszar']))
        if opis.get('wymaz'):
            a_ = out.getchannel('A')
            ImageDraw.Draw(a_).polygon(opis['wymaz'], fill=0)
            out.putalpha(a_)
        alfa = out.getchannel('A')
        ramka = alfa.point(lambda v: 255 if v > 24 else 0).getbbox()
        if not ramka:
            print(f'  {pid}/{nr}: model nie znalazł produktu – pomijam')
            continue
        x0, y0, x1, y1 = ramka
        m = int(max(x1 - x0, y1 - y0) * 0.03)
        out = out.crop((max(0, x0 - m), max(0, y0 - m), min(out.width, x1 + m), min(out.height, y1 + m)))
        skala = MAKS_BOK / max(out.size)
        if skala < 1:
            out = out.resize((round(out.width * skala), round(out.height * skala)), Image.LANCZOS)
        cel = os.path.join(WYCIETE, f'p{nr}.webp')
        out.save(cel, 'WEBP', quality=88, method=6)
        pokrycie = sum(out.getchannel('A').histogram()[129:]) / (out.width * out.height)
        print(f'  {pid:>4}: {out.width}x{out.height}, produkt zajmuje {pokrycie:.0%} kadru  <- {os.path.relpath(sciezka, KORZEN)}')

    # mapa dla aktualizuj-dane.py: id produktu -> plik wycinanki i jej wymiary
    mapa = {}
    for pid, s in ZRODLA.items():
        src = s[1:] if isinstance(s, str) and s.startswith('=') else pid
        plik = os.path.join(WYCIETE, f'p{src}.webp')
        if os.path.exists(plik):
            w, h = Image.open(plik).size
            mapa[pid] = {'plik': f'assets/wyciete/p{src}.webp', 'szer': w, 'wys': h}
    json.dump(mapa, open(os.path.join(WYCIETE, 'mapa.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'mapa.json: {len(mapa)} produktów z wycinanką')


if __name__ == '__main__':
    main()

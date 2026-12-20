"""Lokalny podgląd strony Technoid: http://127.0.0.1:5195/

Zwykły serwer plików z poprawnymi typami MIME (Windows potrafi podać .js jako text/plain).
Uruchomienie:  python narzedzia/serwer.py [port] [--otworz]
  --otworz  otwiera stronę w domyślnej przeglądarce dopiero wtedy, gdy serwer już nasłuchuje
            (a jeśli podgląd już działa, tylko otwiera stronę i kończy).
Strona nie łączy się z technoid.pl – wszystkie dane i zdjęcia są w folderze projektu.
"""
import http.server
import os
import socket
import socketserver
import sys
import webbrowser

KATALOG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGUMENTY = [a for a in sys.argv[1:] if not a.startswith('--')]
PORT = int(ARGUMENTY[0]) if ARGUMENTY else 5195
OTWORZ = '--otworz' in sys.argv[1:]
ADRES = f'http://127.0.0.1:{PORT}/'

TYPY = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/plain; charset=utf-8',
}
UKRYTE = ('/_sklep_cache', '/narzedzia', '/.')


class Obsluga(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=KATALOG, **k)

    def guess_type(self, path):
        return TYPY.get(os.path.splitext(path)[1].lower(), 'application/octet-stream')

    def do_GET(self):
        if self.path.split('?')[0].startswith(UKRYTE):
            self.send_error(404)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


class Serwer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != 'nt'  # na Windows SO_REUSEADDR pozwala dwóm serwerom zająć ten sam port
    request_queue_size = 128  # przeglądarka pobiera naraz dużo zdjęć – domyślne 5 kończy się odmową połączenia


def juz_dziala():
    try:
        with socket.create_connection(('127.0.0.1', PORT), timeout=0.6):
            return True
    except OSError:
        return False


if __name__ == '__main__':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass
    if juz_dziala():
        print(f'Podgląd już działa: {ADRES}')
        if OTWORZ:
            webbrowser.open(ADRES)
        sys.exit(0)
    try:
        s = Serwer(('127.0.0.1', PORT), Obsluga)  # tu gniazdo już nasłuchuje
    except OSError as blad:
        print(f'Nie da się uruchomić podglądu na porcie {PORT}: {blad}')
        sys.exit(1)
    with s:
        print(f'Podgląd strony Technoid: {ADRES}  (zamknij to okno, żeby wyłączyć)')
        if OTWORZ:
            webbrowser.open(ADRES)
        try:
            s.serve_forever()
        except KeyboardInterrupt:
            pass

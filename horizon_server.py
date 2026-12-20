"""Local-only launcher for the Brave desktop WebXR session."""
import os
import subprocess
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 8765
URL = f"http://{HOST}:{PORT}/"
FILES = {"/index.html", "/style.css", "/game.js", "/art.js", "/ui.js", "/music.js", "/catalog.js",
         "/pwa.js", "/sw.js", "/manifest.webmanifest", "/icon-180.png",
         "/icon-192.png", "/icon-512.png", "/icon-maskable.png",
         "/controls.js", "/spectrum.js", "/horizon.js", "/horizon-scene.js", "/vendor/three.min.js"}


class GameFiles(SimpleHTTPRequestHandler):
    def guess_type(self, path):
        if str(path).endswith(".webmanifest"):
            return "application/manifest+json"
        return super().guess_type(path)

    def send_head(self):
        path = urlsplit(self.path).path
        if path == "/":
            self.path = "/index.html"
        elif path not in FILES:
            self.send_error(404)
            return None
        return super().send_head()


def main():
    os.chdir(ROOT)
    try:
        server = ThreadingHTTPServer((HOST, PORT), GameFiles)
    except OSError:
        print(f"Porta {PORT} ocupada. Confira se o Solar Break ja esta aberto em {URL}")
        return 1
    with server:
        print(f"Solar Break Horizon em {URL}  |  Ctrl+C para encerrar")
        for folder in ("ProgramFiles", "LOCALAPPDATA", "ProgramFiles(x86)"):
            brave = Path(os.environ.get(folder, "")) / "BraveSoftware/Brave-Browser/Application/brave.exe"
            if brave.is_file():
                subprocess.Popen([str(brave), URL])
                break
        else:
            webbrowser.open(URL)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

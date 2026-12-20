import json
import re
import sys
import threading
import urllib.parse
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
    ROOT_DIR = Path(sys._MEIPASS)
else:
    ROOT_DIR = Path(__file__).resolve().parent
COMMAND_QUEUE = []
LATEST_STATE = {}


def fetch_youtube_metadata(video_id: str) -> dict:
    url = f"https://www.youtube.com/watch?v={urllib.parse.quote(video_id)}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
        },
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        html = resp.read().decode("utf-8", errors="replace")

    match = re.search(r"var ytInitialPlayerResponse\s*=\s*(\{.*?\});", html)
    if match:
        data = json.loads(match.group(1))
        details = data.get("videoDetails", {})
        return {
            "videoId": video_id,
            "title": details.get("title", ""),
            "channel": details.get("author", ""),
            "description": details.get("shortDescription", ""),
            "duration": int(details.get("lengthSeconds", 0) or 0),
        }

    # Fallback to oEmbed
    oembed_url = f"https://www.youtube.com/oembed?url={urllib.parse.quote(url)}&format=json"
    with urllib.request.urlopen(oembed_url, timeout=10) as resp:
        odata = json.loads(resp.read().decode("utf-8", errors="replace"))
        return {
            "videoId": video_id,
            "title": odata.get("title", ""),
            "channel": odata.get("author_name", ""),
            "description": "",
            "duration": 0,
        }


class CuratorHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/yt-info":
            params = urllib.parse.parse_qs(parsed.query)
            video_id = (params.get("v") or [""])[0].strip()
            if not re.fullmatch(r"[a-zA-Z0-9_-]{11}", video_id):
                self._send_json(400, {"error": "Invalid videoId"})
                return
            try:
                info = fetch_youtube_metadata(video_id)
                self._send_json(200, info)
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return
        if parsed.path == "/api/commands":
            cmds = list(COMMAND_QUEUE)
            COMMAND_QUEUE.clear()
            self._send_json(200, {"commands": cmds})
            return
        if parsed.path == "/api/state":
            self._send_json(200, LATEST_STATE)
            return
        super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/gemini":
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw_body = self.rfile.read(length)
            try:
                req_data = json.loads(raw_body.decode("utf-8"))
                api_key = (req_data.get("apiKey") or "").strip()
                payload = req_data.get("payload") or {}
                if not api_key:
                    self._send_json(400, {"error": "Gemini API Key가 필요합니다."})
                    return

                endpoint = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"gemini-2.5-flash:generateContent?key={urllib.parse.quote(api_key)}"
                )
                req = urllib.request.Request(
                    endpoint,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=25) as resp:
                    resp_body = json.loads(resp.read().decode("utf-8"))
                    self._send_json(200, resp_body)
            except urllib.error.HTTPError as exc:
                err_text = exc.read().decode("utf-8", errors="replace")
                self._send_json(exc.code, {"error": err_text})
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return
        if parsed.path == "/api/command":
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw_body = self.rfile.read(length)
            try:
                cmd = json.loads(raw_body.decode("utf-8"))
                if not isinstance(cmd, dict) or not cmd.get("name"):
                    self._send_json(400, {"error": "Missing command 'name'"})
                    return
                COMMAND_QUEUE.append(cmd)
                self._send_json(200, {"queued": True, "command": cmd})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return
        if parsed.path == "/api/state":
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw_body = self.rfile.read(length)
            try:
                LATEST_STATE.clear()
                LATEST_STATE.update(json.loads(raw_body.decode("utf-8")))
                self._send_json(200, {"ok": True})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return
        self._send_json(404, {"error": "Not found"})

    def _send_json(self, status: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    port = 8765
    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), CuratorHandler)
    except OSError:
        server = ThreadingHTTPServer(("127.0.0.1", 0), CuratorHandler)
        port = server.server_address[1]

    url = f"http://127.0.0.1:{port}/"
    print(f"Serving TubeCutCut on {url}")
    if getattr(sys, "frozen", False) and "--no-browser" not in sys.argv:
        print("브라우저에서 튜브컷컷을 엽니다. (이 창을 닫으면 서버가 종료됩니다.)")
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()

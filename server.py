import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.parse
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
    BUNDLED_DIR = Path(sys._MEIPASS)
else:
    BUNDLED_DIR = Path(__file__).resolve().parent

USER_WEB_DIR = Path.home() / ".tubecutcut" / "web"
GITHUB_RAW_BASE = "https://raw.githubusercontent.com/netsci10-web/TubeCutCut/main"
WEB_ASSET_FILES = ("version.json", "index.html", "styles.css", "app.js", "remote.html", "remote.js")


def _parse_ver(v: str) -> tuple:
    parts = re.findall(r"\d+", str(v or "0"))
    return tuple(int(p) for p in (parts + ["0", "0", "0"])[:3])


def _read_version(folder: Path) -> str:
    vf = folder / "version.json"
    if vf.exists():
        try:
            return json.loads(vf.read_text(encoding="utf-8")).get("version", "0.0.0")
        except Exception:
            pass
    return "0.0.0"


def get_active_web_dir() -> Path:
    if (USER_WEB_DIR / "index.html").exists() and (USER_WEB_DIR / "version.json").exists():
        if _parse_ver(_read_version(USER_WEB_DIR)) >= _parse_ver(_read_version(BUNDLED_DIR)):
            return USER_WEB_DIR
    return BUNDLED_DIR


def apply_github_update() -> dict:
    if not getattr(sys, "frozen", False) and (BUNDLED_DIR / ".git").exists():
        proc = subprocess.run(
            ["git", "pull", "--ff-only", "origin", "main"],
            cwd=str(BUNDLED_DIR),
            capture_output=True,
            text=True,
            timeout=30,
        )
        if proc.returncode != 0:
            raise RuntimeError(proc.stderr.strip() or proc.stdout.strip() or "git pull failed")
        return {"ok": True, "mode": "git", "version": _read_version(BUNDLED_DIR), "message": "GitHub 최신 버전으로 업데이트했습니다."}

    USER_WEB_DIR.mkdir(parents=True, exist_ok=True)
    for fname in WEB_ASSET_FILES:
        req = urllib.request.Request(f"{GITHUB_RAW_BASE}/{fname}", headers={"Cache-Control": "no-cache"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            (USER_WEB_DIR / fname).write_bytes(resp.read())
    return {"ok": True, "mode": "download", "version": _read_version(USER_WEB_DIR), "message": "최신 웹 리소스를 내려받아 적용했습니다."}


ROOT_DIR = BUNDLED_DIR
COMMAND_QUEUE = []
LATEST_STATE = {}


def find_ffmpeg_exe() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg  # type: ignore
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return ""


def extract_youtube_frame(video_id: str, seconds: float) -> dict:
    if not re.fullmatch(r"[a-zA-Z0-9_-]{11}", video_id):
        return {"ok": False, "error": "유효하지 않은 유튜브 영상 ID입니다."}
    sec = max(0.0, float(seconds or 0.0))
    yt_dlp_exe = shutil.which("yt-dlp")
    ffmpeg_exe = find_ffmpeg_exe()
    if not ffmpeg_exe:
        return {
            "ok": False,
            "missing": "ffmpeg",
            "error": "로컬 PC에 ffmpeg가 없어 자동 추출이 불가합니다. Win+Shift+S 캡처 후 Ctrl+V 또는 이미지 업로드를 사용해 주세요.",
        }
    yt_cmd = [yt_dlp_exe] if yt_dlp_exe else [sys.executable, "-m", "yt_dlp"]
    if shutil.which("node"):
        yt_cmd += ["--js-runtimes", "node"]
    watch_url = f"https://www.youtube.com/watch?v={video_id}"
    tmp_dir = tempfile.mkdtemp(prefix="tubecutcut_thumb_")
    try:
        out_tmpl = os.path.join(tmp_dir, "clip.%(ext)s")
        dl_proc = subprocess.run(
            yt_cmd
            + [
                "--no-playlist",
                "--ffmpeg-location", ffmpeg_exe,
                "-f", "bestvideo[height<=480]/best[height<=480]/best",
                "--download-sections", f"*{sec:.2f}-{sec + 1.0:.2f}",
                "-o", out_tmpl,
                watch_url,
            ],
            capture_output=True,
            text=True,
            timeout=35,
        )
        clips = [os.path.join(tmp_dir, f) for f in os.listdir(tmp_dir) if f.startswith("clip.")]
        if dl_proc.returncode != 0 or not clips:
            return {"ok": False, "error": "해당 시간 구간을 내려받지 못했습니다. (yt-dlp 오류)"}
        ff_proc = subprocess.run(
            [
                ffmpeg_exe,
                "-hide_banner",
                "-loglevel", "error",
                "-i", clips[0],
                "-frames:v", "1",
                "-vf", "scale=480:-2",
                "-q:v", "4",
                "-f", "image2pipe",
                "-vcodec", "mjpeg",
                "pipe:1",
            ],
            capture_output=True,
            timeout=20,
        )
        if ff_proc.returncode != 0 or not ff_proc.stdout:
            return {"ok": False, "error": "프레임 추출에 실패했습니다."}
        b64 = base64.b64encode(ff_proc.stdout).decode("ascii")
        return {"ok": True, "dataUrl": f"data:image/jpeg;base64,{b64}"}
    except Exception as exc:
        return {"ok": False, "error": f"프레임 추출 실패: {exc}"}
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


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
        super().__init__(*args, directory=str(get_active_web_dir()), **kwargs)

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
        if parsed.path == "/api/update":
            try:
                result = apply_github_update()
                self._send_json(200, result)
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return
        if parsed.path == "/api/extract-thumb":
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw_body = self.rfile.read(length)
            try:
                req_data = json.loads(raw_body.decode("utf-8"))
                video_id = (req_data.get("videoId") or "").strip()
                time_sec = float(req_data.get("time", 0) or 0)
                result = extract_youtube_frame(video_id, time_sec)
                self._send_json(200, result)
            except Exception as exc:
                self._send_json(200, {"ok": False, "error": str(exc)})
            return
        self._send_json(404, {"error": "Not found"})

    def _send_json(self, status: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def open_app_window(url: str):
    candidates = [
        shutil.which("chrome"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        os.path.join(os.environ.get("LOCALAPPDATA", ""), r"Google\Chrome\Application\chrome.exe"),
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for exe in candidates:
        if exe and os.path.isfile(exe):
            try:
                subprocess.Popen([exe, f"--app={url}"])
                return
            except Exception:
                pass
    webbrowser.open(url)


if __name__ == "__main__":
    port = 8765
    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), CuratorHandler)
    except OSError:
        server = ThreadingHTTPServer(("127.0.0.1", 0), CuratorHandler)
        port = server.server_address[1]

    url = f"http://localhost:{port}/"
    print(f"Serving TubeCutCut on {url}")
    if (getattr(sys, "frozen", False) or "--app" in sys.argv) and "--no-browser" not in sys.argv:
        print("앱 창 모드로 튜브컷컷을 엽니다. (이 창을 닫으면 서버가 종료됩니다.)")
        threading.Timer(0.6, lambda: open_app_window(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()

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

# 콘솔 없이 실행(pythonw, PyInstaller --noconsole, 바로가기 실행 등)하면 sys.stdout/sys.stderr가
# None이 된다. http.server는 요청마다 sys.stderr에 접근 로그를 쓰는데, 이때 예외가 나서
# 응답을 한 바이트도 보내지 못한 채 연결이 끊긴다(브라우저: ERR_EMPTY_RESPONSE).
# 스트림이 없으면 버려지는 스트림으로 대신 채워 둔다.
for _stream_name in ("stdout", "stderr"):
    if getattr(sys, _stream_name, None) is None:
        setattr(sys, _stream_name, open(os.devnull, "w", encoding="utf-8"))

if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
    BUNDLED_DIR = Path(sys._MEIPASS)
else:
    BUNDLED_DIR = Path(__file__).resolve().parent

USER_WEB_DIR = Path.home() / ".tubecutcut" / "web"
GITHUB_RAW_BASE = "https://raw.githubusercontent.com/netsci10-web/CutTube/main"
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
    tmp_dir = tempfile.mkdtemp(prefix="cuttube_thumb_")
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

    def log_message(self, format, *args):
        # 접근 로그 쓰기가 실패해도 요청 처리는 계속되게 한다.
        try:
            super().log_message(format, *args)
        except Exception:
            pass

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


def focus_existing_cuttube_window(reload_page: bool = False) -> bool:
    if os.name != "nt":
        return False
    try:
        import ctypes
        import time
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        found_hwnd = []

        @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        def enum_cb(hwnd, _lparam):
            if not user32.IsWindowVisible(hwnd):
                return True
            length = user32.GetWindowTextLengthW(hwnd)
            if length <= 0:
                return True
            buf = ctypes.create_unicode_buffer(length + 1)
            user32.GetWindowTextW(hwnd, buf, length + 1)
            title = buf.value
            if title.startswith("컷튜브 —") and "세컨 영상 화면" not in title:
                cls_buf = ctypes.create_unicode_buffer(128)
                user32.GetClassNameW(hwnd, cls_buf, 128)
                if "Chrome_WidgetWin" in cls_buf.value or "Edge" in cls_buf.value:
                    found_hwnd.append(hwnd)
                    return False
            return True

        user32.EnumWindows(enum_cb, 0)
        if not found_hwnd:
            return False
        hwnd = found_hwnd[0]
        if user32.IsIconic(hwnd):
            user32.ShowWindow(hwnd, 9)  # SW_RESTORE
        else:
            user32.ShowWindow(hwnd, 5)  # SW_SHOW
        user32.SetForegroundWindow(hwnd)
        if reload_page:
            time.sleep(0.12)
            VK_CONTROL = 0x11
            VK_F5 = 0x74
            KEYEVENTF_KEYUP = 0x0002
            user32.keybd_event(VK_CONTROL, 0, 0, 0)
            user32.keybd_event(VK_F5, 0, 0, 0)
            user32.keybd_event(VK_F5, 0, KEYEVENTF_KEYUP, 0)
            user32.keybd_event(VK_CONTROL, 0, KEYEVENTF_KEYUP, 0)
        return True
    except Exception:
        return False


def open_app_window(url: str, reload_existing: bool = False):
    if focus_existing_cuttube_window(reload_page=reload_existing):
        return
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


def hide_console_window():
    if os.name != "nt" or "--console" in sys.argv:
        return
    try:
        import ctypes
        hwnd = ctypes.windll.kernel32.GetConsoleWindow()
        if hwnd:
            ctypes.windll.user32.ShowWindow(hwnd, 0)
    except Exception:
        pass


def safe_log(msg: str):
    if sys.stdout is not None:
        try:
            print(msg, flush=True)
        except Exception:
            pass


def create_tray_icon_image(size: int = 64):
    from PIL import Image, ImageDraw
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    pad = max(1, size // 18)
    radius = max(4, size // 5)
    draw.rounded_rectangle(
        [pad, pad, size - pad, size - pad],
        radius=radius,
        fill=(255, 45, 85, 255),
    )
    lw = max(2, round(size * 0.068))
    r = size * 0.088
    cx = size * 0.31
    cy1 = size * 0.36
    cy2 = size * 0.64
    draw.ellipse([cx - r, cy1 - r, cx + r, cy1 + r], outline="white", width=lw)
    draw.ellipse([cx - r, cy2 - r, cx + r, cy2 + r], outline="white", width=lw)
    draw.line([size * 0.38, size * 0.41, size * 0.76, size * 0.64], fill="white", width=lw)
    draw.line([size * 0.38, size * 0.59, size * 0.76, size * 0.36], fill="white", width=lw)
    return img


if __name__ == "__main__":
    hide_console_window()

    server_lock = threading.Lock()
    server_state = {"server": None, "thread": None, "port": 8765, "url": "http://localhost:8765/"}

    def start_http_server(preferred_port: int = 8765):
        with server_lock:
            try:
                srv = ThreadingHTTPServer(("127.0.0.1", preferred_port), CuratorHandler)
            except OSError:
                srv = ThreadingHTTPServer(("127.0.0.1", 0), CuratorHandler)
            actual_port = srv.server_address[1]
            actual_url = f"http://localhost:{actual_port}/"
            th = threading.Thread(target=srv.serve_forever, daemon=True)
            th.start()
            server_state["server"] = srv
            server_state["thread"] = th
            server_state["port"] = actual_port
            server_state["url"] = actual_url
            safe_log(f"Serving CutTube on {actual_url}")
            return actual_url

    def stop_http_server():
        with server_lock:
            srv = server_state.get("server")
            th = server_state.get("thread")
            server_state["server"] = None
            server_state["thread"] = None
        if srv is not None:
            try:
                srv.shutdown()
            except Exception:
                pass
            try:
                srv.server_close()
            except Exception:
                pass
        if th is not None:
            th.join(timeout=2.0)

    url = start_http_server(8765)
    if (getattr(sys, "frozen", False) or "--app" in sys.argv) and "--no-browser" not in sys.argv:
        threading.Timer(0.6, lambda: open_app_window(server_state["url"])).start()

    use_tray = os.name == "nt" and "--no-tray" not in sys.argv
    tray_started = False
    if use_tray:
        try:
            import pystray

            def on_open(icon, item):
                open_app_window(server_state["url"])

            def on_restart(icon, item):
                preferred = server_state.get("port", 8765)
                stop_http_server()
                new_url = start_http_server(preferred)
                icon.title = f"컷튜브 서버 실행 중 ({new_url})"
                try:
                    icon.notify(f"서버를 재시작했습니다.\n{new_url}", "컷튜브 (CutTube)")
                except Exception:
                    pass
                threading.Timer(0.4, lambda: open_app_window(new_url, reload_existing=True)).start()

            def on_quit(icon, item):
                stop_http_server()
                icon.stop()

            menu = pystray.Menu(
                pystray.MenuItem("컷튜브 열기", on_open, default=True),
                pystray.MenuItem("서버 재시작", on_restart),
                pystray.Menu.SEPARATOR,
                pystray.MenuItem("서버 종료", on_quit),
            )
            tray_icon = pystray.Icon(
                "CutTube",
                create_tray_icon_image(64),
                f"컷튜브 서버 실행 중 ({url})",
                menu,
            )
            tray_started = True
            tray_icon.run()
        except Exception as exc:
            safe_log(f"Tray unavailable, running without tray: {exc}")

    if not tray_started:
        try:
            while server_state.get("thread") is not None:
                server_state["thread"].join(timeout=0.5)
        except KeyboardInterrupt:
            pass
        finally:
            stop_http_server()

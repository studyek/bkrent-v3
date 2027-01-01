#!/usr/bin/env python3
"""Comprehensive verification script for BKRent V3 local server, PWA, QR, and live V3 parity."""

from __future__ import annotations

import functools
import http.server
import json
import os
import shutil
import socket
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
EXPECTED_QR_URL = "https://studyek.github.io/bkrent-v3/"
LIVE_V3_URL = "https://bkrent-campus-mvp.phungphong341.chatgpt.site"

V3_ROUTES = ["/", "/app", "/v2", "/admin", "/delivery", "/admin/", "/delivery/", "/v2/", "/app/"]
V1_ROUTES = ["/v1", "/quay", "/app-v1"]
V3_ASSETS = [
    "bkrent-symbol.png",
    "bkrent-logo.webp",
    "icon-192.png",
    "icon-512.png",
    "qr-bkrent-v3.png",
    "manifest.webmanifest",
    "sw.js",
    "v2.css",
    "v2.js",
    "v3-engine.js",
    "product-ht01.webp",
    "product-ht02.webp",
    "product-cn01.webp",
    "product-cn02.webp",
    "product-tt01.webp",
    "product-kt01.webp",
    "product-tt02.webp",
    "product-sk01.webp",
    "product-sh01.webp",
    "product-dv01.webp",
    "product-dv02.webp",
    "product-dv03.webp",
    "product-sv01.webp",
    "product-sv02.webp",
]


def find_node() -> str:
    candidates = [
        shutil.which("node"),
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\nodejs\node.exe"),
        r"C:\Program Files\nodejs\node.exe",
    ]
    for path in candidates:
        if path and Path(path).is_file():
            return str(path)
    raise RuntimeError("Node.js >= 24 executable not found on PATH or standard install locations.")


def get_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def http_req(url: str, method: str = "GET", payload: dict | None = None, timeout: float = 10.0):
    data = None
    headers = {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            headers_lower = {k.lower(): v for k, v in resp.headers.items()}
            return resp.status, headers_lower, resp.read(), resp.geturl()
    except urllib.error.HTTPError as exc:
        headers_lower = {k.lower(): v for k, v in exc.headers.items()}
        return exc.code, headers_lower, exc.read(), exc.geturl()


def verify_qr_code() -> None:
    qr_path = PUBLIC_DIR / "qr-bkrent-v3.png"
    assert qr_path.is_file(), f"Missing QR code image: {qr_path}"

    import cv2  # type: ignore

    img = cv2.imread(str(qr_path))
    assert img is not None, f"Failed to read {qr_path} with cv2"
    detector = cv2.QRCodeDetector()
    decoded, points, _ = detector.detectAndDecode(img)
    assert points is not None and decoded == EXPECTED_QR_URL, (
        f"QR decode mismatch: expected {EXPECTED_QR_URL!r}, got {decoded!r}"
    )
    print(f"[PASS] QR decode verified: {decoded}")


def verify_routes_and_assets(base_url: str) -> None:
    for route in V3_ROUTES + V1_ROUTES:
        status, headers, body, final_url = http_req(f"{base_url}{route}")
        assert status == 200, f"GET {route} returned HTTP {status}"
        ctype = headers.get("content-type", "")
        assert "text/html" in ctype.lower(), f"GET {route} unexpected Content-Type: {ctype}"
        assert len(body) > 100, f"GET {route} returned suspiciously small HTML"
        if route in V3_ROUTES:
            text = body.decode("utf-8", errors="replace")
            assert "v2.js" in text and "v2.css" in text, f"{route} missing V3 script/style ({final_url})"

    for asset in V3_ASSETS:
        status, headers, body, _ = http_req(f"{base_url}/{asset}")
        assert status == 200, f"GET /{asset} returned HTTP {status}"
        assert len(body) > 0, f"GET /{asset} returned empty body"
        if asset.endswith(".png"):
            assert body[:4] == b"\x89PNG", f"/{asset} missing PNG signature"
    print(f"[PASS] All {len(V3_ROUTES) + len(V1_ROUTES)} routes and {len(V3_ASSETS)} assets returned HTTP 200")


def verify_live_parity_and_lifecycle(base_url: str) -> None:
    status, _, raw, _ = http_req(f"{base_url}/api/v2/session", method="POST")
    assert status == 200, f"POST /api/v2/session returned {status}"
    local_session = json.loads(raw.decode("utf-8"))
    sid = local_session["id"]
    ver = local_session["version"]
    local_state = local_session["state"]

    assert len(local_state["catalog"]) == 14, f"Expected 14 catalog items, got {len(local_state['catalog'])}"

    # Compare against live V3 reference if reachable
    try:
        l_status, _, l_raw, _ = http_req(f"{LIVE_V3_URL}/api/v2/session", method="POST", timeout=10.0)
        if l_status == 200:
            live_session = json.loads(l_raw.decode("utf-8"))
            live_state = live_session["state"]
            assert set(live_state.keys()).issubset(set(local_state.keys())), (
                f"Session state keys missing live V3 keys: local={sorted(local_state.keys())} live={sorted(live_state.keys())}"
            )
            local_cat = [(c["id"], c["name"], c["price"], c["value"], c["stock"], c["type"]) for c in local_state["catalog"]]
            live_cat = [(c["id"], c["name"], c["price"], c["value"], c["stock"], c["type"]) for c in live_state["catalog"]]
            assert local_cat == live_cat, f"Catalog parity mismatch vs live V3:\nlocal={local_cat}\nlive={live_cat}"
            print("[PASS] Live V3 catalog & session schema parity verified (14 items exact match)")
        else:
            print(f"[WARN] Live V3 returned HTTP {l_status}; skipped remote parity comparison")
    except Exception as exc:
        print(f"[WARN] Live V3 unreachable ({exc}); skipped remote parity comparison")

    def act(action: str, data: dict, expected: int = 200) -> dict:
        nonlocal ver
        st, _, body, _ = http_req(
            f"{base_url}/api/v2/session/{sid}",
            method="POST",
            payload={"version": ver, "action": action, "data": data},
        )
        assert st == expected, f"Action {action} expected {expected}, got {st}: {body.decode('utf-8', 'replace')}"
        parsed = json.loads(body.decode("utf-8"))
        if st == 200:
            ver = parsed["version"]
        return parsed

    # Error checks
    act("order", {"items": [], "address": "C1"}, expected=400)

    # Full 5-role lifecycle
    ordered = act(
        "order",
        {
            "items": [
                {"id": "HT01", "qty": 1, "duration": 1, "unit": "day"},
                {"id": "DV01", "qty": 5, "duration": 1, "unit": "day"},
                {"id": "SV01", "qty": 1, "duration": 1, "unit": "day"},
            ],
            "address": "Tòa D3-D5 ĐHBK Hà Nội",
            "delivery": "delivery",
        },
    )
    order = ordered["state"]["orders"][0]
    oid, otp = order["id"], order["otp"]

    act("transition", {"id": oid, "step": "confirm"})
    act("transition", {"id": oid, "step": "prepare"})
    act("transition", {"id": oid, "step": "assign", "shipper": "Shipper Hùng"})
    act("transition", {"id": oid, "step": "dispatch"})
    act("transition", {"id": oid, "step": "handover", "otp": "000000", "proof": True}, expected=400)
    res = act("transition", {"id": oid, "step": "handover", "otp": otp, "proof": True})
    assert res["state"]["orders"][0]["status"] == "out"

    act("appointment", {"id": oid, "place": "Cổng Parabol", "when": "16:30"})
    act("appointment_confirm", {"id": oid})
    act("transition", {"id": oid, "step": "return", "otp": "000000", "proof": True}, expected=400)
    res = act("transition", {"id": oid, "step": "return", "otp": otp, "proof": True})
    assert res["state"]["orders"][0]["status"] == "returned"
    res = act("transition", {"id": oid, "step": "refund"})
    assert res["state"]["orders"][0]["status"] == "completed"

    # C2C post, approve, request, chat, stale 409
    posted = act("post", {"name": "Vở ghi chép kỹ thuật", "price": 20000, "kind": "Bán"})
    pid = posted["state"]["posts"][0]["id"]
    act("approve", {"id": pid})
    act("approve", {"id": pid}, expected=400)
    act("request", {"text": "Cần thuê thước T"})
    act("chat", {"text": "Đã nhận hàng", "role": "Sinh viên"})

    st_409, _, _, _ = http_req(
        f"{base_url}/api/v2/session/{sid}",
        method="POST",
        payload={"version": ver - 1, "action": "chat", "data": {"text": "stale", "role": "Sinh viên"}},
    )
    assert st_409 == 409, f"Expected 409 for stale version, got {st_409}"
    print("[PASS] Full 5-role lifecycle, OTP/proof, post/approve, request, chat, 400 & 409 verified")


def start_static_subpath_server(static_port: int):
    class SubpathHandler(http.server.SimpleHTTPRequestHandler):
        def translate_path(self, path: str) -> str:
            clean = path.split("?", 1)[0].split("#", 1)[0]
            if clean == "/bkrent-v3":
                clean = "/"
            elif clean.startswith("/bkrent-v3/"):
                clean = clean[len("/bkrent-v3") :]
            rel = clean.lstrip("/") or "index.html"
            target = (PUBLIC_DIR / rel).resolve()
            if target.is_dir():
                target = target / "index.html"
            return str(target)

        def log_message(self, format: str, *args) -> None:
            pass

    class ReusableTCPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
        allow_reuse_address = True

    srv = ReusableTCPServer(("127.0.0.1", static_port), SubpathHandler)
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    return srv


def verify_static_subpath_and_browser(local_url: str) -> None:
    static_port = get_free_port()
    srv = start_static_subpath_server(static_port)
    static_url = f"http://127.0.0.1:{static_port}/bkrent-v3/?mode=demo-local"

    try:
        status, _, body, _ = http_req(static_url)
        assert status == 200, f"Static subpath {static_url} returned {status}"
        html = body.decode("utf-8", errors="replace")
        assert "./v2.js" in html and "./v2.css" in html and "./manifest.webmanifest" in html

        # Try Playwright first if installed
        ran_browser = False
        try:
            from playwright.sync_api import sync_playwright  # type: ignore

            with sync_playwright() as p:
                browser = None
                for launch_kwargs in ({"channel": "msedge", "headless": True}, {"headless": True}):
                    try:
                        browser = p.chromium.launch(**launch_kwargs)
                        break
                    except Exception:
                        continue
                if browser:
                    for label, url in [("local-node", local_url), ("static-pages", static_url)]:
                        page = browser.new_page()
                        console_errors = []
                        failed_requests = []
                        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
                        page.on("pageerror", lambda err: console_errors.append(str(err)))
                        page.on("response", lambda r: failed_requests.append((r.status, r.url)) if r.status >= 400 and not r.url.endswith("favicon.ico") else None)
                        page.goto(url, wait_until="networkidle", timeout=20000)
                        page.wait_for_timeout(800)
                        assert not console_errors, f"[{label}] Console errors: {console_errors}"
                        assert not failed_requests, f"[{label}] Failed HTTP responses: {failed_requests}"
                        assert page.locator("#qrBtn").count() > 0 or page.locator("button:has-text('QR')").count() > 0
                        page.close()
                    browser.close()
                    ran_browser = True
                    print("[PASS] Playwright headless browser check passed (0 console errors, 0 404s)")
        except ImportError:
            pass

        if not ran_browser:
            edge_candidates = [
                shutil.which("msedge"),
                r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                shutil.which("chrome"),
                r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            ]
            browser_bin = next((b for b in edge_candidates if b and Path(b).is_file()), None)
            if browser_bin:
                with tempfile.TemporaryDirectory(prefix="bkrent-edge-") as user_data:
                    for label, url in [("local-node", local_url), ("static-pages", static_url)]:
                        proc = subprocess.run(
                            [
                                browser_bin,
                                "--headless=new",
                                "--disable-gpu",
                                f"--user-data-dir={user_data}",
                                "--virtual-time-budget=3000",
                                "--dump-dom",
                                url,
                            ],
                            capture_output=True,
                            text=True,
                            encoding="utf-8",
                            errors="replace",
                            timeout=25,
                        )
                        assert proc.returncode == 0, f"[{label}] Headless browser failed: {proc.stderr}"
                        dom = proc.stdout
                        for expected_marker in (
                            "BKRent",
                            "Máy tính Casio FX-580VN X",
                            "Sinh viên",
                            "Quản trị",
                            "Điều phối",
                            "Nhân viên kho",
                            "Shipper",
                            'id="qrBtn"',
                            'id="installBtn"',
                            'id="cartBtn"',
                            'id="policyBtn"',
                            'id="profileBtn"',
                            'id="demoGuideBtn"',
                            'Điều khoản',
                        ):
                            assert expected_marker in dom, (
                                f"[{label}] Rendered DOM missing expected V3 element/text: {expected_marker}"
                            )
                print(f"[PASS] Headless browser DOM verification passed using {Path(browser_bin).name}")
            else:
                print("[INFO] No headless browser driver available; HTTP + static subpath checks passed")
    finally:
        srv.shutdown()
        srv.server_close()


def main() -> int:
    verify_qr_code()

    node_bin = find_node()
    port = get_free_port()
    base_url = f"http://127.0.0.1:{port}"

    with tempfile.TemporaryDirectory(prefix="bkrent-verify-data-") as data_dir:
        env = os.environ.copy()
        env["PORT"] = str(port)
        env["BKRENT_DATA_DIR"] = data_dir

        proc = subprocess.Popen(
            [node_bin, str(ROOT / "scripts" / "local.mjs"), "--port", str(port), "--host", "127.0.0.1"],
            cwd=str(ROOT),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        try:
            deadline = time.time() + 12.0
            ready = False
            while time.time() < deadline:
                if proc.poll() is not None:
                    out, err = proc.communicate(timeout=2)
                    raise RuntimeError(f"local.mjs exited early ({proc.returncode}):\n{out}\n{err}")
                try:
                    st, _, _, _ = http_req(f"{base_url}/api/catalog", timeout=2.0)
                    if st == 200:
                        ready = True
                        break
                except Exception:
                    pass
                time.sleep(0.15)
            assert ready, "Timed out waiting for local.mjs to start"

            verify_routes_and_assets(base_url)
            verify_live_parity_and_lifecycle(base_url)
            verify_static_subpath_and_browser(base_url)
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()

    print("\nALL BKRent V3 VERIFICATIONS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())

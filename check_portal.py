"""Run after npm run build. Uses a temporary database and throwaway staff account."""

import os, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright


def test_portal():
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH") or None)
        p = b.new_page(viewport={"width": 375, "height": 820})
        p.set_default_timeout(5000)
        p.on("pageerror", lambda e: print("error", e))
        p.route("https://**", lambda r: r.abort())
        p.goto(origin)

        def click(s):
            p.get_by_role("button", name=s, exact=True).click()

        def credentials(name):
            p.locator("[name=username]").fill(name)
            p.locator("[name=password]").fill("testing-only-123")

        def seen(label):
            p.get_by_text(label, exact=False).first.wait_for()

        seen("Citizen sign in")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        click("Create a citizen account")
        credentials("testuser")
        click("Create account")
        seen("Citizen · testuser")
        click("Local rules")
        seen("High · 55")
        click("Close dialog")
        click("Refresh")
        seen("Refreshed at")
        p.route(
            "**/api/issues",
            lambda r: r.fulfill(status=503, json={"detail": "Temporary failure"}),
        )
        click("Refresh")
        seen("Could not refresh")
        p.unroute("**/api/issues")
        click("Refresh")
        seen("Refreshed at")
        assert not p.get_by_text("Could not refresh").count()
        click("Sign out")
        seen("Citizen sign in")
        credentials("testuser")
        click("Sign in")
        seen("Citizen · testuser")
        click("Sign out")
        click("Staff")
        credentials("supervisor")
        click("Sign in")
        seen("Operations center")
        click("Sign out")
        click("Continue as guest")
        seen("Citizen portal")
        click("Sign in")
        seen("Citizen sign in")
        print("mobile login, registration, staff, rules, refresh and guest all passed")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        for f in ("main.py", "accounts.py", "engine.py"):
            shutil.copy(f, directory)
        shutil.copytree("dist", Path(directory) / "dist")
        env = {
            k: v
            for k, v in os.environ.items()
            if not k.startswith(
                ("STAFF_", "S3_", "VISION_", "DATABASE_", "SESSION_", "SECURE_")
            )
        }
        env.update(STAFF_SUPERVISOR_PASSWORD="testing-only-123", SEED="1")
        import socket

        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        origin = f"http://127.0.0.1:{port}"
        proc = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "main:app", "--port", str(port)],
            cwd=directory,
            env=env,
        )
        try:
            for _ in range(80):
                if proc.poll() is not None:
                    raise RuntimeError("Server exited")
                try:
                    urllib.request.urlopen(origin + "/api/health", timeout=1).close()
                    break
                except OSError:
                    time.sleep(0.25)
            test_portal()
        finally:
            proc.terminate()
            proc.wait()

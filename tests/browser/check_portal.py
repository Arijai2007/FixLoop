"""Run after npm run build. Uses a temporary database and throwaway staff account."""

import os, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright


def test_portal():
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH") or None)
        p = b.new_page(viewport={"width": 375, "height": 820})
        p.set_default_timeout(15000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route("https://**", lambda r: r.abort())
        p.goto(origin)

        def click(s):
            p.get_by_role("button", name=s, exact=True).click()

        def credentials(name):
            p.locator("[name=username]").fill(name)
            p.locator("[name=password]").fill("testing-only-123")

        def seen(label):
            p.get_by_text(label, exact=False).first.wait_for()

        seen("Welcome back")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.set_viewport_size({"width": 1280, "height": 840})
        p.evaluate("document.fonts.ready")
        assert p.evaluate("""() => ['Space Grotesk', 'Fraunces'].every(name =>
            Array.from(document.fonts).some(f => f.family.includes(name) && f.status === 'loaded'))""")
        card = p.locator(".credentials")
        box = card.bounding_box()
        assert abs(box["x"] + box["width"] / 2 - 640) < 1
        p.mouse.move(312, 409)
        p.wait_for_function("""() => {
            const map = document.querySelector('.atlas.lit')
            return map && map.style.getPropertyValue('--px') &&
                getComputedStyle(map.querySelector('.shine')).opacity === '1' &&
                map.querySelectorAll('.signal')[1].style.transform.includes('scale(1.')
        }""")
        assert card.bounding_box() == box
        p.emulate_media(reduced_motion="reduce")
        p.locator(".atlas.lit").wait_for(state="detached")
        p.mouse.move(100, 100)
        assert not p.locator(".atlas.lit").count()
        p.emulate_media(reduced_motion="no-preference")
        click("Show password")
        assert p.locator("#login-password").get_attribute("type") == "text"
        assert p.locator(".entry").evaluate("e => getComputedStyle(e).colorScheme") == "dark"
        click("Dark mode")
        assert p.locator(".entry").evaluate("e => getComputedStyle(e).colorScheme") == "light"
        assert p.locator(".credentials .primary").evaluate("e => getComputedStyle(e).color") == "rgb(255, 255, 255)"
        click("Dark mode")
        p.reload()
        seen("Welcome back")
        assert p.locator("html").get_attribute("data-theme") == "dark"
        p.set_viewport_size({"width": 375, "height": 820})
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
        click("Change location")
        p.locator("[name=place]").fill("Bengaluru")
        click("Find on map")
        assert p.locator("[name=lat]").input_value() == "12.971600"
        click("Show this location")
        seen("Map centred on Bengaluru")
        click("Report an issue")
        p.locator("[name=desc]").fill("Deep pothole near school")
        assert p.locator("[name=hint]").input_value() == "Road damage"
        p.locator("[name=lat]").fill("12.972")
        p.locator("[name=lng]").fill("77.591")
        click("Submit report")
        seen("Report saved")
        marker = p.locator(".focusPin")
        marker.wait_for()
        assert "Pothole" in marker.get_attribute("title")
        assert "12.97200, 77.59100" in p.locator(".pinReceipt").inner_text()
        rect = p.locator(".big .geo").bounding_box()
        pt = marker.bounding_box()
        assert abs(pt["x"] + 8 - rect["x"] - rect["width"] / 2) < 3
        assert abs(pt["y"] + 8 - rect["y"] - rect["height"] / 2) < 3
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        marker.click()
        seen("Case history")
        click("Close dialog")
        click("Report an issue")
        seen("within 100 m")
        click("Close dialog")
        click("Sign out")
        seen("Welcome back")
        credentials("testuser")
        click("Sign in")
        seen("Citizen · testuser")
        click("Sign out")
        click("Staff")
        credentials("supervisor")
        click("Sign in")
        seen("Operations center")
        click("Admin queue")
        p.locator(".event").filter(has_text="Bengaluru").first.click()
        p.locator("[name=note]").fill("Traffic risk at school")
        click("Escalate · response within 2 hours")
        seen("Supervisor escalation")
        click("Close dialog")
        assert not errors, errors
        p.route("**/api/issues", lambda r: r.fulfill(status=503, json={"detail":"Unavailable"}))
        click("Refresh")
        seen("Could not refresh")
        p.unroute("**/api/issues")
        click("Sign out")
        seen("Welcome back")
        assert not p.request.get(origin + "/api/config").json()["signedStaff"]
        click("Continue as guest")
        seen("Citizen portal")
        click("Sign in")
        seen("Welcome back")
        print("mobile login, registration, staff, rules, refresh and guest all passed")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        shutil.copytree("backend", Path(directory) / "backend", ignore=shutil.ignore_patterns("__pycache__"))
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
            [sys.executable, "-m", "uvicorn", "backend.main:app", "--port", str(port)],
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

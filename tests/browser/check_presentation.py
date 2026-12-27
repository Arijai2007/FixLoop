"""Browser regression for the standalone presentation, with network disabled."""

from pathlib import Path
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH") or None)
    ctx = browser.new_context(offline=True, viewport={"width": 1280, "height": 880})
    page = ctx.new_page()
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on(
        "request",
        lambda req: errors.append(req.url) if req.url.startswith("http") else None,
    )
    page.goto(Path("presentation/FixLoop.html").resolve().as_uri())

    def click(label):
        page.get_by_role("button", name=label, exact=True).first.click()

    def field(k):
        return page.locator('[name="' + k + '"]')

    def close():
        click("Close dialog")

    def switch(role):
        if page.get_by_text("Exit staff mode", exact=True).count():
            click("Exit staff mode")
            click("Return to citizen view")
            page.get_by_text("Staff access", exact=True).wait_for()
        if role:
            click("Staff access")
            field("role").select_option(role)
            click("Enter operations center")
            page.get_by_text("Exit staff mode", exact=True).wait_for()

    def case():
        click("Work orders")
        page.get_by_text("FL-107 · Market", exact=True).first.click()

    try:
        click("Hide sample cases")
        click("Report an issue")
        field("desc").fill("Deep pothole beside hospital")
        field("hint").select_option("Road damage")
        field("place").fill("Market")
        page.get_by_text("Use sample location", exact=False).click()
        click("Submit report")
        page.get_by_text("Case history").wait_for()
        close()
        switch("crew")
        case()
        click("Start work")
        field("note").fill("Repaired surface")
        import base64

        field("file").set_input_files(
            {
                "name": "sample.png",
                "mimeType": "image/png",
                "buffer": base64.b64decode(
                    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
                ),
            }
        )
        click("Submit for verification")
        page.get_by_text("Market · Human review", exact=True).wait_for()
        close()
        switch("reviewer")
        case()
        field("note").fill("Manual inspection completed")
        click("Approve repair")
        page.get_by_text("Market · Verified resolved", exact=True).wait_for()
        close()
        switch(None)
        case()
        click("Confirm repair")
        page.get_by_text("Market · Closed", exact=True).wait_for()
        close()
        click("Analytics")
        page.get_by_text("Case status", exact=True).wait_for()
        for width in [1280, 390]:
            page.set_viewport_size(dict(width=width, height=850))
            assert page.evaluate("document.body.scrollWidth <= innerWidth")
        assert not errors, errors
        print(
            "Offline report, crew, reviewer, confirmation, analytics passed. No remote requests."
        )
    finally:
        print(errors[:3], page.locator("body").inner_text()[-360:])
        browser.close()

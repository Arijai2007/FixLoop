import os, tempfile, io

tmp = tempfile.TemporaryDirectory()
os.environ.update(
    DATABASE_URL="sqlite:///" + tmp.name + "/test.db",
    SEED="0",
    VISION_KEY="",
    ADMIN_PASSWORD="test",
    S3_BUCKET="",
)
import main, engine
from fastapi.testclient import TestClient
from PIL import Image


def test_flow(monkeypatch):
    monkeypatch.setattr(engine, "root", engine.Path(tmp.name))
    with TestClient(main.app, headers={"X-FixLoop": "1"}) as client:
        client.get("/api/config")

        def post(route, **data):
            r = client.post("/api/" + route, data=data, files=data.pop("files", None))
            assert r.status_code == 200, r.text
            return r.json()

        def issue():
            return client.get("/api/issues").json()["rows"][0]

        f = io.BytesIO()
        Image.new("RGB", (8, 8)).save(f, "PNG")
        files = {"file": ("a.png", f.getvalue(), "image/png")}
        r = dict(
            desc="Deep pothole near school",
            hint="Road damage",
            lat=28.67,
            lng=77.4,
            place="Test park",
            people=50,
            files=files,
        )
        id = post("report", **r)
        assert post("report", **r) == id
        assert issue()["count"] == 1 and len(issue()["reports"]) == 2
        url = "action/" + str(id)
        assert client.post("/api/" + url, data={"act": "Start work"}).status_code == 403
        post("access", password="test")

        def act(a):
            post(url, act=a, note="Checked", files=files)

        for decision in ["Reject", "Approve"]:
            act("Start work")
            act("Complete repair")
            assert issue()["status"] == "Human review"
            act(decision)
        act("Dispute")
        assert issue()["status"] == "Reopened"
        act("Start work")
        monkeypatch.setattr(engine, "ask", lambda *args: dict(decision="fixed"))
        act("Complete repair")
        act("Confirm")
        assert issue()["status"] == "Closed"
        assert post("report", **r) != id and issue()["repeat"]
        with engine.db.begin() as conn:
            monkeypatch.setattr(engine, "now", lambda: 9999999999)
            engine.monitor(conn)
        assert issue()["breach"]

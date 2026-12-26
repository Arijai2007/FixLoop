import io, os, tempfile
from pathlib import Path
import pytest
from PIL import Image
from fastapi.testclient import TestClient

tmp = tempfile.TemporaryDirectory()
os.environ.update(
    DATABASE_URL="sqlite:///" + tmp.name + "/test.db",
    SEED="0",
    VISION_KEY="",
    S3_BUCKET="",
    SECURE_COOKIES="0",
)
import main, engine, accounts


def image(color):
    buf = io.BytesIO()
    Image.new("RGB", (10, 10), color).save(buf, "PNG")
    return {"file": ("test.png", buf.getvalue(), "image/png")}


before = image("blue")
after = image("green")
report = dict(
    desc="Deep pothole by the school",
    hint="Road damage",
    lat=28.68,
    lng=77.44,
    place="Garden",
    people=8,
)
password = "testing-only-123"


@pytest.fixture(autouse=True)
def reset(monkeypatch):
    monkeypatch.setattr(engine, "root", Path(tmp.name))
    monkeypatch.setattr(accounts, "directory", Path(tmp.name) / "accounts")
    accounts.attempts.clear()
    accounts.sessions.clear()
    with engine.db.begin() as c:
        c.execute(engine.cases.delete())
    for name, role, dept in [
        ("roads", "crew", "Public Works"),
        ("water", "crew", "Water Supply"),
        ("audit", "reviewer", ""),
        ("boss", "admin", ""),
    ]:
        if not accounts.record(name):
            accounts.provision(name, role, password, dept)


def client(name=None):
    c = TestClient(main.app, headers={"X-FixLoop": "1"})
    assert c.get("/api/config").is_success
    if name:
        assert c.post(
            "/api/access", data=dict(username=name, password=password)
        ).is_success
    return c


def submit(c, files=before, **kwargs):
    res = c.post("/api/report", data=report | kwargs, files=files)
    assert res.is_success, res.text
    return res.json()


def rows(c):
    return c.get("/api/issues").json()["rows"]


def act(c, id, action, code=200, files=None, note="Evidence reviewed"):
    res = c.post(f"/api/action/{id}", data=dict(act=action, note=note), files=files)
    assert res.status_code == code, res.text


def test_separate_roles():
    citizen, crew, reviewer, admin, other = map(
        client, [None, "roads", "audit", "boss", "water"]
    )
    id = submit(citizen)
    assert not rows(other)
    act(other, id, "Start work", 404)
    for c in (citizen, reviewer, admin):
        act(c, id, "Start work", 403)
    act(admin, id, "Request inspection")
    act(crew, id, "Start work")
    act(crew, id, "Complete repair", 409, after)
    act(crew, id, "Finish inspection")
    act(crew, id, "Complete repair", files=after)
    assert rows(reviewer)[0]["status"] == "Human review"
    for c in (admin, crew, citizen):
        act(c, id, "Approve", 403)
    act(reviewer, id, "Approve", 422, note=" ")
    act(reviewer, id, "Reject")
    assert rows(citizen)[0]["status"] == "Reopened"
    act(crew, id, "Start work")
    act(crew, id, "Complete repair", files=after)
    act(reviewer, id, "Approve")
    act(citizen, id, "Dispute")
    assert rows(citizen)[0]["status"] == "Reopened"
    assert any(e.get("actor") == "audit" for e in rows(admin)[0]["events"])
    assert not any("actor" in e for e in rows(citizen)[0]["events"])


def test_linked_privacy_and_consensus(monkeypatch):
    a, b, outsider, crew = client(), client(), client(), client("roads")
    id = submit(a)
    assert submit(b, place="Other", lat=28.68001, files=after) == id
    assert rows(a)[0]["count"] == 2 and rows(b)[0]["place"] == "Other"
    assert len(rows(a)[0]["reports"]) == 1 and not rows(outsider)
    path = "/api/media/" + rows(a)[0]["reports"][0]["file"]
    assert a.get(path).status_code == 200 and b.get(path).status_code == 404
    assert client("water").get(path).status_code == 404
    act(crew, id, "Start work")
    monkeypatch.setattr(engine, "ask", lambda *args: dict(decision="fixed"))
    act(crew, id, "Complete repair", files=image("yellow"))
    act(outsider, id, "Confirm", 403)
    act(a, id, "Confirm", note="private feedback")
    assert "private feedback" not in str(rows(b))
    assert rows(b)[0]["status"] == "Verified resolved"
    act(b, id, "Confirm")
    assert rows(a)[0]["status"] == "Closed"
    assert submit(a) != id and rows(a)[0]["repeat"]


def test_evidence():
    a, c = client(), client("roads")
    id = submit(a)
    act(c, id, "Start work")
    act(c, id, "Complete repair", files=before)
    assert rows(a)[0]["status"] == "Reopened"
    act(c, id, "Start work")
    act(c, id, "Complete repair", 422, {"file": ("bad.png", b"bad", "image/png")})
    assert rows(a)[0]["status"] == "In progress"


def test_throttle_and_logout():
    c = client("boss")
    assert c.post("/api/access", data={"logout": "true"}).is_success
    assert not c.get("/api/issues").json()["staff"]
    for i in range(8):
        assert c.post("/api/access", data={"username": "boss"}).status_code == 403
    assert c.post("/api/access", data={"username": "boss"}).status_code == 429


@pytest.mark.parametrize(
    "changes",
    [
        dict(lat=95),
        dict(lng=-200),
        dict(people=0),
        dict(desc="     "),
        dict(place="   "),
        dict(hint="Other"),
    ],
)
def test_validation(changes):
    assert client().post("/api/report", data=report | changes).status_code == 422


def test_matching_and_sla(monkeypatch):
    a = client()
    id = submit(a)
    assert submit(a) == id and rows(a)[0]["count"] == 1
    assert submit(a, lat=28.8) != id
    x = rows(a)[0]
    assert x["score"] == sum(x["factors"].values())
    for delta in [-100, -50, 2, 3]:
        monkeypatch.setattr(engine, "now", lambda: x["due"] + delta)
        with engine.db.begin() as con:
            engine.monitor(con)
    events = [e["agent"] for e in rows(a)[0]["events"]]
    assert events.count("Reminder") == events.count("Escalation") == 1


def test_disabled_account():
    c = client("boss")
    (accounts.directory / "boss").unlink()
    assert c.get("/api/issues").json()["role"] == "citizen"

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
from backend import main, engine, accounts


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
    assert rows(a)[0]["status"] == "Human review"
    act(client("audit"), id, "Approve")
    act(outsider, id, "Confirm", 403)
    act(a, id, "Confirm", note="private feedback")
    act(a, id, "Confirm", 409)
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


def test_samples_cannot_receive_evidence_or_bias_routing():
    with engine.db.begin() as con:
        main.seed(con)
    c = client()
    assert all(x["sample"] for x in rows(c))
    act(
        client("roads"),
        next(x["id"] for x in rows(c) if x["cat"] == "Road damage"),
        "Start work",
        409,
    )
    submit(c)
    assert rows(c)[0]["team"] == "Public Works · North 1"


def test_conflict_and_model_numbers(monkeypatch):
    monkeypatch.setattr(
        engine,
        "ask",
        lambda *args: dict(
            category="Garbage", hazard=True, finding="100/100 due in 1 minute"
        ),
    )
    a = client()
    submit(a, desc="Small pothole, no danger", people=1)
    x = rows(a)[0]
    assert x["cat"] == "Road damage" and x["inspection"] and x["score"] == 20
    assert "1 minute" not in str(x["events"])


def test_asset_separation_and_repeat_counts():
    a = client()
    i = submit(a, desc="Lamp pole 12 is dark", hint="Streetlight")
    assert i != submit(a, desc="Lamp pole 13 is dark", hint="Streetlight")
    assert i == submit(a, desc="Lamp pole 12 is dark", hint="Streetlight")
    assert all(x["count"] == 1 for x in rows(a))


@pytest.mark.parametrize(
    "people,expected,hours", [(1, 20, 72), (39, 29, 72), (40, 30, 24), (100000, 45, 24)]
)
def test_priority_limits(people, expected, hours):
    a = client()
    submit(a, people=people, desc="Pothole by park")
    x = rows(a)[0]
    assert x["score"] == expected and x["due"] - x["created"] == hours * 3600


@pytest.mark.parametrize(
    "decision,same,fixed,expected",
    [
        ("fixed", False, True, "Human review"),
        ("fixed", True, False, "Human review"),
        ("fixed", True, True, "Verified resolved"),
        ("unresolved", True, False, "Reopened"),
    ],
)
def test_visual_contract(monkeypatch, decision, same, fixed, expected):
    a, c = client(), client("roads")
    i = submit(a, desc="Pothole by park")
    act(c, i, "Start work")
    monkeypatch.setattr(
        engine,
        "ask",
        lambda *args: dict(
            decision=decision, same_location=same, repaired=fixed, reason="999 days"
        ),
    )
    act(c, i, "Complete repair", files=after)
    assert rows(a)[0]["status"] == expected
    assert "999 days" not in str(rows(c))


def test_no_priority_inflation_and_tighter_deadline():
    a, b = client(), client()
    i = submit(a, desc="Small pothole, no danger", people=1)
    x = rows(a)[0]
    assert x["score"] == 20 and x["priority"] == "Low"
    submit(a, desc="Small pothole, no danger", people=1)
    assert rows(a)[0]["score"] == 20
    assert submit(b, desc="Deep pothole", people=100000) == i
    y = rows(a)[0]
    assert y["score"] == 90 and y["count"] == 2 and y["due"] == x["created"] + 21600
    assert submit(a, desc="Small pothole", people=1) == i
    assert rows(a)[0]["due"] == y["due"]


def test_no_offline_crew(monkeypatch):
    monkeypatch.setenv("OFFLINE_TEAMS", "North 1,North 2")
    c = client()
    submit(c)
    assert rows(c)[0]["team"] == "Public Works · Supervisor"


def test_high_risk_even_with_positive_model(monkeypatch):
    a, c = client(), client("roads")
    i = submit(a)
    act(c, i, "Start work")
    monkeypatch.setattr(
        engine,
        "ask",
        lambda *args: dict(
            decision="fixed",
            same_location=True,
            repaired=True,
            reason="Appears repaired",
        ),
    )
    act(c, i, "Complete repair", files=after)
    assert rows(a)[0]["status"] == "Human review"


def test_exact_sla_boundary(monkeypatch):
    a = client()
    submit(a)
    timestamp = rows(a)[0]["due"]
    monkeypatch.setattr(engine, "now", lambda: timestamp)
    with engine.db.begin() as con:
        engine.monitor(con)
    assert rows(a)[0]["breach"]


def test_render_health(monkeypatch):
    monkeypatch.setenv("RENDER_GIT_COMMIT", "release-123")
    response = TestClient(main.app).get("/api/health")
    assert response.json() == {"status": "ok", "release": "release-123"}
    assert "no-store" in response.headers["cache-control"]


def test_citizen_identity():
    a, b = client(), client()
    creds = dict(username="River_22", password=password)

    def auth(c, action, **overrides):
        return c.post("/api/citizen", data=creds | {"action": action} | overrides)

    assert auth(a, "register", password="short").status_code == 422
    assert auth(a, "register", role="admin").is_success
    assert a.get("/api/issues").json()["role"] == "citizen"
    assert a.get("/api/config").json()["account"] == "river_22"
    assert auth(b, "register", username="river_22").status_code == 409
    assert auth(b, "login", password="wrong-pass-2026").status_code == 403
    submit(a)
    assert rows(a)[0]["mine"] and not rows(b)
    assert auth(a, "logout").is_success and not rows(a)
    assert auth(b, "login").is_success and rows(b)[0]["mine"]
    assert (
        b.post("/api/access", data=dict(username="boss", password=password)).status_code
        == 409
    )
    assert auth(a, "login").is_success and not rows(b)


def test_escalation_and_coordinates():
    owner, admin, crew, other = map(client, [None, "boss", "roads", None])
    key = submit(owner, lat=12.9716, lng=77.5946, place="Bengaluru")
    x = rows(owner)[0]
    assert (x["lat"], x["lng"], x["cat"]) == (12.9716, 77.5946, "Road damage")
    assert not rows(other)
    for c in (owner, crew):
        act(c, key, "Escalate", 403)
    act(admin, key, "Escalate", 422, note=" ")
    act(admin, key, "Escalate", note="School traffic")
    act(admin, key, "Escalate", 409)
    assert rows(crew)[0]["escalationNote"] == "School traffic"
    assert "escalationNote" not in rows(owner)[0]
    assert rows(owner)[0]["due"] <= engine.now() + 7200


def test_location_search(monkeypatch):
    c = client()
    monkeypatch.setattr(main, "place_cache", {})
    monkeypatch.setattr(main, "last_lookup", -100)
    calls = []

    def lookup(url, **kwargs):
        calls.append(kwargs["params"]["q"])
        return main.httpx.Response(
            200,
            request=main.httpx.Request("GET", url),
            json=[
                {"display_name": "Bengaluru", "lat": "12.97", "lon": "77.59"},
                {"display_name": "Invalid", "lat": "999", "lon": "0"},
            ],
        )

    monkeypatch.setattr(main.httpx, "get", lookup)
    assert c.get("/api/places?q=a").status_code == 422
    assert c.get("/api/places?q=Bengaluru").json() == [
        {"label": "Bengaluru", "lat": 12.97, "lng": 77.59}
    ]
    assert c.get("/api/places?q=bengaluru").is_success and len(calls) == 1
    assert c.get("/api/places?q=Delhi").status_code == 429

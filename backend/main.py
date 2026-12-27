from . import accounts
from .engine import *
from fastapi import FastAPI, Request, Response, Form, UploadFile
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
from threading import Event, Thread, RLock
import logging, mimetypes, hmac

lock = RLock()
secret = root / "secret"
if not secret.exists():
    secret.write_bytes(secrets.token_bytes(32))


def sign(v):
    key = env("SESSION_SECRET")
    return hmac.digest(
        key.encode() if key else secret.read_bytes(), v.encode(), "sha256"
    ).hex()


def seed(con):
    for i, (desc, place, lat, lng, h) in enumerate(
        [
            ("Blocked drain beside market", "Nehru Nagar", 28.652, 77.436, 32),
            ("Overflowing bins at park", "Kavi Nagar", 28.664, 77.454, 19),
            ("Lamp flickering at crossing", "Raj Nagar", 28.679, 77.447, 9),
            ("Burst water pipe near school", "Shastri Nagar", 28.664, 77.471, 7),
            ("Deep pothole on service road", "RDC, Raj Nagar", 28.674, 77.442, 2),
            ("Garbage near bus stop", "Vasundhara", 28.655, 77.364, 1),
        ]
    ):
        r = dict(
            desc=desc,
            place=place,
            lat=lat,
            lng=lng,
            people=48,
            owner="sample",
            file="",
            hint=cats[0],
        )
        s = dict(
            report=r,
            con=con,
            cat=cats[[4, 1, 2, 3, 0, 1][i]],
            finding="Sample report",
            risk=i in (0, 3, 4),
        )
        x = route(priority(match(s)))["x"]
        x["created"] -= 3600 * h
        x["due"] -= 3600 * h
        for e in x["events"]:
            e["at"] -= 3600 * h
        if i in (1, 4):
            x["status"] = "In progress"
        if i == 2:
            x["status"] = "Closed"
        save(con, x)
    monitor(con)


@asynccontextmanager
async def life(app):
    for username, role, department in [
        ("supervisor", "admin", ""),
        ("inspector", "reviewer", ""),
    ] + [(d.lower().replace(" ", ""), "crew", d) for d in depts]:
        password = env("STAFF_" + username.upper() + "_PASSWORD")
        if password:
            accounts.provision(username, role, password, department)
    with db.begin() as con:
        if env("SEED", "1") == "1" and not con.execute(select(cases)).first():
            seed(con)
    stop = Event()

    def tick():
        while not stop.wait(30):
            try:
                with lock, db.begin() as con:
                    monitor(con)
            except Exception:
                logging.exception("SLA scan failed")

    Thread(target=tick, daemon=True).start()
    yield
    stop.set()


app = FastAPI(lifespan=life)


from sqlalchemy import String, Float
from sqlalchemy.exc import IntegrityError

members = Table(
    "citizens",
    meta,
    Column("name", String(40), primary_key=True),
    Column("uid", String(32), nullable=False, unique=True),
    Column("salt", String(32), nullable=False),
    Column("digest", String(128), nullable=False),
    Column("session", String(64), unique=True),
    Column("expires", Float),
)
members.create(db, checkfirst=True)


def member(req):
    if not hasattr(req.state, "member"):
        token = req.cookies.get("member")
        req.state.member = None
        if token:
            with db.connect() as con:
                req.state.member = con.execute(
                    select(members.c.uid, members.c.name).where(
                        members.c.session == sign(token), members.c.expires > now()
                    )
                ).first()
    return req.state.member


@app.post("/api/citizen")
def citizen(
    req: Request,
    res: Response,
    action: str = Form(...),
    username: str = Form("", max_length=40),
    password: str = Form("", max_length=128),
):
    if action == "logout":
        with db.begin() as con:
            con.execute(
                members.update()
                .where(members.c.session == sign(req.cookies.get("member", "")))
                .values(session=None, expires=None)
            )
        res.delete_cookie("member")
        return True
    user(req)
    name = username.strip().lower()
    if action not in ("register", "login") or not re.fullmatch(
        r"[a-z0-9_-]{3,40}", name
    ):
        raise HTTPException(422, "Use 3–40 letters, numbers, underscores or hyphens.")
    if len(password.strip()) < 12:
        raise HTTPException(422, "Use at least 12 characters for your password.")
    ip = req.client.host if req.client else "unknown"
    token = secrets.token_urlsafe(32)
    with accounts.mutex:
        accounts.limit("citizen:" + ip)
        try:
            with db.begin() as con:
                row = con.execute(select(members).where(members.c.name == name)).first()
                salt = row.salt if row else secrets.token_hex(16)
                digest = accounts.digest(password, salt)
                if action == "register":
                    if row:
                        raise HTTPException(409, "Choose another username.")
                    con.execute(
                        members.insert().values(
                            name=name,
                            uid=secrets.token_hex(16),
                            salt=salt,
                            digest=digest,
                        )
                    )
                elif not row or not secrets.compare_digest(row.digest, digest):
                    raise HTTPException(403, "Incorrect username or password.")
                con.execute(
                    members.update()
                    .where(members.c.name == name)
                    .values(session=sign(token), expires=now() + 28800)
                )
        except IntegrityError:
            raise HTTPException(409, "Choose another username.")
    accounts.logout(req.cookies.get("staff"))
    res.delete_cookie("staff")
    res.set_cookie(
        "member",
        token,
        httponly=True,
        secure=secure(req),
        samesite="strict",
        max_age=28800,
    )
    return True


def user(req):
    if member(req):
        return member(req).uid
    uid = req.cookies.get("citizen", "")
    if not re.fullmatch("[a-f0-9]{32}", uid) or not secrets.compare_digest(
        sign(uid).encode(), req.cookies.get("sig", "").encode()
    ):
        raise HTTPException(401, "Refresh to restore your session")
    return uid


def actor(req):
    return accounts.identity(req.cookies.get("staff"), user(req))


def secure(req):
    return req.url.scheme == "https" or env("SECURE_COOKIES") == "1"


@app.middleware("http")
async def guard(req, call):
    if req.method == "POST" and req.headers.get("X-FixLoop") != "1":
        return Response(status_code=403)
    if req.method == "POST":
        length = req.headers.get("content-length", "")
        if (
            not length.isdecimal()
            or len(length) > 10
            or req.headers.get("transfer-encoding")
        ):
            return Response(status_code=411)
        if int(length) > 13 * 1024**2:
            return Response(status_code=413)
    res = await call(req)
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["X-Frame-Options"] = "DENY"
    res.headers["Cache-Control"] = "private, no-store"
    return res


@app.get("/api/health")
def health():
    with db.connect() as con:
        con.execute(select(cases.c.id).limit(1))
    return {"status": "ok", "release": env("RENDER_GIT_COMMIT", "local")}


@app.get("/api/config")
def config(req: Request, res: Response):
    try:
        user(req)
    except HTTPException:
        uid = secrets.token_hex(16)
        for k, v in [("citizen", uid), ("sig", sign(uid))]:
            res.set_cookie(
                k,
                v,
                httponly=True,
                samesite="strict",
                secure=secure(req),
                max_age=31536000,
            )
    return dict(
        demo=False,
        account=member(req).name if member(req) else "",
        signedStaff=accounts.identity(
            req.cookies.get("staff"), req.cookies.get("citizen")
        )["role"]
        != "citizen",
        seeded=env("SEED", "1") == "1",
        vision=bool(env("VISION_KEY")),
        cats=cats,
    )


@app.post("/api/access")
def access(
    req: Request,
    res: Response,
    username: str = Form("", max_length=48),
    password: str = Form("", max_length=128),
    logout: bool = Form(False),
):
    if logout:
        accounts.logout(req.cookies.get("staff"))
        res.delete_cookie("staff")
    else:
        if member(req):
            raise HTTPException(409, "Sign out before entering staff mode.")
        token = accounts.login(
            username, password, user(req), req.client.host if req.client else "unknown"
        )
        res.set_cookie(
            "staff",
            token,
            httponly=True,
            secure=secure(req),
            samesite="strict",
            max_age=28800,
        )
    return True


# Explicit searches only. One upstream request per second across this single worker.
place_lock = RLock()
place_cache = {}
last_lookup = -1.0


@app.get("/api/places")
def places(req: Request, q: str):
    global last_lookup
    user(req)
    query = " ".join(q.split())
    if not 3 <= len(query) <= 100:
        raise HTTPException(422, "Enter a locality and city.")
    key = query.casefold()
    with place_lock:
        if key in place_cache:
            return place_cache[key]
        if time.monotonic() - last_lookup < 1.1:
            raise HTTPException(429, "Wait a moment before searching again.")
        last_lookup = time.monotonic()
        try:
            reply = httpx.get(
                env("GEOCODER_URL") or "https://nominatim.openstreetmap.org/search",
                params={"q": query, "format": "jsonv2", "limit": 5},
                headers={
                    "User-Agent": "FixLoopCivicDemo/1.0 (+https://github.com/Arijai2007/FixLoop)"
                },
                timeout=5,
            )
            result = []
            for item in reply.raise_for_status().json()[:5]:
                lat, lng = float(item["lat"]), float(item["lon"])
                if -90 <= lat <= 90 and -180 <= lng <= 180:
                    result.append(
                        dict(label=str(item["display_name"])[:400], lat=lat, lng=lng)
                    )
        except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError):
            raise HTTPException(
                503, "Place search unavailable. Use GPS, coordinates or tap the map."
            )
        if len(place_cache) >= 256:
            place_cache.pop(next(iter(place_cache)))
        place_cache[key] = result
        return result


@app.get("/api/issues")
def issues(req: Request):
    uid = user(req)
    a = actor(req)
    staff = a["role"] != "citizen"
    with db.connect() as con:
        rows = (
            con.execute(select(cases.c.info).order_by(cases.c.id.desc()))
            .scalars()
            .all()
        )
    out = []
    for x in rows:
        if not accounts.allowed(a, x):
            continue
        x["sample"] = x["reports"][0]["owner"] == "sample"
        x["mine"] = any(r["owner"] == uid for r in x["reports"])
        if (
            not staff
            and not x["mine"]
            and any(r["owner"] != "sample" for r in x["reports"])
        ):
            continue
        x["confirmedByMe"] = uid in x.pop("confirmed", [])
        if not staff:
            x.pop("escalationNote", None)
            if x["sample"]:
                x["repairs"] = []
            x["reports"] = [r for r in x["reports"] if r["owner"] in (uid, "sample")]
            own = x["reports"][0]
            x.update(lat=own["lat"], lng=own["lng"], place=own["place"])
            for event in x["events"]:
                event.pop("actor", None)
                if event["agent"] in (
                    "Citizen",
                    "Reviewer",
                    "Intake",
                    "Verification",
                    "Inspection",
                ):
                    event["msg"] = (
                        event["msg"].split(" · ")[0]
                        if event["agent"] != "Reviewer"
                        else "Review recorded"
                    )
            for repair in x["repairs"]:
                repair["desc"] = "Repair evidence"
        for r in x["reports"]:
            r.pop("owner")
        for r in x["repairs"]:
            r.pop("by", None)
        out.append(x)
    return dict(
        account=member(req).name if member(req) else "",
        staff=staff,
        role=a["role"],
        department=a["department"],
        rows=out,
    )


@app.get("/api/media/{name}")
def media(name: str, req: Request):
    for x in issues(req)["rows"]:
        if any(r["file"] == name for r in x["reports"] + x["repairs"]):
            return Response(
                read(name),
                media_type=mimetypes.guess_type(name)[0],
                headers={"X-Content-Type-Options": "nosniff"},
            )
    raise HTTPException(404)


@app.post("/api/report")
def report(
    req: Request,
    desc: str = Form(min_length=5, max_length=800),
    place: str = Form(min_length=2, max_length=100),
    lat: float = Form(ge=-90, le=90),
    lng: float = Form(ge=-180, le=180),
    people: int = Form(ge=1, le=100000),
    hint: str = Form(),
    file: UploadFile | None = None,
):
    if actor(req)["role"] != "citizen":
        raise HTTPException(403, "Switch to citizen mode to report")
    desc, place = desc.strip(), place.strip()
    if len(desc) < 5 or len(place) < 2:
        raise HTTPException(422, "Add a description and location")
    if hint not in cats:
        raise HTTPException(422, "Choose category")
    r = dict(
        desc=desc,
        place=place,
        lat=lat,
        lng=lng,
        people=people,
        hint=hint,
        owner=user(req),
        file=store(file),
    )
    with lock, db.begin() as con:
        x = submit.invoke(dict(con=con, report=r))["x"]
        save(con, x)
        return x["id"]


@app.post("/api/action/{id}")
def action(
    id: int,
    req: Request,
    act: str = Form(),
    note: str = Form("", max_length=500),
    file: UploadFile | None = None,
):
    uid = user(req)
    with lock, db.begin() as con:
        x = con.execute(select(cases.c.info).where(cases.c.id == id)).scalar()
        if not x:
            raise HTTPException(404)
        if x["reports"][0]["owner"] == "sample":
            raise HTTPException(409, "Read-only example. Submit a fresh report.")
        a = actor(req)
        role = a["role"]
        note = note.strip()
        if not accounts.allowed(a, x):
            raise HTTPException(404)
        start = len(x["events"])
        state = x["status"]
        if act in ["Confirm", "Dispute"]:
            if (
                role != "citizen"
                or state != "Verified resolved"
                or not any(r["owner"] == uid for r in x["reports"])
            ):
                raise HTTPException(
                    403, "Only reporting citizens can respond after verification"
                )
            if act == "Confirm" and uid in x.get("confirmed", []):
                raise HTTPException(409, "Already confirmed")
            if act == "Dispute":
                reopen(x, "Citizen dispute")
            else:
                x["confirmed"] = list(set(x.get("confirmed", []) + [uid]))
                if set(x["confirmed"]) >= {r["owner"] for r in x["reports"]} - {
                    "sample"
                }:
                    x["status"] = "Closed"
                    x["closedAt"] = now()
            log(x, "Citizen", act + " · " + note)
        elif act == "Escalate":
            if role != "admin":
                raise HTTPException(403, "Supervisor required")
            if state not in ("Assigned", "Reopened", "In progress") or x.get(
                "escalated"
            ):
                raise HTTPException(
                    409, "Only active, unflagged repairs can be escalated."
                )
            if len(note) < 5:
                raise HTTPException(422, "Describe the reason for escalation.")
            x["escalated"] = True
            x["due"] = min(x["due"], now() + 7200)
            log(x, "Supervisor", "Escalated for urgent response")
            x["escalationNote"] = note
        elif (
            act == "Request inspection"
            and role == "admin"
            and state in ("Assigned", "Reopened", "In progress")
            and not x.get("inspection")
        ):
            x["inspection"] = True
            log(x, "Inspection", "Supervisor requested a root-cause inspection")
        elif act in ("Approve", "Reject") and role != "reviewer":
            raise HTTPException(403, "Reviewer required")
        elif act not in ("Approve", "Reject") and role != "crew":
            raise HTTPException(403, "Assigned department crew required")
        elif act == "Finish inspection" and x.get("inspection") and note:
            x["inspection"] = False
            log(x, "Inspection", "Inspection completed · " + note)
        elif act == "Start work" and state in ["Assigned", "Reopened"]:
            x["status"] = "In progress"
            log(x, "Crew", "Work started")
        elif (
            act == "Complete repair"
            and not x.get("inspection")
            and state == "In progress"
            and file
            and note.strip()
        ):
            x["repairs"].append(dict(file=store(file, True), desc=note, by=a["name"]))
            log(x, "Crew", "Repair submitted")
            review.invoke(dict(x=x))
        elif state == "Human review" and act in ("Approve", "Reject"):
            if not note:
                raise HTTPException(422, "Add your observations")
            if x["repairs"][-1].get("by") == a["name"]:
                raise HTTPException(403, "Independent reviewer required")
            if act == "Approve" and x.get("inspection"):
                raise HTTPException(409, "Reject for inspection before approval")
            if act == "Approve":
                x["status"] = "Verified resolved"
            else:
                reopen(x, "Evidence rejected")
            log(x, "Reviewer", act + " · " + note)
        else:
            raise HTTPException(409, "Refresh and check required evidence and remarks")
        if role != "citizen":
            for event in x["events"][start:]:
                event["actor"] = a["name"]
        save(con, x)
    return id


app.mount("/", StaticFiles(directory="dist", html=True))

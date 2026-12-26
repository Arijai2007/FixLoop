from engine import *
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
    return hmac.digest(secret.read_bytes(), v.encode(), "sha256").hex()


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


def user(req):
    uid = req.cookies.get("citizen", "")
    if not uid or not secrets.compare_digest(sign(uid), req.cookies.get("sig", "")):
        raise HTTPException(401, "Refresh to restore your session")
    return uid


def admin(req):
    return req.cookies.get("staff") == sign("staff:" + user(req))


@app.middleware("http")
async def guard(req, call):
    if req.method == "POST" and req.headers.get("X-FixLoop") != "1":
        return Response(status_code=403)
    res = await call(req)
    res.headers["Cache-Control"] = "private, no-store"
    return res


@app.get("/api/config")
def config(req: Request, res: Response):
    try:
        user(req)
    except HTTPException:
        uid = secrets.token_hex(16)
        for k, v in [("citizen", uid), ("sig", sign(uid))]:
            res.set_cookie(k, v, httponly=True, samesite="strict", max_age=31536000)
    return dict(
        maps=env("GOOGLE_MAPS_KEY", ""),
        demo=not env("ADMIN_PASSWORD"),
        vision=bool(env("VISION_KEY")),
        cats=cats,
    )


@app.post("/api/access")
def access(
    req: Request, res: Response, password: str = Form(""), logout: bool = Form(False)
):
    if logout:
        res.delete_cookie("staff")
    elif secrets.compare_digest(password.encode(), env("ADMIN_PASSWORD", "").encode()):
        res.set_cookie(
            "staff",
            sign("staff:" + user(req)),
            httponly=True,
            samesite="strict",
            max_age=28800,
        )
    else:
        raise HTTPException(403, "Incorrect password")
    return True


@app.get("/api/issues")
def issues(req: Request):
    uid = user(req)
    staff = admin(req)
    with db.connect() as con:
        rows = (
            con.execute(select(cases.c.info).order_by(cases.c.id.desc()))
            .scalars()
            .all()
        )
    out = []
    for x in rows:
        x["mine"] = any(r["owner"] == uid for r in x["reports"])
        if not staff and not x["mine"] and x["reports"][0]["owner"] != "sample":
            continue
        x["confirmedByMe"] = uid in x.pop("confirmed", [])
        if not staff:
            x["reports"] = [r for r in x["reports"] if r["owner"] in (uid, "sample")]
        for r in x["reports"]:
            r.pop("owner")
        out.append(x)
    return dict(staff=staff, rows=out)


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
        state = x["status"]
        if act in ["Confirm", "Dispute"]:
            if state != "Verified resolved" or not any(
                r["owner"] == uid for r in x["reports"]
            ):
                raise HTTPException(
                    403, "Only reporting citizens can respond after verification"
                )
            if act == "Dispute":
                reopen(x, "Citizen dispute")
            else:
                x["confirmed"] = list(set(x.get("confirmed", []) + [uid]))
                if set(x["confirmed"]) >= {r["owner"] for r in x["reports"]} - {
                    "sample"
                }:
                    x["status"] = "Closed"
            log(x, "Citizen", act + " · " + note)
        elif not admin(req):
            raise HTTPException(403, "Staff access required")
        elif act == "Start work" and state in ["Assigned", "Reopened"]:
            x["status"] = "In progress"
            log(x, "Crew", "Work started")
        elif (
            act == "Complete repair"
            and state == "In progress"
            and file
            and note.strip()
        ):
            x["repairs"].append(dict(file=store(file, True), desc=note))
            log(x, "Crew", "Repair submitted")
            review.invoke(dict(x=x))
        elif state == "Human review" and act in ("Approve", "Reject"):
            if act == "Approve":
                x["status"] = "Verified resolved"
            else:
                reopen(x, "Evidence rejected")
            log(x, "Reviewer", act + " · " + note)
        else:
            raise HTTPException(409, "Refresh and check required evidence and remarks")
        save(con, x)
    return id


app.mount("/", StaticFiles(directory="dist", html=True))

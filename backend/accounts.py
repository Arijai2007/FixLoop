"""Local staff directory for a single-instance FixLoop deployment."""

from pathlib import Path
import argparse, getpass, hashlib, secrets, json, re, os, time
from threading import RLock
from fastapi import HTTPException

directory = Path("data/accounts")
sessions = {}
attempts = {}
mutex = RLock()
roles = ("admin", "crew", "reviewer")


def record(name):
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,48}", name):
        return {}
    p = directory / name
    return json.loads(p.read_text()) if p.is_file() else {}


def digest(password, salt):
    return hashlib.scrypt(
        password.encode(),
        salt=bytes.fromhex(salt),
        n=2**15,
        r=8,
        p=3,
        maxmem=64 * 1024**2,
    ).hex()


def provision(name, role, password, department=""):
    if (
        not re.fullmatch(r"[a-zA-Z0-9_-]{1,48}", name)
        or role not in roles
        or len(password.strip()) < 12
        or len(password) > 128
        or (role == "crew" and not department)
    ):
        raise ValueError(
            "Choose a valid account, role and 12–128 character password. Crews require a department."
        )
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    salt = secrets.token_hex(16)
    temp = directory / ("." + salt)
    temp.write_text(
        json.dumps(
            dict(
                name=name,
                role=role,
                department=department,
                salt=salt,
                hash=digest(password, salt),
            )
        )
    )
    temp.chmod(0o600)
    os.replace(temp, directory / name)


def limit(ip):
    t = time.monotonic()
    for k in list(attempts):
        if t - attempts[k][0] > 60:
            del attempts[k]
    rate = attempts.setdefault(ip, [t, 0])
    if rate[1] >= 8:
        raise HTTPException(429, "Please wait a minute before trying again")
    rate[1] += 1
    return t


def login(name, password, uid, ip):
    with mutex:
        t = limit(ip)
        a = record(name)
        actual = digest(password, a.get("salt", "00" * 16))
        if not a or not secrets.compare_digest(actual, a["hash"]):
            raise HTTPException(403, "Invalid staff credentials")
        attempts.pop(ip, None)
        for k, v in list(sessions.items()):
            if v[0] <= t or v[1] == uid:
                sessions.pop(k)
        token = secrets.token_urlsafe(32)
        sessions[token] = (t + 28800, uid, name, a["salt"])
        return token


def logout(token):
    with mutex:
        sessions.pop(token, None)


def identity(token, uid):
    with mutex:
        entry = sessions.get(token)
        if entry and entry[0] > time.monotonic() and entry[1] == uid:
            a = record(entry[2])
            if a.get("salt") == entry[3]:
                return a
    return dict(role="citizen", name="", department="")


def allowed(a, x):
    return a["role"] != "crew" or x["team"].split(" · ")[0] == a["department"]


if __name__ == "__main__":
    from .engine import depts

    p = argparse.ArgumentParser()
    p.add_argument("name")
    p.add_argument("role", choices=roles + ("disable",))
    p.add_argument("--department", choices=depts, default="")
    args = p.parse_args()
    if args.role == "disable":
        if record(args.name):
            (directory / args.name).unlink()
    else:
        provision(
            args.name, args.role, getpass.getpass("New password: "), args.department
        )

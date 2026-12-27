import React, { useState as state, useEffect as effect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  LayoutDashboard,
  MapPinned,
  ClipboardList,
  Clock3,
  Activity,
  ChartColumn,
  Plus,
  ArrowUpRight,
  ChevronRight,
  X,
  Navigation,
  Bell,
  ShieldCheck,
  TriangleAlert,
  CheckCheck,
  Construction,
  Trash2,
  Lightbulb,
  Droplets,
  Waves,
  RefreshCw,
  Search,
  MapPin,
  MapPinCheck,
  Eye,
  EyeOff,
  UserRound,
  LockKeyhole,
  ArrowRight,
  Compass,
  Moon,
  Sun,
} from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";
import City from "./components/City";
try {
  const preference = localStorage.getItem("fixloop-theme");
  if (["light", "dark"].includes(preference))
    document.documentElement.dataset.theme = preference;
} catch {}
let config;
const offline = import.meta.env.VITE_OFFLINE === "true";
const sandbox = import.meta.env.VITE_SANDBOX === "true";
const media = (f) => (sandbox ? f : "/api/media/" + f);
const icons = [Construction, Trash2, Lightbulb, Droplets, Waves],
  colors = { High: "#e25649", Medium: "#ed9826", Low: "#228b85" };
const date = (s) =>
  new Date(s * 1000).toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
async function api(path, data) {
  if (sandbox) return (await import("./sandbox.js")).request(path, data);
  const res = await fetch(
    "/api/" + path,
    data
      ? { method: "POST", headers: { "X-FixLoop": "1" }, body: data }
      : { cache: "no-store" },
  );
  if (!res.ok) {
    let err = await res.json().catch(() => ({}));
    throw Error(
      typeof err.detail == "string"
        ? err.detail
        : "Check required fields and try again",
    );
  }
  return res.json();
}
const localPlaces = [
  ["Ghaziabad", 28.666, 77.425],
  ["Raj Nagar, Ghaziabad", 28.6751, 77.4421],
  ["Noida", 28.5355, 77.391],
  ["New Delhi", 28.6139, 77.209],
  ["Delhi", 28.6517, 77.2219],
  ["Mumbai", 19.076, 72.8777],
  ["Bengaluru", 12.9716, 77.5946],
  ["Bangalore", 12.9716, 77.5946],
  ["Kolkata", 22.5726, 88.3639],
  ["Chennai", 13.0827, 80.2707],
  ["Hyderabad", 17.385, 78.4867],
  ["Pune", 18.5204, 73.8567],
  ["Jaipur", 26.9124, 75.7873],
  ["Gurugram", 28.4595, 77.0266],
].map(([label, lat, lng]) => ({ label, lat, lng }));
const coords = (p) => p.map((v) => Number(v).toFixed(5)).join(", ");
function validPoint(p) {
  return (
    p?.length === 2 &&
    p.every(
      (v, i) =>
        String(v).trim() !== "" &&
        Number.isFinite(+v) &&
        Math.abs(+v) <= (i ? 180 : 90),
    )
  );
}
function issueName(x) {
  return x.cat === "Road damage" &&
    x.reports?.some((r) => /pothole/i.test(r.desc))
    ? "Pothole"
    : x.cat;
}
function Geo({ rows, onSelect, point, pick, focus, recenter }) {
  const ref = useRef(),
    instance = useRef(),
    actions = useRef(),
    [failed, fail] = state(false);
  actions.current = { onSelect, pick };
  effect(() => {
    if (offline) return;
    const map = L.map(ref.current, { scrollWheelZoom: false }).setView(
      [28.666, 77.425],
      12,
    );
    instance.current = map;
    let loaded = 0;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    })
      .on("tileload", () => {
        loaded++;
        fail(false);
      })
      .on("tileerror", () => {
        if (!loaded) fail(true);
      })
      .addTo(map);
    map.on("click", (e) =>
      actions.current.pick?.([e.latlng.lat, e.latlng.lng]),
    );
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      map.remove();
      instance.current = null;
    };
  }, []);
  const sites = JSON.stringify(
    rows.map((x) => [
      x.id,
      x.lat,
      x.lng,
      x.priority,
      x.place,
      issueName(x),
      x.status,
      x.sample,
    ]),
  );
  effect(() => {
    const map = instance.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    const labels = [];
    function arrange() {
      const occupied = [];
      const size = map.getSize();
      for (const { marker, node } of labels) {
        const p = map.latLngToContainerPoint(marker.getLatLng());
        const blocked =
          p.x < 60 ||
          p.x > size.x - 60 ||
          p.y < 38 ||
          p.y > size.y ||
          occupied.some(
            (pt) => Math.abs(pt.x - p.x) < 132 && Math.abs(pt.y - p.y) < 44,
          );
        const hidden =
          blocked && !marker.getElement().classList.contains("focusPin");
        node.classList.toggle("compact", hidden);
        if (!hidden) occupied.push(p);
      }
    }
    if (point && pick) {
      const pin = L.marker(point, {
        title: "Selected location",
        alt: "Selected location",
        draggable: true,
        icon: L.divIcon({ className: "targetPin", iconSize: [26, 26] }),
      }).addTo(layer);
      pin.on("dragend", () => {
        const p = pin.getLatLng();
        actions.current.pick([p.lat, p.lng]);
      });
    } else if (!pick) {
      for (const x of rows) {
        const title =
          issueName(x) +
          " · FL-" +
          x.id +
          " · " +
          x.place +
          (x.sample ? " · Sample" : "");
        const node = document.createElement("span");
        node.textContent = issueName(x) + " · " + x.id;
        node.style.borderColor = active(x) ? colors[x.priority] : "#64748b";
        const marker = L.marker([x.lat, x.lng], {
          title,
          alt: title,
          zIndexOffset: x.id === focus ? 1000 : 0,
          icon: L.divIcon({
            className: x.id === focus ? "casePin focusPin" : "casePin",
            html: node,
            iconSize: [16, 16],
          }),
        }).addTo(layer);
        marker.getElement().style.backgroundColor = node.style.borderColor;
        marker.getElement().setAttribute("aria-label", title);
        marker.on("click", () => actions.current.onSelect(x.id));
        if (x.id === focus) labels.unshift({ marker, node });
        else labels.push({ marker, node });
      }
      if (point && !focus)
        L.circleMarker(point, {
          radius: 7,
          color: "#fff",
          weight: 3,
          fillColor: "#1361dc",
          fillOpacity: 1,
          interactive: false,
        }).addTo(layer);
    }
    map.on("moveend resize", arrange);
    arrange();
    return () => {
      map.off("moveend resize", arrange);
      layer.remove();
    };
  }, [sites, JSON.stringify(point), focus, !!pick]);
  effect(() => {
    const map = instance.current;
    if (!map) return;
    if (point) map.setView(point, focus ? 18 : 16, { animate: false });
    else if (rows.length)
      map.fitBounds(
        rows.map((x) => [x.lat, x.lng]),
        { padding: [50, 50], maxZoom: 15, animate: false },
      );
    else map.setView([28.666, 77.425], 12);
  }, [JSON.stringify(point), focus, point ? "" : sites, recenter]);
  return (
    <>
      {!offline && <div ref={ref} className="geo" />}
      {(failed || offline) && (
        <div className="p-3 text-sm" role="status">
          Map background unavailable.{" "}
          {pick
            ? "Check the coordinates below."
            : "Use the issue list to locate a report."}
        </div>
      )}
      {offline && pick && (
        <button type="button" onClick={() => pick([28.6751, 77.4421])}>
          Use sample location · Raj Nagar
        </button>
      )}
    </>
  );
}
function LocationPicker({ initial, apply, rows = [] }) {
  const [place, name] = state(initial?.label || ""),
    [values, setValues] = state(
      initial ? [initial.lat, initial.lng] : ["", ""],
    ),
    [results, setResults] = state([]),
    [msg, status] = state(""),
    [busy, working] = state(false);
  const point = validPoint(values) ? values.map(Number) : null;
  const serial = useRef(0);
  function choose(p, label) {
    serial.current++;
    working(false);
    status("");
    setResults([]);
    setValues(p.map((v) => Number(v).toFixed(6)));
    if (label) name(label);
  }
  async function find() {
    const q = place.trim();
    if (!q) return status("Enter a locality and city first.");
    const local = localPlaces.find(
      (x) => x.label.toLowerCase() === q.toLowerCase(),
    );
    if (local) {
      choose([local.lat, local.lng], local.label);
      return;
    }
    const id = ++serial.current;
    working(true);
    status("");
    setResults([]);
    try {
      const matches = sandbox
        ? localPlaces.filter((x) =>
            x.label.toLowerCase().includes(q.toLowerCase()),
          )
        : await api("places?q=" + encodeURIComponent(q));
      if (id !== serial.current) return;
      setResults(matches);
      status(
        matches.length
          ? "Choose a result to move the pin."
          : "No place found. Add the city or use the map.",
      );
    } catch (e) {
      if (id === serial.current) status(e.message);
    } finally {
      if (id === serial.current) working(false);
    }
  }
  function gps() {
    if (!navigator.geolocation)
      return status("GPS unavailable. Tap the map instead.");
    const id = ++serial.current;
    status("Finding your position…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (id === serial.current)
          choose([p.coords.latitude, p.coords.longitude], "GPS location");
      },
      () => {
        if (id === serial.current)
          status("GPS unavailable. Choose a place or enter coordinates.");
      },
      { timeout: 9000 },
    );
  }
  const nearby = point
    ? rows.filter(
        (x) =>
          !x.sample &&
          active(x) &&
          111195 *
            Math.hypot(
              x.lat - point[0],
              (x.lng - point[1]) * Math.cos((point[0] * Math.PI) / 180),
            ) <
            100,
      )
    : [];
  return (
    <div className="locator">
      <label>
        {apply ? "Search a city or neighbourhood" : "Street or locality"}
        <input
          required
          name="place"
          aria-label="Street or locality"
          maxLength="100"
          minLength="2"
          placeholder="e.g. Indiranagar, Bengaluru"
          value={place}
          onChange={(e) => {
            serial.current++;
            working(false);
            status("");
            setResults([]);
            name(e.target.value);
            if (!offline) setValues(["", ""]);
          }}
          onKeyDown={(e) => {
            if (!offline && e.key === "Enter") {
              e.preventDefault();
              find();
            }
          }}
        />
      </label>
      {!offline && (
        <>
          <div className="locActions">
            <button type="button" disabled={busy} onClick={find}>
              <Search />
              {busy ? "Searching…" : "Find on map"}
            </button>
            <button type="button" onClick={gps}>
              <Navigation /> Use GPS
            </button>
          </div>
          <small>
            {sandbox
              ? "Demo search covers selected cities."
              : "Search uses OpenStreetMap. Enter public places only."}
          </small>
        </>
      )}
      {msg && <p role="status">{msg}</p>}
      {results.map((x, i) => (
        <button
          type="button"
          className="placeResult"
          key={i}
          onClick={() => choose([x.lat, x.lng], shortPlace(x.label))}
        >
          <span>
            {x.label}
            <small>{coords([x.lat, x.lng])}</small>
          </span>
        </button>
      ))}
      <Geo
        rows={[]}
        point={point}
        pick={(p) => choose(p, place || "Pinned location")}
      />
      <small>
        {offline
          ? "Use coordinates or the example pin."
          : "Tap the map or drag the pin to refine the location. Check the pin before continuing."}
      </small>
      <div className="grid grid-cols-2 gap-2">
        {["lat", "lng"].map((k, i) => (
          <label key={k}>
            {i ? "Longitude" : "Latitude"}
            <input
              required
              type="number"
              name={k}
              min={i ? -180 : -90}
              max={i ? 180 : 90}
              step="any"
              value={values[i]}
              onChange={(e) => {
                const v = [...values];
                v[i] = e.target.value;
                serial.current++;
                working(false);
                setValues(v);
                status("");
                if (!place) name("Pinned location");
              }}
            />
          </label>
        ))}
      </div>
      {nearby.length > 0 && (
        <p className="nearby">
          {nearby.length} active case(s) within 100 m ·{" "}
          {nearby
            .slice(0, 3)
            .map((x) => issueName(x) + " FL-" + x.id)
            .join(", ")}
          . Similar reports may be linked.
        </p>
      )}
      {apply && (
        <button
          className="primary"
          disabled={!point || busy}
          onClick={() =>
            apply({
              label: place.trim() || coords(point),
              lat: point[0],
              lng: point[1],
            })
          }
        >
          Show this location
        </button>
      )}
    </div>
  );
}
import Dashboard from "./components/Dashboard";
import { active, overdue, shortPlace } from "./metrics";
function Brand() {
  return (
    <div className="brand">
      <MapPinCheck />
      <div>
        Fix<span>Loop</span>
        <small>Civic intelligence</small>
      </div>
    </div>
  );
}
function Theme({ defaultDark = false }) {
  const [dark, toggle] = state(
    () =>
      (document.documentElement.dataset.theme ??
        (defaultDark ? "dark" : "light")) === "dark",
  );
  return (
    <button
      type="button"
      className="theme"
      aria-label="Dark mode"
      aria-pressed={dark}
      title="Toggle colour theme"
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        toggle(!dark);
        try {
          localStorage.setItem("fixloop-theme", next);
        } catch {}
      }}
    >
      {dark ? <Sun /> : <Moon />}
      <span>{dark ? "Light" : "Dark"}</span>
    </button>
  );
}
function Login({ enter }) {
  const [reveal, visible] = state(false);
  const [mode, change] = state("login"),
    [err, error] = state(""),
    [busy, wait] = state(false);
  const staff = mode === "staff",
    register = mode === "register";
  async function submit(e) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    body.set("action", mode);
    wait(true);
    error("");
    try {
      await api(staff ? "access" : "citizen", body);
      config = await api("config");
      if (!(staff ? config.signedStaff : config.account))
        throw Error("Allow cookies to sign in.");
      enter(false);
    } catch (ex) {
      error(ex.message);
      wait(false);
    }
  }
  return (
    <div className="entry">
      <City />
      <div className="mast">
        <Brand />
        <Theme defaultDark />
      </div>
      <div className="credentials">
        <div className="welcome">
          <h1 className={register ? "registrationTitle" : undefined}>
            {staff ? (
              <>
                Staff <span>sign in</span>
              </>
            ) : register ? (
              <>
                Create a <span>citizen account</span>
              </>
            ) : (
              <>
                Welcome <span>back</span>
              </>
            )}
          </h1>
          <p>
            {staff
              ? "Use your assigned staff credentials."
              : register
                ? "Track reports and check repairs across devices."
                : "Sign in to track and manage civic issues."}
          </p>
        </div>
        <div className="switcher">
          {[
            ["login", "Citizen"],
            ["staff", "Staff"],
          ].map(([v, t]) => (
            <button
              key={v}
              disabled={busy}
              aria-pressed={staff === (v === "staff")}
              onClick={() => {
                visible(false);
                change(v);
                error("");
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <form onSubmit={submit} key={mode}>
          <div>
            <label htmlFor="login-id">Username</label>
            <div className="authField">
              <UserRound />
              <input
                id="login-id"
                name="username"
                autoComplete="username"
                required
                minLength={staff ? 1 : 3}
                maxLength={staff ? 48 : 40}
                placeholder={staff ? "Staff username" : "Citizen username"}
              />
            </div>
          </div>
          <div>
            <label htmlFor="login-password">
              Password <span>Min. 12 characters</span>
            </label>
            <div className="authField">
              <LockKeyhole />
              <input
                id="login-password"
                name="password"
                type={reveal ? "text" : "password"}
                required
                autoComplete={register ? "new-password" : "current-password"}
                minLength={12}
                maxLength={128}
                placeholder="Enter your password"
              />
              <button
                type="button"
                aria-label={reveal ? "Hide password" : "Show password"}
                onClick={() => visible(!reveal)}
              >
                {reveal ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </div>
          {err && (
            <p role="alert" className="red">
              {err}
            </p>
          )}
          <button className="primary justify-center" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
            {!busy && <ArrowRight />}
          </button>
        </form>
        {!staff && (
          <div className="signup">
            <span>{register ? "Already registered?" : "New to FixLoop?"}</span>
            <button
              disabled={busy}
              onClick={() => {
                error("");
                visible(false);
                change(register ? "login" : "register");
              }}
            >
              {register ? "Sign in" : "Create a citizen account"}
            </button>
          </div>
        )}
        <button className="guest" disabled={busy} onClick={() => enter(true)}>
          <Compass />
          Continue as guest
        </button>
        <small className="privacy">
          <ShieldCheck />{" "}
          {staff
            ? "Staff permissions depend on your assigned role."
            : register
              ? "Use a unique test password. Demo accounts may reset."
              : "Guest reports are linked to this browser’s cookie."}
        </small>
      </div>
      <div className="mapCaption">
        <span>
          See it. Report it. <b>See it fixed.</b>
        </span>
        <small>Prototype · Simulated dispatch · Use fictional details</small>
      </div>
    </div>
  );
}
function Portal() {
  const [inside, setInside] = state(
    () =>
      sandbox ||
      config.account ||
      config.signedStaff ||
      sessionStorage.getItem("guest") === "yes",
  );
  function enter(guest) {
    if (guest) sessionStorage.setItem("guest", "yes");
    else sessionStorage.removeItem("guest");
    setInside(true);
  }
  function leave() {
    sessionStorage.removeItem("guest");
    setInside(false);
  }
  return inside ? <App leave={leave} /> : <Login enter={enter} />;
}
function App({ leave }) {
  const [data, set] = state({ rows: [] }),
    [page, go] = state("Overview"),
    [modal, open] = state(null),
    [query, search] = state(""),
    [busy, wait] = state(false),
    [err, error] = state(""),
    [area, locate] = state(null),
    [revision, reframe] = state(0),
    [focus, focusOn] = state(null),
    [mapFilter, filterMap] = state("All"),
    [filter, choose] = state("All");
  const { rows: allRows, staff, role = "citizen" } = data;
  const [samples, toggle] = state(true);
  const rows = samples ? allRows : allRows.filter((x) => !x.sample);
  const lateNow = (x) => overdue(x, Date.now() / 1000);
  effect(() => {
    if (!modal) return;
    const prior = document.activeElement;
    const d = document.querySelector(".shade .drawer");
    d?.querySelector("button")?.focus();
    function key(e) {
      if (e.key === "Escape" && !inFlight.current) show(null);
    }
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      prior?.focus();
    };
  }, [modal]);
  const inFlight = useRef(false);
  const generation = useRef(0);
  effect(() => {
    const version = import.meta.env.FIXLOOP_RELEASE;
    if (!version || offline || modal || busy) return;
    let cancelled = false;
    async function check() {
      if (document.hidden) return;
      try {
        const info = await fetch("/release.json", { cache: "no-store" }).then(
          (r) => r.json(),
        );
        if (
          !cancelled &&
          info.release &&
          info.release !== version &&
          !document.querySelector('form, [role="dialog"]')
        )
          window.location.reload();
      } catch {
        /* Keep the open screen usable during a temporary outage. */
      }
    }
    const timer = setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [modal, busy]);
  const [refreshing, spin] = state(false),
    [notice, notify] = state(""),
    [syncError, fail] = state("");
  const manual = useRef(false);
  const reload = async (clicked = false) => {
    if (manual.current && !inFlight.current) return;
    const n = ++generation.current;
    if (clicked) {
      manual.current = true;
      spin(true);
      notify("");
      error("");
    }
    try {
      if (clicked) {
        const fresh = await api("config");
        if (
          !sandbox &&
          (fresh.account !== config.account ||
            fresh.signedStaff !== config.signedStaff)
        ) {
          window.location.reload();
          return;
        }
        config = fresh;
      }
      const result = await api("issues");
      if (generation.current !== n) return;
      if (
        !sandbox &&
        ((config.account || "") !== (result.account || "") ||
          !!config.signedStaff !== result.staff)
      ) {
        window.location.reload();
        return;
      }
      set(result);
      fail("");
      if (clicked)
        notify(
          "Refreshed at " +
            new Date().toLocaleTimeString("en-IN") +
            " · " +
            result.rows.length +
            " issues available",
        );
    } catch (e) {
      if (generation.current === n) {
        set({ rows: [] });
        notify("");
        fail("Could not refresh. " + e.message);
      }
    } finally {
      if (clicked) {
        manual.current = false;
        spin(false);
      }
    }
  };
  effect(() => {
    reload();
    let t = setInterval(() => {
      if (!inFlight.current) reload();
    }, 12000);
    return () => clearInterval(t);
  }, []);
  async function accountAction() {
    if (sandbox) {
      show("access");
      return;
    }
    if (!config.signedStaff && !config.account) {
      leave();
      return;
    }
    wait(true);
    try {
      const body = new FormData();
      body.set(
        config.signedStaff ? "logout" : "action",
        config.signedStaff ? "true" : "logout",
      );
      await api(config.signedStaff ? "access" : "citizen", body);
      sessionStorage.removeItem("guest");
      location.reload();
    } catch (e) {
      error(e.message);
      wait(false);
    }
  }
  function show(x) {
    error("");
    open(x);
  }
  function nav(n) {
    notify("");
    search("");
    choose("All");
    go(n);
    show(null);
  }
  const selected = rows.find((x) => x.id === modal);
  const pending = rows.filter(active),
    late = pending.filter(lateNow);
  const views = {
    Overview: LayoutDashboard,
    ...(role === "admin" ? { "Admin queue": ShieldCheck } : {}),
    "Issue map": MapPinned,
    "Work orders": ClipboardList,
    "SLA monitor": Clock3,
    Analytics: ChartColumn,
    "Activity log": Activity,
    "My reports": Layers,
  };
  const list = (
    page === "My reports"
      ? rows.filter((x) => x.mine)
      : page === "SLA monitor"
        ? pending.slice().sort((a, b) => a.due - b.due)
        : rows
  ).filter(
    (x) =>
      (filter === "All" || x.priority === filter) &&
      [x.cat, x.id, x.place, x.team, x.status, x.reports[0].desc]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const events = rows
    .flatMap((x) => x.events.map((e) => ({ ...e, id: x.id })))
    .sort((a, b) => b.at - a.at);
  async function send(e, path) {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    wait(true);
    error("");
    const body = new FormData(e.target);
    if (e.nativeEvent.submitter?.value)
      body.set("act", e.nativeEvent.submitter.value);
    if (!body.get("file")?.size) body.delete("file");
    try {
      let id = await api(path, body);
      if (path === "report" && !offline) {
        locate({
          label: body.get("place"),
          lat: Number(body.get("lat")),
          lng: Number(body.get("lng")),
        });
        focusOn(id);
        window.scrollTo(0, 0);
        reframe((v) => v + 1);
        filterMap("All");
        nav("Issue map");
        notify("Report saved · FL-" + id + " · Select the pin for details.");
      } else show(id === true ? null : id);
      if (id === true) {
        set({ rows: [] });
        nav("Overview");
      }
      await reload();
    } catch (e) {
      error(e.message);
    } finally {
      inFlight.current = false;
      wait(false);
    }
  }
  function logs(events) {
    return events.map((e, i) => (
      <button className="event" key={i} onClick={() => show(e.id)}>
        <span>
          <b>{e.agent}</b>
          {e.actor && " · " + e.actor} · FL-{e.id} <small>{date(e.at)}</small>
          <p>{e.msg}</p>
        </span>
      </button>
    ));
  }
  function table(items) {
    return (
      <article>
        <div className="line">
          <h2>
            {page === "Overview" ? "Recent issues" : items.length + " issues"}
          </h2>
          {page === "Overview" ? (
            <button onClick={() => nav("Work orders")}>View all</button>
          ) : (
            <select value={filter} onChange={(e) => choose(e.target.value)}>
              {["All", "High", "Medium", "Low"].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          )}
        </div>
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                {[
                  "Issue",
                  "Priority",
                  "Status",
                  "Assigned team",
                  "SLA deadline",
                  "",
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((x) => {
                let Icon = icons[config.cats.indexOf(x.cat)];
                return (
                  <tr key={x.id} onClick={() => show(x.id)}>
                    <td>
                      <button>
                        <i>
                          <Icon />
                        </i>
                        <span>
                          {x.cat}
                          <small>
                            FL-{x.id} · {x.place}
                            {x.sample ? " · Sample" : ""}
                          </small>
                        </span>
                      </button>
                    </td>
                    <td>
                      <strong style={{ color: colors[x.priority] }}>
                        ● {x.priority}
                      </strong>
                    </td>
                    <td>
                      <em>{x.status}</em>
                    </td>
                    <td>{x.team}</td>
                    <td className={lateNow(x) ? "red" : ""}>
                      {active(x) ? date(x.due) : "Completed"}
                    </td>
                    <td></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!items.length && <p className="p-6">No matching issues.</p>}
      </article>
    );
  }
  function zoom(x) {
    locate({ label: x.place, lat: x.lat, lng: x.lng });
    focusOn(x.id);
    reframe((v) => v + 1);
    notify("");
    filterMap("All");
    nav("Issue map");
    window.scrollTo(0, 0);
  }
  function map() {
    const expanded = page === "Issue map";
    const visible = rows.filter(
      (x) => mapFilter === "All" || x.cat === mapFilter,
    );
    const current = visible.find((x) => x.id === focus);
    const center = current
      ? [current.lat, current.lng]
      : area
        ? [area.lat, area.lng]
        : null;
    return (
      <article className="overflow-hidden">
        <div className="line">
          <h2>Live issue map</h2>
          <button
            onClick={() => nav(page === "Overview" ? "Issue map" : "Overview")}
          >
            {page === "Overview" ? "Expand" : "Overview"}
          </button>
        </div>
        <div className="mapBar">
          <button
            onClick={() => show("Change location")}
            aria-label="Choose map centre"
          >
            <MapPin />
            {area?.label ? shortPlace(area.label) : "Change location"}
          </button>
          <select
            aria-label="Map category"
            value={mapFilter}
            onChange={(e) => {
              filterMap(e.target.value);
              focusOn(null);
            }}
          >
            {["All", ...config.cats].map((c) => (
              <option key={c} value={c}>
                {c === "All" ? "All categories" : c}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              focusOn(null);
              locate(null);
              reframe((v) => v + 1);
              notify("");
              filterMap("All");
            }}
          >
            Fit all
          </button>
        </div>
        <Geo
          rows={visible}
          point={center}
          focus={current?.id}
          recenter={revision}
          onSelect={show}
        />
        {current && (
          <button className="pinReceipt" onClick={() => show(current.id)}>
            <MapPin />
            FL-{current.id} · {issueName(current)} · {current.place} ·{" "}
            {coords(center)} <ChevronRight />
          </button>
        )}
        <div className="flex flex-wrap gap-3 px-5 py-3 text-sm">
          {Object.entries({ ...colors, Completed: "#64748b" }).map(([n, c]) => (
            <span key={n}>
              <b style={{ color: c }}>●</b> {n}
            </span>
          ))}
        </div>
        {expanded && (
          <div className="caseList">
            {!visible.length && (
              <p className="p-5">No visible issues in this category.</p>
            )}
            {visible.map((x) => (
              <div key={x.id} className="mapRow">
                <button onClick={() => zoom(x)}>
                  <MapPin />
                  <span>
                    {issueName(x)} · {x.place}
                    <small>
                      FL-{x.id} {x.sample ? "· Sample" : ""} ·{" "}
                      {coords([x.lat, x.lng])}
                    </small>
                  </span>
                </button>
                <button onClick={() => show(x.id)}>
                  Details <ChevronRight />
                </button>
              </div>
            ))}
          </div>
        )}
      </article>
    );
  }
  return (
    <>
      <aside>
        <Brand />
        <nav>
          {Object.entries(views).map(([n, Icon]) => (
            <button
              key={n}
              className={page === n ? "on" : ""}
              onClick={() => nav(n)}
            >
              <Icon />
              {n}
            </button>
          ))}
        </nav>
        <button
          className="account"
          disabled={busy || refreshing}
          onClick={accountAction}
        >
          <ShieldCheck />
          {sandbox
            ? staff
              ? "Exit staff mode"
              : "Staff access"
            : config.signedStaff || config.account
              ? "Sign out"
              : "Sign in"}
        </button>
      </aside>
      <main className={page === "Issue map" ? "big" : ""}>
        <header>
          <span className="where">
            <button
              onClick={() => show("Change location")}
              title="Change location"
              aria-label="Change location"
            >
              <MapPin />
              {area?.label ? shortPlace(area.label) : "Change location"}{" "}
              <ChevronRight />
            </button>{" "}
            /{" "}
            {staff
              ? role.toUpperCase() + " " + (data.department || "")
              : config.account
                ? "Citizen · " + config.account
                : "Citizen portal"}
          </span>
          <div className="flex gap-4">
            <Theme />
            <button
              title="Refresh"
              aria-label="Refresh"
              disabled={busy || refreshing}
              onClick={() => reload(true)}
            >
              <RefreshCw className={refreshing ? "animate-spin" : ""} />
            </button>
            <button title="Notifications" onClick={() => show("Inbox")}>
              <Bell />
            </button>
            <button
              className="rules"
              onClick={() => show("How reports are assessed")}
            >
              {config.vision ? "Vision enabled" : "Local rules"}{" "}
              <ChevronRight />
            </button>
          </div>
        </header>
        <section>
          <div role="status" className="sync">
            {refreshing ? "Refreshing reports…" : syncError || notice}
          </div>
          <div className="flex items-center justify-between gap-2">
            <h1>
              {page === "Overview"
                ? staff
                  ? "Operations center"
                  : "Civic overview"
                : page}
            </h1>
            {!staff && (
              <button
                className="primary"
                onClick={() => show("Report an issue")}
              >
                <Plus />
                Report an issue
              </button>
            )}
          </div>
          {
            <p className="demoLine">
              {sandbox
                ? "Simulation · Local rules and roles · No municipal dispatch · Fictional data only"
                : "Demo · Simulated dispatch and deadlines. Use fictional details. Data may reset."}
            </p>
          }
          {allRows.some((x) => x.sample) && (
            <button aria-pressed={samples} onClick={() => toggle(!samples)}>
              {samples ? "Hide sample cases" : "Show sample cases"}
            </button>
          )}
          {err && !modal && <p className="red">{err}</p>}
          {page === "Overview" && (
            <div className="counts grid grid-cols-2 lg:grid-cols-4">
              {[
                ["Total issues", rows.length, Layers, "#3165ec"],
                ["Active cases", pending.length, Activity, "#8054d2"],
                ["Overdue now", late.length, TriangleAlert, "#dc5635"],
                [
                  "Verified or closed",
                  rows.length - pending.length,
                  CheckCheck,
                  "#098676",
                ],
              ].map(([n, num, I, c]) => (
                <article key={n} className="stat">
                  <div>
                    {n}
                    <h1>{num}</h1>
                  </div>
                  <i style={{ background: c + "13", color: c }}>
                    <I />
                  </i>
                </article>
              ))}
            </div>
          )}
          {page === "Overview" && pending.length > 0 && (
            <article className="p-5 attention">
              <h2>Needs attention</h2>
              {pending
                .slice()
                .sort(
                  (a, b) =>
                    Number(!!b.inspection) - Number(!!a.inspection) ||
                    Number(b.repeat || false) - Number(a.repeat || false) ||
                    a.due - b.due,
                )
                .slice(0, 3)
                .map((x) => (
                  <button
                    className="event"
                    key={x.id}
                    onClick={() => show(x.id)}
                  >
                    FL-{x.id} · {x.place}
                    {x.sample ? " · Sample" : ""} ·{" "}
                    {x.inspection
                      ? "Inspection due"
                      : x.repeat
                        ? "Repeat within 30 days"
                        : x.status === "Human review"
                          ? "Review evidence"
                          : lateNow(x)
                            ? "Overdue"
                            : "Due " + date(x.due)}
                  </button>
                ))}
            </article>
          )}
          {page === "Overview" ? (
            <>
              <div className="grid lg:grid-cols-[1.65fr_1fr] gap-5">
                {map()}
                <article>
                  <div className="line">
                    <h2>Agent activity</h2>
                    <button onClick={() => nav("Activity log")}>
                      View log
                    </button>
                  </div>
                  {logs(events.slice(0, 4))}
                </article>
              </div>
              {table(rows.slice(0, 6))}
            </>
          ) : page === "Issue map" ? (
            map()
          ) : page === "Admin queue" && role === "admin" ? (
            <article>
              <div className="line">
                <h2>Supervisor review</h2>
                <span>{pending.filter((x) => !x.sample).length} open</span>
              </div>
              <p className="px-5 pb-4">
                Select a live case to request inspection or shorten its
                deadline. Sample cases are excluded.
              </p>
              {!pending.some((x) => !x.sample) && (
                <p className="p-5">No live repairs waiting.</p>
              )}
              {pending
                .filter((x) => !x.sample)
                .sort((a, b) => a.due - b.due)
                .map((x) => (
                  <button
                    className="event"
                    key={x.id}
                    onClick={() => show(x.id)}
                  >
                    FL-{x.id} · {issueName(x)} · {x.place} ·{" "}
                    {x.inspection
                      ? "Inspection due"
                      : x.escalated
                        ? "Escalated"
                        : x.status}{" "}
                    · {date(x.due)}
                  </button>
                ))}
            </article>
          ) : page === "Activity log" ? (
            <article>{logs(events)}</article>
          ) : page === "Analytics" ? (
            <Dashboard rows={rows} cats={config.cats} show={show} />
          ) : (
            <>
              <label className="flex gap-3 items-center">
                <Search />
                <input
                  placeholder="Search ID, location, department or status"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {table(list)}
            </>
          )}
        </section>
      </main>
      {modal && (
        <div className="shade" onClick={() => !busy && show(null)}>
          <article
            role="dialog"
            aria-label="FixLoop details"
            className="drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="line">
              <h2>{selected ? "FL-" + modal + " · " + selected.cat : modal}</h2>
              <button
                aria-label="Close dialog"
                disabled={busy}
                onClick={() => show(null)}
              >
                <X />
              </button>
            </div>
            <div className="p-5">
              {modal === "Change location" ? (
                <LocationPicker
                  initial={area}
                  apply={(p) => {
                    locate(p);
                    reframe((v) => v + 1);
                    focusOn(null);
                    nav("Issue map");
                    notify("Map centred on " + p.label);
                    window.scrollTo(0, 0);
                  }}
                />
              ) : modal === "How reports are assessed" ? (
                <div className="grid gap-3">
                  <h3>
                    <b>{config.vision ? "Vision assistance" : "Local rules"}</b>
                  </h3>
                  <p>
                    {config.vision
                      ? "A vision model can assist with images. Local checks are available if the model fails."
                      : "Image AI is off. The description and selected category guide routing. A reviewer must check uncertain repairs."}
                  </p>
                  <p>
                    <b>Duplicate reports</b>
                    <br />
                    Similar reports in the same category within 45 metres can
                    share one work order.
                  </p>
                  <p>
                    <b>Priority</b>
                    <br />
                    Category, hazards, impact and recent repeat issues influence
                    the score. Higher risk shortens the initial deadline.
                  </p>
                  <ul>
                    <li>High · 55–100 points · 6 hours</li>
                    <li>Medium · 30–54 points · 24 hours</li>
                    <li>Low · 0–29 points · 72 hours</li>
                  </ul>
                  <small>
                    These are prototype targets. No city department receives
                    these reports.
                  </small>
                </div>
              ) : modal === "Inbox" ? (
                logs(events)
              ) : modal === "access" ? (
                <form onSubmit={(e) => send(e, "access")}>
                  {staff ? (
                    <input type="hidden" name="logout" value="true" />
                  ) : sandbox ? (
                    <label>
                      Simulate a role
                      <select name="role">
                        <option value="crew">Repair crew</option>
                        <option value="reviewer">Independent reviewer</option>
                        <option value="admin">Operations admin</option>
                      </select>
                    </label>
                  ) : (
                    <>
                      <input
                        required
                        name="username"
                        autoComplete="username"
                        placeholder="Staff username"
                      />
                      <input
                        required
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        placeholder="Staff password"
                      />
                    </>
                  )}
                  <button className="primary">
                    {staff
                      ? "Return to citizen view"
                      : "Enter operations center"}
                  </button>
                </form>
              ) : selected ? (
                <Detail {...{ selected, role, send, logs, show, zoom }} />
              ) : modal !== "Report an issue" ? (
                <p>Case unavailable. Refresh or check your role.</p>
              ) : (
                <form onSubmit={(e) => send(e, "report")}>
                  <label>
                    Describe the issue
                    <textarea
                      required
                      minLength="5"
                      maxLength="800"
                      name="desc"
                      onChange={(e) => {
                        const f = e.target.form.elements.hint;
                        if (!f.dataset.manual) {
                          const i = [
                            /pothole|crater|road damage/i,
                            /garbage|rubbish|trash/i,
                            /street ?light|lamp/i,
                            /leak|burst pipe/i,
                            /drain|sewer/i,
                          ].findIndex((r) => r.test(e.target.value));
                          f.value = config.cats[i] || "";
                        }
                      }}
                      placeholder="What happened? Include nearby landmarks."
                    />
                  </label>
                  <label>
                    Issue category
                    <select
                      required
                      name="hint"
                      onChange={(e) => (e.target.dataset.manual = "yes")}
                      defaultValue=""
                    >
                      <option value="" disabled>
                        Choose category
                      </option>
                      {config.cats.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Photo or MP4 · up to 12 MB
                    <input
                      type="file"
                      name="file"
                      accept="image/png,image/jpeg,image/webp,video/mp4"
                    />
                  </label>
                  <label>
                    People affected (estimate)
                    <input
                      type="number"
                      name="people"
                      max="100000"
                      min="1"
                      defaultValue="1"
                      required
                    />
                  </label>
                  <LocationPicker initial={area} rows={rows} />
                  <p>
                    {config.vision
                      ? "Evidence and description will go to Gemini for review. "
                      : ""}
                    Avoid faces and personal details. Keep this browser session
                    to track your report.
                  </p>
                  <button className="primary">Submit report</button>
                </form>
              )}
            </div>
            {(busy || err) && (
              <div className="sticky bottom-0 bg-white p-5 red">
                {busy ? "Processing…" : err}
              </div>
            )}
          </article>
        </div>
      )}
    </>
  );
}
function Detail({ selected: x, role, send, logs, show, zoom }) {
  return (
    <>
      <div className="grid gap-3">
        <b>
          {x.place} · {x.status}
        </b>
        <p>
          {x.priority} priority ({x.score}/100) · {x.count} reporting session(s){" "}
          {x.repeat && "· Possible recurrence"}
        </p>
        {!offline && (
          <button onClick={() => zoom(x)}>
            <MapPin /> Show on issue map
          </button>
        )}
        {!offline && (
          <a
            href={`https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lng}#map=18/${x.lat}/${x.lng}`}
            target="_blank"
          >
            View on OpenStreetMap
          </a>
        )}
        <b>
          WO-{x.id} · {x.team}
        </b>
        <p>
          Demo deadline {date(x.due)} {x.breach && "· Escalated"}
        </p>
        {x.factors && (
          <details open>
            <summary>Why this priority?</summary>
            {Object.entries(x.factors)
              .filter(([, n]) => n)
              .map(([k, n]) => (
                <div key={k} className="flex justify-between py-1">
                  <span>{k}</span>
                  <b>+{n}</b>
                </div>
              ))}
            <small>Score capped at 100 · Medium from 30 · High from 55</small>
          </details>
        )}
        {x.escalated && (
          <p className="red">
            Supervisor escalation ·{" "}
            {x.escalationNote || "Urgent response requested"}
          </p>
        )}
        {x.inspection && (
          <b>Root-cause inspection required before repair submission</b>
        )}
        {[...x.reports, ...x.repairs].map((r, i) => (
          <div key={i}>
            <b>{i < x.reports.length ? "Report" : "Repair"}</b>
            <p>{r.desc}</p>
            {r.file &&
              (r.file.endsWith(".mp4") || r.file.startsWith("data:video") ? (
                <video controls src={media(r.file)} />
              ) : (
                <img className="rounded-xl max-h-72" src={media(r.file)} />
              ))}
          </div>
        ))}
        {x.sample ? (
          <p>Read-only example. Submit a new report to try the workflow.</p>
        ) : (
          <form key={x.status} onSubmit={(e) => send(e, "action/" + x.id)}>
            {role === "admin" &&
              !sandbox &&
              !x.escalated &&
              ["Assigned", "Reopened", "In progress"].includes(x.status) && (
                <>
                  <label>
                    Escalation reason
                    <textarea
                      name="note"
                      maxLength={500}
                      placeholder="Explain the urgency to the assigned crew"
                    />
                  </label>
                  <button value="Escalate">
                    Escalate · response within 2 hours
                  </button>
                </>
              )}
            {role === "admin" &&
              !x.inspection &&
              ["Assigned", "Reopened", "In progress"].includes(x.status) && (
                <button value="Request inspection">Request inspection</button>
              )}
            {role === "crew" && x.inspection && (
              <>
                <textarea
                  name="note"
                  required
                  placeholder="Inspection findings and prevention plan"
                />
                <button value="Finish inspection">Record findings</button>
              </>
            )}
            {((role === "crew" &&
              !x.inspection &&
              x.status !== "Human review") ||
              (role === "reviewer" && x.status === "Human review")) &&
              (["Assigned", "Reopened"].includes(x.status) ? (
                <button value="Start work">Start work</button>
              ) : x.status === "In progress" ? (
                <>
                  <label>
                    After-repair photograph
                    <input name="file" type="file" required accept="image/*" />
                  </label>
                  <textarea
                    required
                    name="note"
                    placeholder="Completion remarks"
                  />
                  <button value="Complete repair">
                    Submit for verification
                  </button>
                </>
              ) : x.status === "Human review" ? (
                <>
                  <textarea
                    name="note"
                    required
                    placeholder="Reviewer observations"
                  />
                  <button value="Approve">Approve repair</button>
                  <button value="Reject">Reject and reopen</button>
                </>
              ) : null)}
            {role === "citizen" &&
              x.status === "Verified resolved" &&
              x.mine && (
                <>
                  <textarea name="note" placeholder="Your feedback" />
                  {!x.confirmedByMe && (
                    <button value="Confirm">Confirm repair</button>
                  )}
                  <button value="Dispute">Dispute and reopen</button>
                </>
              )}
          </form>
        )}
        <h2>Case history</h2>
      </div>
      {logs(
        x.events
          .slice()
          .reverse()
          .map((e) => ({ ...e, id: x.id })),
      )}
    </>
  );
}
document.querySelector("#root").textContent =
  "Connecting to FixLoop… The server may take a minute to wake up.";
api("config")
  .then((c) => {
    config = c;
    createRoot(document.querySelector("#root")).render(<Portal />);
  })
  .catch(() => {
    document.querySelector("#root").textContent =
      "FixLoop could not start. Check your connection and refresh.";
  });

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
  Infinity as Loop,
} from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";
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
function Geo({ rows, onSelect, point, pick }) {
  const ref = useRef();
  const [failed, setFailed] = state(false);
  effect(() => {
    if (offline || failed) return;
    const home = point || [28.666, 77.425];
    const map = L.map(ref.current, { scrollWheelZoom: false }).setView(
      home,
      point ? 16 : 12,
    );
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    })
      .on("tileerror", () => setFailed(true))
      .addTo(map);
    if (pick) map.on("click", (e) => pick([e.latlng.lat, e.latlng.lng]));
    for (let x of rows)
      L.marker([x.lat, x.lng], {
        title: x.place || "Selected location",
        alt: x.place || "Selected location",
        icon: L.divIcon({
          className: "",
          iconSize: [24, 24],
          html:
            '<div class="pin" style="background:' +
            colors[x.priority] +
            '"></div>',
        }),
      })
        .addTo(map)
        .on("click", () => onSelect?.(x.id));
    if (!point && rows.length)
      map.fitBounds(
        rows.map((x) => [x.lat, x.lng]),
        { padding: [40, 40], maxZoom: 15 },
      );
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      map.remove();
    };
  }, [
    JSON.stringify(point),
    JSON.stringify(rows.map((x) => [x.id, x.priority])),
  ]);
  if (offline || failed)
    return (
      <div className="p-4 bg-slate-50">
        <p>
          Map tiles unavailable.{" "}
          {pick
            ? "Enter coordinates below or use the example."
            : "Locations listed by case."}
        </p>
        {pick ? (
          <button type="button" onClick={() => pick([28.6751, 77.4421])}>
            Use sample location · Raj Nagar
          </button>
        ) : (
          rows.map((x) => (
            <button
              type="button"
              className="event"
              key={x.id}
              onClick={() => onSelect(x.id)}
            >
              FL-{x.id} · {x.place}
              {x.sample ? " · Sample" : ""} · {x.priority}
            </button>
          ))
        )}
      </div>
    );
  return <div className="geo" ref={ref} />;
}
import Dashboard from "./Dashboard";
import { active, overdue } from "./metrics";
function Login({ enter }) {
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
      <div className="entryCard">
        <div className="intro">
          <div className="brand">
            <Loop />
            FixLoop
          </div>
          <div>
            <div className="flex items-center gap-2 text-blue-200">
              <MapPin /> Ghaziabad
            </div>
            <h1>From first report to verified repair.</h1>
            <p>
              Report a local issue, follow the work order and check the repair
              before it closes.
            </p>
          </div>
          <small>Hackathon prototype · Simulated municipal dispatch</small>
        </div>
        <div className="credentials">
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
                  change(v);
                  error("");
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <h2>
            {staff
              ? "Staff sign in"
              : register
                ? "Create a citizen account"
                : "Citizen sign in"}
          </h2>
          <p>
            {staff
              ? "Use credentials issued by your administrator."
              : "Use fictional details. Demo accounts and reports may reset on redeployment."}
          </p>
          <form onSubmit={submit} key={mode}>
            <label>
              Username
              <input
                name="username"
                autoComplete="username"
                required
                minLength={staff ? 1 : 3}
                maxLength={staff ? 48 : 40}
                placeholder={staff ? "Staff username" : "Citizen username"}
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                autoComplete={register ? "new-password" : "current-password"}
                minLength={12}
                maxLength={128}
                placeholder="At least 12 characters"
              />
            </label>
            {err && (
              <p role="alert" className="red">
                {err}
              </p>
            )}
            <button className="primary justify-center" disabled={busy}>
              {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
            </button>
          </form>
          {!staff && (
            <button
              disabled={busy}
              onClick={() => {
                error("");
                change(register ? "login" : "register");
              }}
            >
              {register
                ? "Already registered? Sign in"
                : "Create a citizen account"}
            </button>
          )}
          <button className="guest" disabled={busy} onClick={() => enter(true)}>
            Continue as guest <ArrowUpRight />
          </button>
          <small>
            Guest reports stay separate from your account and are tied to this
            browser.
          </small>
        </div>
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
    [pt, pick] = state(null),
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
      if (clicked) config = await api("config");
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
    if (!staff && !config.account) {
      leave();
      return;
    }
    wait(true);
    try {
      const body = new FormData();
      body.set(staff ? "logout" : "action", staff ? "true" : "logout");
      await api(staff ? "access" : "citizen", body);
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
    pick(null);
  }
  function nav(n) {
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
      show(id === true ? null : id);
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
  function map() {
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
        <Geo rows={pending} onSelect={show} />
        <div className="flex gap-5 px-5 py-3">
          {Object.entries(colors).map(([n, c]) => (
            <span key={n}>
              <b style={{ color: c }}>●</b> {n}
            </span>
          ))}
        </div>
      </article>
    );
  }
  return (
    <>
      <aside>
        <div className="brand">
          <Loop />
          FixLoop
        </div>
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
            : staff || config.account
              ? "Sign out"
              : "Sign in"}
        </button>
      </aside>
      <main className={page === "Issue map" ? "big" : ""}>
        <header>
          <span>
            <MapPin /> Ghaziabad &nbsp; / &nbsp;{" "}
            {staff
              ? role.toUpperCase() + " " + (data.department || "")
              : config.account
                ? "Citizen · " + config.account
                : "Citizen portal"}
          </span>
          <div className="flex gap-4">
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
            <p className="-mt-3">
              {sandbox
                ? "Simulation · Local rules and roles · No municipal dispatch · Fictional data only"
                : "Prototype · Simulated dispatch and deadlines · Data may reset on redeploy · Use fictional data only"}
            </p>
          }
          {allRows.some((x) => x.sample) && (
            <button aria-pressed={samples} onClick={() => toggle(!samples)}>
              {samples ? "Hide sample cases" : "Show sample cases"}
            </button>
          )}
          {err && !modal && <p className="red">{err}</p>}
          {page === "Overview" && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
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
            <article className="p-5">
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
              {modal === "How reports are assessed" ? (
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
                <Detail {...{ selected, role, send, logs, show }} />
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
                      placeholder="What happened? Include nearby landmarks."
                    />
                  </label>
                  <label>
                    Issue category
                    <select required name="hint" defaultValue="">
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
                  <input
                    required
                    name="place"
                    aria-label="Street or locality"
                    maxLength="100"
                    placeholder="Street or locality"
                    minLength="2"
                  />
                  {!offline && (
                    <button
                      type="button"
                      onClick={() =>
                        navigator.geolocation
                          ? navigator.geolocation.getCurrentPosition(
                              (r) =>
                                pick([r.coords.latitude, r.coords.longitude]),
                              () =>
                                error(
                                  "GPS unavailable. Click the map or enter coordinates.",
                                ),
                            )
                          : error(
                              "GPS unavailable. Tap the map or enter coordinates.",
                            )
                      }
                    >
                      <Navigation />
                      Use GPS or tap the map
                    </button>
                  )}
                  <Geo
                    rows={
                      pt ? [{ lat: pt[0], lng: pt[1], priority: "High" }] : []
                    }
                    point={pt}
                    pick={pick}
                  />
                  <div className="flex gap-3" key={String(pt)}>
                    {["lat", "lng"].map((k, i) => (
                      <input
                        key={k}
                        name={k}
                        aria-label={i ? "Longitude" : "Latitude"}
                        type="number"
                        min={i ? -180 : -90}
                        max={i ? 180 : 90}
                        step="any"
                        required
                        placeholder={i ? "Longitude" : "Latitude"}
                        defaultValue={pt?.[i]}
                      />
                    ))}
                  </div>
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
function Detail({ selected: x, role, send, logs, show }) {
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

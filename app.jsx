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
let config, googleReady;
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
  const res = await fetch(
    "/api/" + path,
    data ? { method: "POST", headers: { "X-FixLoop": "1" }, body: data } : {},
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
  effect(() => {
    let map,
      dead = false,
      home = point || [28.666, 77.425];
    async function init() {
      if (config.maps) {
        if (!googleReady)
          googleReady = new Promise((ok, no) => {
            let s = document.createElement("script");
            window.mapLoaded = ok;
            s.onerror = no;
            s.src =
              "https://maps.googleapis.com/maps/api/js?libraries=marker&callback=mapLoaded&key=" +
              encodeURIComponent(config.maps);
            document.head.append(s);
          });
        try {
          await googleReady;
          if (dead) return;
          let g = window.google.maps;
          map = new g.Map(ref.current, {
            center: { lat: home[0], lng: home[1] },
            zoom: point ? 16 : 12,
            mapId: "DEMO_MAP_ID",
            disableDefaultUI: true,
            zoomControl: true,
          });
          if (pick)
            map.addListener("click", (e) =>
              pick([e.latLng.lat(), e.latLng.lng()]),
            );
          const bounds = new g.LatLngBounds();
          for (let x of rows) {
            let position = { lat: x.lat, lng: x.lng };
            bounds.extend(position);
            let marker = new g.marker.AdvancedMarkerElement({
              map,
              position,
              title: x.place,
            });
            marker.addListener("click", () => onSelect?.(x.id));
          }
          if (!point && rows.length > 1) map.fitBounds(bounds, 40);
          return;
        } catch {}
      }
      if (dead) return;
      map = L.map(ref.current, { scrollWheelZoom: false }).setView(
        home,
        point ? 16 : 12,
      );
      L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
        { attribution: "© OpenStreetMap contributors © CARTO" },
      ).addTo(map);
      if (pick) map.on("click", (e) => pick([e.latlng.lat, e.latlng.lng]));
      for (let x of rows)
        L.marker([x.lat, x.lng], {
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
    }
    init();
    return () => {
      dead = true;
      map?.remove?.();
    };
  }, [
    JSON.stringify(point),
    JSON.stringify(rows.map((x) => [x.id, x.priority])),
  ]);
  return <div className="geo" ref={ref} />;
}
const active = (x) => !["Closed", "Verified resolved"].includes(x.status);
function App() {
  const [data, set] = state({ rows: [] }),
    [page, go] = state("Overview"),
    [modal, open] = state(null),
    [query, search] = state(""),
    [busy, wait] = state(false),
    [err, error] = state(""),
    [pt, pick] = state(null),
    [filter, choose] = state("All");
  const { rows, staff } = data;
  const reload = () =>
    api("issues")
      .then(set)
      .catch((e) => error(e.message));
  effect(() => {
    reload();
    let t = setInterval(reload, 12000);
    return () => clearInterval(t);
  }, []);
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
    late = pending.filter((x) => x.breach);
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
    wait(true);
    error("");
    const body = new FormData(e.target);
    if (e.nativeEvent.submitter?.value)
      body.set("act", e.nativeEvent.submitter.value);
    if (!body.get("file")?.size) body.delete("file");
    try {
      let id = await api(path, body);
      await reload();
      show(id === true ? null : id);
    } catch (e) {
      error(e.message);
    } finally {
      wait(false);
    }
  }
  function logs(events) {
    return events.map((e, i) => (
      <button className="event" key={i} onClick={() => show(e.id)}>
        <span>
          <b>{e.agent}</b> · FL-{e.id} <small>{date(e.at)}</small>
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
            <button onClick={() => nav("Work orders")}>
              View all <ChevronRight />
            </button>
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
                    <td className={active(x) && x.breach ? "red" : ""}>
                      {active(x) ? date(x.due) : "Completed"}
                    </td>
                    <td>
                      <ChevronRight />
                    </td>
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
            {page === "Overview" ? "Expand" : "Overview"} <ArrowUpRight />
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
        <button className="account" onClick={() => show("access")}>
          <ShieldCheck />
          {staff ? "Exit staff mode" : "Staff access"}
        </button>
      </aside>
      <main className={page === "Issue map" ? "big" : ""}>
        <header>
          <span>
            <MapPin /> Ghaziabad &nbsp; / &nbsp;{" "}
            {staff ? "Operations" : "Citizen portal"}
          </span>
          <div className="flex gap-4">
            <button title="Refresh" onClick={reload}>
              <RefreshCw />
            </button>
            <button title="Notifications" onClick={() => show("Inbox")}>
              <Bell />
            </button>
            <em>{config.vision ? "Vision enabled" : "Local rules"}</em>
          </div>
        </header>
        <section>
          <div className="flex items-center justify-between gap-2">
            <h1>
              {page === "Overview"
                ? staff
                  ? "Operations center"
                  : "Civic overview"
                : page}
            </h1>
            <button className="primary" onClick={() => show("Report an issue")}>
              <Plus />
              Report an issue
            </button>
          </div>
          {config.demo && (
            <p className="-mt-3">
              Demo workspace · Sample incidents and {staff ? "all" : "your"}{" "}
              reports
            </p>
          )}
          {err && !modal && <p className="red">{err}</p>}
          {["Overview", "Analytics"].includes(page) && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ["Total issues", rows.length, Layers, "#3165ec"],
                ["Active cases", pending.length, Activity, "#8054d2"],
                ["SLA breaches", late.length, TriangleAlert, "#dc5635"],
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
          {page === "Overview" ? (
            <>
              <div className="grid lg:grid-cols-[1.65fr_1fr] gap-5">
                {map()}
                <article>
                  <div className="line">
                    <h2>Agent activity</h2>
                    <button onClick={() => nav("Activity log")}>
                      View log <ArrowUpRight />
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
            <article className="p-6">
              <h2>Issues by category</h2>
              {config.cats.map((c) => {
                let n = rows.filter((x) => x.cat === c).length;
                return (
                  <div key={c} className="my-5">
                    {c} · {n}
                    <div className="bg-blue-50 mt-2 rounded">
                      <div
                        className="h-3 bg-blue-600 rounded"
                        style={{ width: (n * 100) / (rows.length || 1) + "%" }}
                      />
                    </div>
                  </div>
                );
              })}
              <b>
                {rows.reduce(
                  (a, x) =>
                    a +
                    x.events.filter(
                      (e) =>
                        e.agent === "Matching" && e.msg.startsWith("Linked"),
                    ).length,
                  0,
                )}{" "}
                linked reports · {rows.filter((x) => x.repeat).length} recurring
                incidents
              </b>
            </article>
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
          <article className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="line">
              <h2>{selected ? "FL-" + modal + " · " + selected.cat : modal}</h2>
              <button disabled={busy} onClick={() => show(null)}>
                <X />
              </button>
            </div>
            <div className="p-5">
              {modal === "Inbox" ? (
                logs(events)
              ) : modal === "access" ? (
                <form onSubmit={(e) => send(e, "access")}>
                  {staff ? (
                    <input type="hidden" name="logout" value="true" />
                  ) : config.demo ? (
                    <p>
                      Demo staff can manage all sample and submitted issues. Use
                      fictional data only.
                    </p>
                  ) : (
                    <input
                      required
                      name="password"
                      type="password"
                      placeholder="Staff password"
                    />
                  )}
                  <button className="primary">
                    {staff
                      ? "Return to citizen view"
                      : "Enter operations center"}
                  </button>
                </form>
              ) : selected ? (
                <Detail {...{ selected, staff, send, logs, show }} />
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
                    Suggested category
                    <select name="hint">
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
                      min="1"
                      defaultValue="1"
                      required
                    />
                  </label>
                  <input
                    required
                    name="place"
                    placeholder="Street or locality"
                    minLength="2"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      navigator.geolocation.getCurrentPosition(
                        (r) => pick([r.coords.latitude, r.coords.longitude]),
                        () =>
                          error(
                            "GPS unavailable. Click the map or enter coordinates.",
                          ),
                      )
                    }
                  >
                    <Navigation />
                    Use GPS or tap the map
                  </button>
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
                        type="number"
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
function Detail({ selected: x, staff, send, logs, show }) {
  return (
    <>
      <div className="grid gap-3">
        <b>
          {x.place} · {x.status}
        </b>
        <p>
          {x.priority} priority ({x.score}/100) · {x.count} citizen(s){" "}
          {x.repeat && "· Recurring issue"}
        </p>
        <a
          href={
            "https://www.google.com/maps/search/?api=1&query=" +
            x.lat +
            "," +
            x.lng
          }
          target="_blank"
        >
          View coordinates in Google Maps ↗
        </a>
        <b>
          WO-{x.id} · {x.team}
        </b>
        <p>
          Deadline {date(x.due)} {x.breach && "· Escalated"}
        </p>
        {[...x.reports, ...x.repairs].map((r, i) => (
          <div key={i}>
            <b>{i < x.reports.length ? "Report" : "Repair"}</b>
            <p>{r.desc}</p>
            {r.file &&
              (r.file.endsWith(".mp4") ? (
                <video controls src={"/api/media/" + r.file} />
              ) : (
                <img
                  className="rounded-xl max-h-72"
                  src={"/api/media/" + r.file}
                />
              ))}
          </div>
        ))}
        <form key={x.status} onSubmit={(e) => send(e, "action/" + x.id)}>
          {staff &&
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
                <button value="Complete repair">Submit for verification</button>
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
          {x.status === "Verified resolved" && x.mine && (
            <>
              <textarea name="note" placeholder="Your feedback" />
              {!x.confirmedByMe && (
                <button value="Confirm">Confirm repair</button>
              )}
              <button value="Dispute">Dispute and reopen</button>
            </>
          )}
        </form>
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
api("config").then((c) => {
  config = c;
  createRoot(document.querySelector("#root")).render(<App />);
});

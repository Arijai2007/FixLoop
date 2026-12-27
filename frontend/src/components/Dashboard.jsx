import React, { useState } from "react";
import {
  Layers,
  Activity,
  TriangleAlert,
  CheckCheck,
  Timer,
  Users,
  Repeat2,
  GitMerge,
} from "lucide-react";
import { department, summarize, active } from "../metrics";
function Bars({ title, groups, inspect, color }) {
  const max = Math.max(1, ...groups.map(([, xs]) => xs.length));
  return (
    <article className="panel">
      <h2>{title}</h2>
      {groups.length ? (
        groups.map(([name, xs, tint]) => (
          <button
            key={name}
            className="metricBar"
            disabled={!xs.length}
            onClick={() => inspect(name, xs)}
          >
            <span>{name}</span>
            <div>
              <div
                style={{
                  width: (100 * xs.length) / max + "%",
                  background: tint || color,
                }}
              />
            </div>
            <b>{xs.length}</b>
          </button>
        ))
      ) : (
        <p>No active cases</p>
      )}
    </article>
  );
}
export default function Dashboard({ rows, cats, show }) {
  const [period, change] = useState(0),
    [dept, choose] = useState(""),
    [selection, select] = useState(null);
  const now = Date.now() / 1000;
  const depts = [...new Set(rows.map(department))].sort();
  const { cases, open, closed, late, average, linked, trend, start, width } =
    summarize(rows, period, dept, now);
  const count = cases.length,
    done = cases.filter((x) => !active(x));
  const max = Math.max(1, ...trend.map((x) => x.length));
  const group = (items, key, names) =>
    names.map((name) => [name, items.filter((x) => key(x) === name)]);
  const statuses = group(cases, (x) => x.status, [
    "Assigned",
    "In progress",
    "Reopened",
    "Human review",
    "Verified resolved",
    "Closed",
  ]);
  const palette = [
    "#3767ed",
    "#8158d4",
    "#d34f44",
    "#e79a22",
    "#13a9b1",
    "#087a66",
  ];
  let offset = 0;
  const ring = statuses
    .map(([, xs], i) => {
      const a = offset;
      offset += (100 * xs.length) / (count || 1);
      return palette[i] + " " + a + "% " + offset + "%";
    })
    .join(",");
  const stamp = (t) =>
    new Date(t * 1000).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  function inspect(name, items) {
    select({ name, ids: items.map((x) => x.id) });
  }
  const metrics = [
    ["Total issues", count, Layers, "#3165ec", cases],
    ["Active cases", open.length, Activity, "#8054d2", open],
    ["Overdue now", late.length, TriangleAlert, "#dc5635", late],
    ["Verified or closed", done.length, CheckCheck, "#098676", done],
  ];
  return (
    <div className="dash">
      <div className="tools">
        <b>Issues opened</b>
        <select
          aria-label="Issue creation period"
          value={period}
          onChange={(e) => {
            change(Number(e.target.value));
            select(null);
          }}
        >
          {[
            [0, "All time"],
            [1, "Last 24 hours"],
            [7, "Last 7 days"],
            [30, "Last 30 days"],
          ].map(([n, label]) => (
            <option key={n} value={n}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Department"
          value={dept}
          onChange={(e) => {
            choose(e.target.value);
            select(null);
          }}
        >
          <option value="">All departments</option>
          {depts.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map(([name, n, Icon, color, xs]) => (
          <button
            key={name}
            disabled={!n}
            className="stat"
            onClick={() => inspect(name, xs)}
          >
            <span>
              {name}
              <strong>{n}</strong>
            </span>
            <i style={{ color, background: color + "16" }}>
              <Icon />
            </i>
          </button>
        ))}
      </div>
      {!count ? (
        <article className="panel">
          No issues opened in this selection. Try another period or department.
        </article>
      ) : (
        <>
          <div className="dashGrid">
            <article className="panel">
              <h2>Issue volume</h2>
              <p>
                New cases per{" "}
                {width < 3600
                  ? Math.max(1, Math.round(width / 60)) + " min"
                  : (width / 3600).toFixed(1) + " hours"}
              </p>
              <div className="trend">
                {trend.map((items, i) => {
                  const range =
                    stamp(start + i * width) +
                    " – " +
                    stamp(start + (i + 1) * width);
                  return (
                    <button
                      disabled={!items.length}
                      key={i}
                      title={range + " · " + items.length}
                      aria-label={range + " · " + items.length + " issues"}
                      onClick={() => inspect(range, items)}
                    >
                      <b>{items.length}</b>
                      <div
                        style={{
                          height: Math.max(2, (135 * items.length) / max),
                          background: items.length ? "#3465ea" : "#c6d1e6",
                        }}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>{stamp(start)}</span>
                <span>{stamp(now)}</span>
              </div>
            </article>
            <article className="panel">
              <h2>Case status</h2>
              <div className="breakdown">
                <div
                  className="ring"
                  style={{ background: "conic-gradient(" + ring + ")" }}
                >
                  <div>
                    <strong>{Math.round((done.length * 100) / count)}%</strong>
                    verified or closed
                  </div>
                </div>
                <div>
                  {statuses.map(([name, xs], i) => (
                    <button
                      disabled={!xs.length}
                      key={name}
                      onClick={() => inspect(name, xs)}
                    >
                      <span style={{ background: palette[i] }} />
                      {name}
                      <b>{xs.length}</b>
                    </button>
                  ))}
                </div>
              </div>
            </article>
            <Bars
              title="Issues by category"
              groups={group(cases, (x) => x.cat, cats)}
              inspect={inspect}
              color="#3867ec"
            />
            <Bars
              title="Active workload by department"
              groups={group(
                open,
                department,
                [...new Set(open.map(department))].sort(),
              )}
              inspect={inspect}
              color="#118a80"
            />
            <Bars
              title="Active cases by priority"
              groups={group(open, (x) => x.priority, [
                "High",
                "Medium",
                "Low",
              ]).map((g, i) => [...g, ["#de5845", "#ed9826", "#228b85"][i]])}
              inspect={inspect}
            />
            <article className="panel">
              <h2>Resolution and follow-up</h2>
              {[
                [
                  Timer,
                  "Average time to close",
                  average === null
                    ? "No timed closures"
                    : average < 60
                      ? Math.round(average) + " sec"
                      : average < 3600
                        ? Math.round(average / 60) + " min"
                        : (average / 3600).toFixed(1) + " h",
                ],
                [GitMerge, "Linked reports", linked],
                [
                  Repeat2,
                  "Recurring issues",
                  cases.filter((x) => x.repeat).length,
                ],
                [
                  Users,
                  "Inspections pending",
                  open.filter((x) => x.inspection).length,
                ],
              ].map(([Icon, label, value]) => (
                <div className="detailStat" key={label}>
                  <Icon />
                  {label}
                  <b>{value}</b>
                </div>
              ))}
              <small>
                Average based on {closed.length} cases with recorded closure
                times.
              </small>
            </article>
          </div>
        </>
      )}
      {selection && (
        <div className="shade" onClick={() => select(null)}>
          <article className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="line">
              <h2>{selection.name}</h2>
              <button onClick={() => select(null)}>Close</button>
            </div>
            {cases
              .filter((x) => selection.ids.includes(x.id))
              .map((x) => (
                <button
                  className="event"
                  key={x.id}
                  onClick={() => {
                    select(null);
                    show(x.id);
                  }}
                >
                  <span>
                    FL-{x.id} · {x.cat}
                    <small>
                      {x.place} · {x.status}
                    </small>
                  </span>
                </button>
              ))}
          </article>
        </div>
      )}
    </div>
  );
}

export const department = (x) => x.team.split(" · ")[0];
export const active = (x) =>
  !["Closed", "Verified resolved"].includes(x.status);
export const overdue = (x, now) => active(x) && (x.breach || x.due <= now);
export function summarize(rows, days, dept, now) {
  const start = days
    ? now - days * 86400
    : rows.reduce((t, x) => Math.min(t, x.created), now);
  const cases = rows.filter(
    (x) =>
      x.created >= start &&
      x.created <= now &&
      (!dept || department(x) === dept),
  );
  const open = cases.filter(active);
  const closed = cases.filter(
    (x) =>
      x.status === "Closed" &&
      Number.isFinite(x.closedAt) &&
      x.closedAt >= x.created &&
      x.closedAt <= now,
  );
  const average = closed.length
    ? closed.reduce((n, x) => n + x.closedAt - x.created, 0) / closed.length
    : null;
  const trend = Array.from({ length: 8 }, () => []);
  const width = Math.max(1, now - start) / 8;
  cases.forEach((x) =>
    trend[Math.min(7, Math.floor((x.created - start) / width))].push(x),
  );
  return {
    cases,
    open,
    closed,
    average,
    trend,
    start,
    width,
    late: open.filter((x) => overdue(x, now)),
    linked: cases.reduce(
      (sum, x) =>
        sum +
        x.events.filter(
          (e) => e.agent === "Matching" && e.msg.startsWith("Linked"),
        ).length,
      0,
    ),
  };
}

// Keep place labels readable both on small screens and in the report form.
export function shortPlace(label) {
  const parts = label
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const pair = parts.slice(0, 2).join(", ");
  if (pair.length <= 42) return pair;
  const first = parts[0];
  if (first.length <= 42) return first;
  const prefix = first.slice(0, 41);
  return (
    (prefix.lastIndexOf(" ") > 12
      ? prefix.slice(0, prefix.lastIndexOf(" "))
      : prefix) + "…"
  );
}

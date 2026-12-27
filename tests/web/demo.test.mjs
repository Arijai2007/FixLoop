import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
globalThis.sessionStorage = { getItem() {}, setItem() {} };
globalThis.FileReader = class {
  readAsDataURL(f) {
    this.result = "data:image/png;base64," + f.bytes;
    this.onload();
  }
};
const { request } = await import("../../frontend/src/sandbox.js");
const form = (o) => Object.entries(o);
const report = () =>
  request(
    "report",
    form({
      lat: 28,
      lng: 77,
      desc: "deep pothole",
      hint: "Road damage",
      place: "Market",
      people: 2,
      file: { type: "image/png", bytes: "AAAA", size: 3 },
    }),
  );
const current = async () => (await request("issues")).rows[0];
const role = (role) =>
  request("access", form({ role, logout: role === "citizen" }));
test("Simulated roles, inspection, evidence, review, dispute and recurrence", async () => {
  let id = await report();
  assert.equal(await report(), id);
  assert.equal((await current()).priority, "High");
  assert.equal((await current()).reports.length, 2);
  const act = (act, bytes = "BBBB") =>
    request(
      "action/" + id,
      form({
        act,
        note: "Checked",
        file: { type: "image/png", size: 3, bytes },
      }),
    );
  await assert.rejects(act("Start work"));
  await role("admin");
  await act("Request inspection");
  await role("crew");
  await act("Finish inspection");
  await act("Start work");
  await act("Complete repair", "AAAA");
  assert.equal((await current()).status, "Reopened");
  for (let outcome of ["Reject", "Dispute", "Confirm"]) {
    await role("crew");
    await act("Start work");
    await act("Complete repair");
    await assert.rejects(act("Approve"));
    await role("reviewer");
    await act(outcome === "Reject" ? "Reject" : "Approve");
    await role("citizen");
    if (outcome !== "Reject") await act(outcome);
  }
  assert.equal((await current()).status, "Closed");
  assert.notEqual(await report(), id);
  assert.equal((await current()).repeat, true);
});

import { summarize } from "../../frontend/src/metrics.js";
test("Analytics filters scope every total and exclude untimed closures", () => {
  const now = 200000,
    base = {
      created: now - 1000,
      team: "Sanitation · North 1",
      events: [],
      due: now - 50,
    };
  const rows = [
    {
      ...base,
      status: "Assigned",
      events: [{ agent: "Matching", msg: "Linked nearby report" }],
    },
    { ...base, status: "Closed", closedAt: now - 300 },
    { ...base, status: "Closed" },
    { ...base, status: "In progress", team: "Lighting · North 1" },
    { ...base, status: "Reopened", created: now - 90000 },
  ];
  const stats = summarize(rows, 1, "Sanitation", now);
  assert.deepEqual(
    [
      stats.cases.length,
      stats.open.length,
      stats.late.length,
      stats.average,
      stats.linked,
    ],
    [3, 1, 1, 700, 1],
  );
  assert.equal(stats.trend.flat().length, 3);
  assert.equal(summarize(rows, 0, "", now).trend.flat().length, 5);
  assert.equal(summarize([], 7, "", now).average, null);
});

test("Analytics renders empty and populated case charts", async () => {
  const { createServer } = await import("vite");
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    configFile: false,
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const Dashboard = (await server.ssrLoadModule("/frontend/src/components/Dashboard.jsx")).default;
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const render = (rows) =>
      renderToStaticMarkup(
        createElement(Dashboard, { rows, cats: ["Road damage"] }),
      );
    assert.match(render([]), /No issues opened/);
    const html = render([
      {
        created: Date.now() / 1000 - 3600,
        team: "Public Works · North 1",
        status: "In progress",
        cat: "Road damage",
        priority: "High",
        events: [],
        due: 0,
      },
    ]);
    for (const text of [
      "Issue volume",
      "Case status",
      "Public Works",
      "Road damage",
      "No timed closures",
    ])
      assert.ok(html.includes(text));
  } finally {
    await server.close();
  }
});

test("Demo validation, read-only samples, hazards and distinct assets", async () => {
  await role("citizen");
  const submit = (changes) =>
    request(
      "report",
      form({
        lat: 28.61,
        lng: 77.4,
        desc: "Lamp pole 72 dark, no danger",
        place: "Lake Road",
        hint: "Streetlight",
        people: 1,
        ...changes,
      }),
    );
  for (const bad of [
    { lat: "" },
    { lng: "NaN" },
    { people: 1.5 },
    { people: 0 },
    { people: 100001 },
    { hint: "Unknown" },
    { place: " " },
  ])
    await assert.rejects(submit(bad));
  const first = await submit({});
  assert.equal((await current()).score, 30);
  assert.notEqual(await submit({ desc: "Lamp pole 73 dark" }), first);
  await role("crew");
  await assert.rejects(request("action/106", form({ act: "Start work" })));
  await role("citizen");
});

test("Slow or blocked JavaScript leaves a visible startup message and retry link", async () => {
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(new URL("../../frontend/index.html", import.meta.url), "utf8");
  const root = html.match(/<div id="root">([\s\S]*?)<\/div>/)?.[1] ?? "";
  assert.match(root, /role="status">Loading FixLoop/);
  assert.match(root, /<a href="">reload the page<\/a>/);
  assert.match(root, /<noscript>Enable JavaScript/);
});

test("Search keeps locality names intact and fits the report label", async () => {
  const { shortPlace } = await import("../../frontend/src/metrics.js");
  assert.equal(
    shortPlace(
      "Indiranagar, Jogpalya, Bengaluru Central City Corporation, Bengaluru",
    ),
    "Indiranagar, Jogpalya",
  );
  assert.equal(shortPlace("Raj Nagar, Ghaziabad"), "Raj Nagar, Ghaziabad");
  assert.ok(shortPlace("Central ".repeat(25)).length <= 42);
});

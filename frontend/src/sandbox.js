// Self-contained demonstration for static hosts. Never contacts the municipal API.
const cats = [
  "Road damage",
  "Garbage",
  "Streetlight",
  "Water leakage",
  "Drainage",
];
const teams = [
  "Public Works",
  "Sanitation",
  "Lighting",
  "Water Supply",
  "Stormwater",
];
const rules = [
  /pothole|asphalt|crater|road damage/i,
  /garbage|trash|rubbish|waste|litter/i,
  /lamp|street ?light|bulb/i,
  /leak|pipe|burst/i,
  /drain|sewer|flood/i,
];
const now = () => Date.now() / 1000;
const log = (x, agent, msg) => x.events.push({ agent, msg, at: now() });
let role = sessionStorage.getItem("demoRole") || "citizen";
let rows;
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open("fixloop-local", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("demo");
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function storage(write) {
  const database = await db;
  return new Promise((resolve, reject) => {
    const tx = database.transaction("demo", write ? "readwrite" : "readonly");
    const store = tx.objectStore("demo");
    const r = write ? store.put(rows, "cases") : store.get("cases");
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () =>
      reject(new Error("Browser storage unavailable or full."));
  });
}
function seed() {
  return [
    "Vasundhara",
    "RDC, Raj Nagar",
    "Shastri Nagar",
    "Raj Nagar",
    "Kavi Nagar",
    "Nehru Nagar",
  ].map((place, i) => {
    const j = [1, 0, 3, 2, 1, 4][i],
      created = now() - 3600 * [1, 2, 7, 9, 19, 32][i];
    const priority = ["Medium", "High", "High", "Low", "Medium", "High"][i];
    const team = teams[j] + " · " + (i % 2 ? "North" : "South") + " 1";
    return {
      id: 106 - i,
      cat: cats[j],
      place,
      team,
      priority,
      lat: [28.655, 28.674, 28.664, 28.679, 28.664, 28.652][i],
      lng: [77.364, 77.442, 77.471, 77.447, 77.454, 77.436][i],
      score: [42, 75, 85, 25, 35, 80][i],
      count: 1,
      created,
      due: created + 3600 * { High: 6, Medium: 24, Low: 72 }[priority],
      reports: [
        {
          desc: [
            "Garbage by bus stop",
            "Deep pothole on service road",
            "Burst pipe near school",
            "Flickering lamp",
            "Overflowing bins",
            "Blocked drain beside market",
          ][i],
        },
      ],
      repairs: [],
      events: [{ at: created, agent: "Dispatch", msg: "Assigned to " + team }],
      status: [
        "Assigned",
        "In progress",
        "Assigned",
        "Closed",
        "In progress",
        "Assigned",
      ][i],
    };
  });
}
async function media(f) {
  if (!f) return "";
  if (
    f.size > 12 * 1024 ** 2 ||
    !["image/png", "image/jpeg", "image/webp", "video/mp4"].includes(f.type)
  )
    throw Error("Choose JPEG, PNG, WebP or MP4 up to 12 MB.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(f);
  });
}
function reopen(x) {
  Object.assign(x, {
    status: "Reopened",
    cycle: now(),
    due: now() + 21600,
    breach: false,
    reminded: false,
  });
  log(x, "Escalation", "Further repair required");
}
async function run(path, data) {
  if (path === "config") return { cats, demo: true };
  let r = data ? Object.fromEntries(data) : {};
  if (path === "access") {
    if (!r.logout && !["admin", "crew", "reviewer"].includes(r.role))
      throw Error("Select a role");
    role = r.logout ? "citizen" : r.role;
    sessionStorage.setItem("demoRole", role);
    return true;
  }
  rows = await storage(false);
  let changed = !rows;
  if (!rows) rows = seed();
  if (path === "issues") {
    for (const x of rows) {
      x.sample = !x.mine;
      if (["Closed", "Verified resolved"].includes(x.status)) continue;
      if (x.due <= now() && !x.breach) {
        x.breach = true;
        log(x, "Escalation", "SLA breached · Supervisor review");
        changed = true;
      } else if (x.due > now() && x.due - now() < 3600 && !x.reminded) {
        x.reminded = true;
        log(x, "Reminder", "Less than one hour remaining");
        changed = true;
      }
    }
    if (changed) await storage(true);
    return { role, staff: role !== "citizen", rows };
  }
  r.file = await media(r.file);
  let x;
  if (path === "report") {
    if (
      role !== "citizen" ||
      r.desc.trim().length < 5 ||
      r.place.trim().length < 2
    )
      throw Error("Enter a description and location in citizen view");
    const j = cats.indexOf(r.hint);
    if (
      j < 0 ||
      !Number.isInteger(Number(r.people)) ||
      Number(r.people) < 1 ||
      Number(r.people) > 100000 ||
      r.desc.length > 800 ||
      r.place.length > 100
    )
      throw Error("Select a category and enter 1–100,000 people.");
    const conflict =
      rules.some((p) => p.test(r.desc)) && !rules[j].test(r.desc);
    const assets = (t) =>
      Array.from(
        t
          .toLowerCase()
          .matchAll(
            /\b(?:pole|lamp|drain|manhole|gate|block|bin)\s*[-#]?\s*([a-z]?\d+)\b/g,
          ),
        (m) => m[1],
      );
    const ids = assets(r.desc);
    const compatible = (y) => {
      const prev = assets(y.reports[0].desc);
      return !ids.length || !prev.length || prev.some((i) => ids.includes(i));
    };

    let lat = Number(r.lat),
      lng = Number(r.lng);
    if (
      ![r.lat, r.lng].every(
        (n) => n != null && String(n).trim() && Number.isFinite(Number(n)),
      ) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    )
      throw Error("Invalid GPS coordinates");
    let nearby = rows.filter(
      (y) =>
        y.mine &&
        y.cat === cats[j] &&
        compatible(y) &&
        111195 *
          Math.hypot(
            lat - y.lat,
            (lng - y.lng) * Math.cos((lat * Math.PI) / 180),
          ) <=
          45,
    );
    x = nearby.find((y) => y.status !== "Closed");
    if (!x) {
      let zone = lat >= 28.67 ? "North" : "South";
      let count = (n) =>
        rows.filter(
          (y) =>
            y.mine &&
            y.team === n &&
            !["Closed", "Verified resolved"].includes(y.status),
        ).length;
      let team = [1, 2]
        .map((n) => teams[j] + " · " + zone + " " + n)
        .sort((a, b) => count(a) - count(b))[0];
      x = {
        id: rows[0].id + 1,
        team,
        cat: cats[j],
        place: r.place,
        lat,
        lng,
        created: now(),
        events: [],
        reports: [],
        repairs: [],
        count: 0,
        repeat: nearby.some(
          (y) => now() - (y.closedAt || y.created) <= 30 * 86400,
        ),
        status: "Assigned",
      };
      rows.unshift(x);
    } else if (x.status === "Verified resolved") reopen(x);
    if (conflict) {
      x.inspection = true;
      log(
        x,
        "Inspection",
        "Category conflict · Check classification before completion",
      );
    }
    log(x, "Intake", x.cat + " · Local text rules");
    log(
      x,
      "Matching",
      x.reports.length ? "Linked nearby report" : "New incident",
    );
    if (!x.mine) x.count++;
    x.mine = true;
    x.reports.push(r);
    x.risk =
      x.risk ||
      /\b(?:school|hospital|danger|accident|exposed|blocked|deep|burst|injur)/i.test(
        r.desc.replace(
          /\b(?:no|not|without)\s+(?:a\s+)?(?:danger|accident|exposed|blocked|deep|burst|injur\w*)\b/gi,
          "",
        ),
      );
    x.factors = {
      Category: 20 + 5 * j,
      Hazard: x.risk ? 35 : 0,
      "Recent recurrence": x.repeat ? 15 : 0,
      "Estimated impact": Math.min(
        25,
        Math.floor(
          Math.max(...x.reports.map((y) => Number(y.people) || 1)) / 4,
        ),
      ),
    };
    x.score = Math.min(
      100,
      Object.values(x.factors).reduce((a, b) => a + b, 0),
    );
    x.priority = x.score >= 55 ? "High" : x.score >= 30 ? "Medium" : "Low";
    x.due = Math.min(
      x.due || Infinity,
      (x.cycle || x.created) +
        3600 * { High: 6, Medium: 24, Low: 72 }[x.priority],
    );
    log(x, "Priority", x.priority + " · " + x.score + "/100");
    log(x, "Dispatch", "WO-" + x.id + " · " + x.team);
  } else {
    x = rows.find((y) => y.id === Number(path.split("/")[1]));
    if (!x?.mine) throw Error("Read-only example. Submit a new report.");
    let a = r.act;
    if (
      role === "admin" &&
      a === "Request inspection" &&
      !x.inspection &&
      ["Assigned", "Reopened", "In progress"].includes(x.status)
    )
      x.inspection = true;
    else if (
      role === "crew" &&
      a === "Finish inspection" &&
      x.inspection &&
      r.note.trim()
    )
      x.inspection = false;
    else if (
      role === "crew" &&
      a === "Start work" &&
      ["Assigned", "Reopened"].includes(x.status)
    )
      x.status = "In progress";
    else if (
      role === "crew" &&
      !x.inspection &&
      a === "Complete repair" &&
      x.status === "In progress" &&
      r.file.startsWith("data:image/") &&
      r.note.trim()
    ) {
      x.repairs.push({ desc: r.note, file: r.file });
      if (x.reports.some((y) => y.file === r.file)) {
        reopen(x);
        log(x, "Verification", "Identical photo. Upload fresh evidence.");
      } else x.status = "Human review";
    } else if (
      role === "reviewer" &&
      r.note.trim() &&
      x.status === "Human review" &&
      ["Approve", "Reject"].includes(a)
    ) {
      if (a === "Approve" && x.inspection)
        throw Error("Reject for inspection first.");
      if (a === "Approve") x.status = "Verified resolved";
      else reopen(x);
    } else if (
      role === "citizen" &&
      x.mine &&
      x.status === "Verified resolved" &&
      ["Confirm", "Dispute"].includes(a)
    ) {
      if (a === "Confirm") {
        x.status = "Closed";
        x.closedAt = now();
      } else reopen(x);
    } else throw Error("Refresh the case and check your evidence.");
    log(
      x,
      ["Confirm", "Dispute"].includes(a) ? "Citizen" : role,
      a + " · " + (r.note || x.status),
    );
  }
  await storage(true);
  return x.id;
}
let queue = Promise.resolve();
export function request(...args) {
  const next = queue.then(() => run(...args));
  queue = next.catch(() => {});
  return next;
}

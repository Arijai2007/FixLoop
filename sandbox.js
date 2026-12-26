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
let staff = sessionStorage.getItem("staff") === "yes";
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
    staff = !r.logout;
    sessionStorage.setItem("staff", staff ? "yes" : "no");
    return true;
  }
  rows = await storage(false);
  let changed = !rows;
  if (!rows) rows = seed();
  if (path === "issues") {
    for (const x of rows) {
      if (["Closed", "Verified resolved"].includes(x.status)) continue;
      if (x.due < now() && !x.breach) {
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
    return { staff, rows };
  }
  r.file = await media(r.file);
  let x;
  if (path === "report") {
    let j = rules.findIndex((p) => p.test(r.desc));
    if (j < 0) j = cats.indexOf(r.hint);
    let lat = Number(r.lat),
      lng = Number(r.lng);
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180)
      throw Error("Invalid GPS coordinates");
    let nearby = rows.filter(
      (y) =>
        y.cat === cats[j] &&
        111195 *
          Math.hypot(
            lat - y.lat,
            (lng - y.lng) * Math.cos((lat * Math.PI) / 180),
          ) <
          45,
    );
    x = nearby.find((y) => y.status !== "Closed");
    if (!x) {
      let zone = lat >= 28.67 ? "North" : "South";
      let count = (n) =>
        rows.filter((y) => y.team === n && y.status !== "Closed").length;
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
        repeat: !!nearby.length,
        status: "Assigned",
      };
      rows.unshift(x);
    } else if (x.status === "Verified resolved") reopen(x);
    log(x, "Intake", x.cat + " · Local text rules");
    log(
      x,
      "Matching",
      x.reports.length ? "Linked nearby report" : "New incident",
    );
    if (!x.mine) x.count++;
    x.mine = true;
    x.reports.push(r);
    x.score = Math.max(
      x.score || 0,
      Math.min(
        100,
        20 +
          5 * j +
          Math.min(25, Math.floor(r.people / 4)) +
          35 * /deep|danger|school|hospital|burst|blocked/i.test(r.desc) +
          15 * Boolean(x.repeat) +
          10 * (x.count - 1),
      ),
    );
    x.priority = x.score >= 55 ? "High" : x.score >= 30 ? "Medium" : "Low";
    x.due = Math.min(
      x.due || Infinity,
      now() + 3600 * { High: 6, Medium: 24, Low: 72 }[x.priority],
    );
    log(x, "Priority", x.priority + " · " + x.score + "/100");
    log(x, "Dispatch", "WO-" + x.id + " · " + x.team);
  } else {
    x = rows.find((y) => y.id === Number(path.split("/")[1]));
    let a = r.act;
    if (
      staff &&
      a === "Start work" &&
      ["Assigned", "Reopened"].includes(x.status)
    )
      x.status = "In progress";
    else if (
      staff &&
      a === "Complete repair" &&
      x.status === "In progress" &&
      r.file.startsWith("data:image/") &&
      r.note.trim()
    ) {
      x.repairs.push({ desc: r.note, file: r.file });
      x.status = "Human review";
    } else if (
      staff &&
      x.status === "Human review" &&
      ["Approve", "Reject"].includes(a)
    ) {
      if (a === "Approve") x.status = "Verified resolved";
      else reopen(x);
    } else if (
      x.mine &&
      x.status === "Verified resolved" &&
      ["Confirm", "Dispute"].includes(a)
    ) {
      if (a === "Confirm") x.status = "Closed";
      else reopen(x);
    } else throw Error("Refresh the case and check your evidence.");
    log(
      x,
      ["Confirm", "Dispute"].includes(a) ? "Citizen" : "Staff",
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

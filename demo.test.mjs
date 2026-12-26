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
const { request } = await import("./sandbox.js");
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

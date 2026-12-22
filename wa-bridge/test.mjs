// node test.mjs — menguji antrean dan API dengan WhatsApp tiruan.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "./app.mjs";
import { Queue } from "./queue.mjs";

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wa-")), "data", "queue.json");
const sent = [];
const wa = {
  state: "idle",
  qr: "rahasia",
  number: null,
  problem: null,
  connect: async () => void (wa.state = "connected"),
  logout: async () => void (wa.state = "idle"),
};
const options = {
  send: async (m) => {
    if (m.to.endsWith("000")) throw new Error("Nomor ini tidak terdaftar di WhatsApp");
    sent.push(m.id);
  },
  ready: () => wa.state === "connected",
  gap: () => 20,
};
const queue = new Queue(file, options);
const token = "t".repeat(40);
const app = createApp({ token, wa, queue }).listen(0, "127.0.0.1");
await new Promise((r) => app.once("listening", r));
const call = async (method, url, body, auth = `Bearer ${token}`) => {
  const res = await fetch(`http://127.0.0.1:${app.address().port}${url}`, {
    method,
    headers: auth ? { authorization: auth } : {},
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const msg = (id, to = "6281234567890") => ({ id, to, text: "halo", qr: "x" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

for (const auth of [null, "Bearer salah", token.slice(1)]) {
  const r = await call("GET", "/status", undefined, auth);
  assert.equal(r.status, 401);
  assert.ok(!JSON.stringify(r.body).includes("rahasia"));
}
assert.equal((await call("POST", "/send", { messages: [msg("a")] })).status, 409);
await call("POST", "/connect");
for (const bad of [
  { messages: [msg("a", "0812")] },
  { messages: "x" },
  {},
  { messages: [{ ...msg("a"), text: "" }] },
]) {
  assert.equal((await call("POST", "/send", bad)).status, 400);
}
const batch = [msg("a"), msg("b", "6281234567000"), msg("c"), msg("c")];
assert.equal((await call("POST", "/send", { messages: batch })).body.added, 3);
await wait(200);
assert.deepEqual(sent, ["a", "c"]);
const { messages } = (await call("POST", "/messages", { ids: ["a", "b", "c", "z"] })).body;
assert.deepEqual(
  [messages.a.state, messages.b.state, messages.c.state],
  ["sent", "failed", "sent"],
);
assert.equal(messages.z, undefined);
assert.ok(!fs.readFileSync(file, "utf8").includes("halo"), "isi pesan dihapus setelah terkirim");

// Terputus: sisa antrean bertahan dan lanjut setelah layanan dimulai ulang.
queue.add([msg("d"), msg("e")]);
wa.state = "idle";
await wait(60);
const saved = JSON.parse(fs.readFileSync(file, "utf8"));
saved.push({ ...msg("f"), state: "sending", at: Date.now() });
fs.writeFileSync(file, JSON.stringify(saved));
wa.state = "connected";
const again = new Queue(file, options);
await again.run();
assert.deepEqual(sent, ["a", "c", "d", "e"]);
assert.equal(again.status(["f"]).f.state, "failed");

app.close();
console.log("semua uji lolos");

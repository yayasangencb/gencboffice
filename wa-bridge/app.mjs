import http from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s) => createHash("sha256").update(s).digest();
const MAX_BODY = 1_000_000;

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("Terlalu besar"), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw Object.assign(new Error("JSON tidak valid"), { status: 400 });
  }
}

const validMessage = (m) =>
  typeof m?.id === "string" &&
  m.id.length <= 80 &&
  /^628\d{7,12}$/.test(m.to) &&
  typeof m.text === "string" &&
  m.text.length > 0 &&
  m.text.length <= 4000 &&
  (m.qr === undefined || (typeof m.qr === "string" && m.qr.length <= 300));

/** Semua alamat butuh token, termasuk status, karena status memuat QR pemasangan. */
export function createApp({ token, wa, queue }) {
  if (!token || token.length < 32) throw new Error("WA_BRIDGE_TOKEN minimal 32 karakter");
  const expected = digest(token);

  return http.createServer(async (req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(body));
    };
    try {
      const given = (req.headers.authorization ?? "").replace(/^Bearer /, "");
      if (!timingSafeEqual(digest(given), expected)) return reply(401, { error: "Ditolak" });

      const status = () => ({
        state: wa.state,
        qr: wa.qr,
        number: wa.number,
        problem: wa.problem,
        waiting: queue.waiting(),
      });
      switch (`${req.method} ${req.url.split("?")[0]}`) {
        case "GET /status":
          return reply(200, status());
        case "POST /connect":
          await wa.connect();
          return reply(200, status());
        case "POST /logout":
          queue.cancel();
          await wa.logout();
          return reply(200, status());
        case "POST /send": {
          const { messages } = await readJson(req);
          if (!Array.isArray(messages) || messages.length > 300 || !messages.every(validMessage)) {
            return reply(400, { error: "Isi pesan tidak valid" });
          }
          if (wa.state !== "connected") return reply(409, { error: "WhatsApp belum terhubung" });
          const clean = messages.map(({ id, to, text, qr }) => ({ id, to, text, qr }));
          return reply(202, { added: queue.add(clean) });
        }
        case "POST /messages": {
          const { ids } = await readJson(req);
          if (!Array.isArray(ids) || ids.length > 300) return reply(400, { error: "ids" });
          return reply(200, { messages: queue.status(ids.map(String)) });
        }
        default:
          return reply(404, { error: "Tidak ada" });
      }
    } catch (e) {
      if (!e.status) console.error("galat", e.message);
      reply(e.status ?? 500, { error: e.status ? e.message : "Galat di jembatan WA" });
    }
  });
}

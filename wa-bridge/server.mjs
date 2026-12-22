import path from "node:path";
import { createApp } from "./app.mjs";
import { Queue } from "./queue.mjs";
import { WhatsApp } from "./whatsapp.mjs";

const data = path.join(import.meta.dirname, "data");
const port = Number(process.env.PORT ?? 4270);

const wa = new WhatsApp(path.join(data, "session.db"), () => void queue.run());
const queue = new Queue(path.join(data, "queue.json"), {
  send: (m) => wa.send(m),
  ready: () => wa.state === "connected",
});

// Hanya localhost; dari luar masuk lewat URL HTTPS milik instabox.
createApp({ token: process.env.WA_BRIDGE_TOKEN, wa, queue }).listen(port, "127.0.0.1", () =>
  console.log(`jembatan WA di port ${port}`),
);
wa.resume().catch((e) => console.error("gagal menyambung", e.message));

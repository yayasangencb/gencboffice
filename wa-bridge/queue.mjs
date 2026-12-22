import fs from "node:fs";
import path from "node:path";

const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** Antrean kirim yang disimpan ke berkas, supaya tidak hilang saat layanan dimulai ulang. */
export class Queue {
  constructor(file, { send, ready, gap = () => 8000 + Math.random() * 12000 }) {
    this.file = file;
    this.send = send;
    this.ready = ready;
    this.gap = gap;
    this.items = new Map();
    this.running = false;
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    if (fs.existsSync(file)) {
      for (const item of JSON.parse(fs.readFileSync(file, "utf8"))) {
        // Mati di tengah pengiriman: tidak diulang, supaya orang tidak menerima dua kali.
        if (item.state === "sending") {
          Object.assign(item, { state: "failed", error: "Terputus saat mengirim, periksa di WA" });
          delete item.text;
        }
        if (Date.now() - item.at < KEEP_MS) this.items.set(item.id, item);
      }
    }
  }

  save() {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify([...this.items.values()]), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  /** Id yang masih menunggu tidak ditambahkan dua kali. */
  add(messages) {
    let added = 0;
    for (const m of messages) {
      const old = this.items.get(m.id);
      if (old && (old.state === "queued" || old.state === "sending")) continue;
      this.items.delete(m.id);
      this.items.set(m.id, { ...m, state: "queued", at: Date.now() });
      added += 1;
    }
    this.save();
    void this.run();
    return added;
  }

  status(ids) {
    return Object.fromEntries(
      ids.flatMap((id) => {
        const m = this.items.get(id);
        return m ? [[id, { state: m.state, error: m.error }]] : [];
      }),
    );
  }

  waiting() {
    return [...this.items.values()].filter((m) => m.state === "queued").length;
  }

  cancel() {
    for (const m of this.items.values()) {
      if (m.state === "queued") this.finish(m, "failed", "Dibatalkan");
    }
    this.save();
  }

  finish(item, state, error) {
    item.state = state;
    if (error) item.error = error;
    // Isi undangan tidak disimpan lebih lama dari yang diperlukan.
    delete item.text;
    delete item.qr;
  }

  async run() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.ready()) {
        const item = [...this.items.values()].find((m) => m.state === "queued");
        if (!item) break;
        item.state = "sending";
        this.save();
        try {
          await this.send(item);
          this.finish(item, "sent");
        } catch (e) {
          this.finish(item, "failed", e.message);
        }
        this.save();
        if (this.waiting()) await new Promise((r) => setTimeout(r, this.gap()));
      }
    } finally {
      this.running = false;
    }
  }
}

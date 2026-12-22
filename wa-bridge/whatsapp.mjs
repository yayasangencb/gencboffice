import fs from "node:fs";
import makeWASocket, { Browsers, DisconnectReason, useSqliteAuthState } from "baileys";
import QRCode from "qrcode";

// Baileys mencatat isi protokol; di sini cukup diam.
const silent = { level: "silent", child: () => silent };
for (const k of ["trace", "debug", "info", "warn", "error"]) silent[k] = () => {};

const NO_RETRY = new Set([
  DisconnectReason.connectionReplaced,
  DisconnectReason.forbidden,
  DisconnectReason.multideviceMismatch,
]);

/** Satu sambungan WhatsApp. state: idle | connecting | qr | connected */
export class WhatsApp {
  constructor(dbPath, onOpen) {
    this.dbPath = dbPath;
    this.onOpen = onOpen;
    this.state = "idle";
    this.qr = null;
    this.number = null;
    this.problem = null;
    this.attempts = 0;
    this.sent = new Map();
  }

  /** Dipanggil saat layanan mulai: hanya menyambung bila sudah pernah dipasangkan. */
  async resume() {
    if (!fs.existsSync(this.dbPath)) return;
    await this.connect({ onlyPaired: true });
  }

  async connect({ onlyPaired = false } = {}) {
    if (this.state !== "idle") return;
    this.state = "connecting";
    this.problem = null;
    clearTimeout(this.timer);
    let auth;
    try {
      auth = await useSqliteAuthState({ dbPath: this.dbPath, driver: "node:sqlite" });
      fs.chmodSync(this.dbPath, 0o600);
    } catch (e) {
      this.state = "idle";
      throw e;
    }
    if (onlyPaired && !auth.state.creds.me) {
      auth.close();
      this.state = "idle";
      return;
    }

    const sock = makeWASocket({
      auth: auth.state,
      logger: silent,
      browser: Browsers.ubuntu("GEN-CB Office"),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      getMessage: async (key) => this.sent.get(key.id),
    });
    this.sock = sock;
    sock.ev.on("creds.update", auth.saveCreds);
    sock.ev.on("connection.update", ({ connection, lastDisconnect, qr }) => {
      if (this.sock !== sock) return;
      if (qr) {
        this.state = "qr";
        this.qr = qr;
      }
      if (connection === "open") {
        this.state = "connected";
        this.qr = null;
        this.attempts = 0;
        this.number = sock.user?.id?.split(/[:@]/)[0] ?? null;
        console.log("terhubung");
        this.onOpen();
      }
      if (connection === "close") {
        const paired = !!auth.state.creds.me;
        const code = lastDisconnect?.error?.output?.statusCode;
        console.log("terputus", code ?? "tanpa kode");
        this.sock = null;
        this.qr = null;
        this.state = "idle";
        auth.close();
        this.afterClose(code, paired);
      }
    });
  }

  afterClose(code, paired) {
    if (code === DisconnectReason.loggedOut) {
      this.forget();
      this.problem = "Sambungan dicabut dari HP. Pindai QR lagi.";
      return;
    }
    if (NO_RETRY.has(code)) {
      this.problem = `WhatsApp menolak sambungan (kode ${code}). Hubungkan ulang secara manual.`;
      return;
    }
    // QR yang tidak dipindai dibiarkan mati; admin menekan "Hubungkan" lagi bila perlu.
    if (!paired) return;
    const delay =
      code === DisconnectReason.restartRequired
        ? 0
        : Math.min(3000 * 2 ** this.attempts++, 5 * 60_000);
    this.timer = setTimeout(() => {
      this.connect({ onlyPaired: true }).catch((e) => console.error("gagal menyambung", e.message));
    }, delay);
  }

  forget() {
    clearTimeout(this.timer);
    this.number = null;
    for (const suffix of ["", "-wal", "-shm", "-journal"]) {
      fs.rmSync(this.dbPath + suffix, { force: true });
    }
  }

  async logout() {
    const sock = this.sock;
    clearTimeout(this.timer);
    if (sock && this.state === "connected") {
      await sock.logout().catch(() => undefined);
    } else {
      sock?.end?.(undefined);
    }
    // Beri waktu berkas sesi ditutup oleh kejadian "close" sebelum dihapus.
    await new Promise((r) => setTimeout(r, 300));
    this.sock = null;
    this.state = "idle";
    this.qr = null;
    this.problem = null;
    this.forget();
  }

  async send({ to, text, qr }) {
    const [found] = (await this.sock.onWhatsApp(to)) ?? [];
    if (!found?.exists) throw new Error("Nomor ini tidak terdaftar di WhatsApp");
    const content = qr
      ? { image: await QRCode.toBuffer(qr, { width: 720, margin: 3 }), caption: text }
      : { text };
    const message = await this.sock.sendMessage(found.jid, content);
    if (message?.key?.id) {
      // Dipakai bila HP penerima meminta pesan dikirim ulang.
      this.sent.set(message.key.id, message.message);
      if (this.sent.size > 300) this.sent.delete(this.sent.keys().next().value);
    }
  }
}

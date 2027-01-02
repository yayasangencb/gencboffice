/** Menerima token dengan spasi, huruf kecil, atau huruf yang mirip angka. */
export const normalizeToken = (raw: string) =>
  raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");

/** Token ditaruh setelah # agar tidak terkirim ke log server mana pun. */
const loginTokenUrl = (token: string, origin: string) => `${origin}/login#token=${token}`;

export const loginTokenText = (name: string, token: string, origin: string) =>
  [
    `Halo ${name},`,
    "ini akses GEN-CB Office Anda.",
    "",
    `Buka link ini untuk langsung masuk:\n${loginTokenUrl(token, origin)}`,
    "",
    `Atau ketik token ini di halaman login:\n${token}`,
    "",
    "Token ini sama dengan password. Jangan diteruskan ke siapa pun.",
  ].join("\n");

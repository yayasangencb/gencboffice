/** Menerima token dengan spasi, huruf kecil, atau huruf yang mirip angka. */
export const normalizeToken = (raw: string) =>
  raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");

/** Token ditaruh setelah # agar tidak terkirim ke log server mana pun. */
export const loginTokenUrl = (token: string) => `${window.location.origin}/login#token=${token}`;

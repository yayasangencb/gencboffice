/** Hitungan presensi. Warna dan urutannya dipakai sama di Laporan dan Riwayat. */
export const STATUSES = [
  { key: "HADIR", label: "Hadir", color: "bg-primary" },
  { key: "TERLAMBAT", label: "Terlambat", color: "bg-accent" },
  { key: "IZIN", label: "Izin", color: "bg-primary/30" },
  { key: "ALFA", label: "Alfa", color: "bg-destructive" },
  { key: "Belum Hadir", label: "Belum tercatat", color: "bg-border" },
] as const;

export type Tally = Record<(typeof STATUSES)[number]["key"], number> & {
  total: number;
  present: number;
  /** null bila belum ada data, supaya tidak tampil sebagai 0% atau 100%. */
  rate: number | null;
};

export function tally(rows: { status: string }[]): Tally {
  const t = { HADIR: 0, TERLAMBAT: 0, IZIN: 0, ALFA: 0, "Belum Hadir": 0 };
  for (const r of rows) if (r.status in t) t[r.status as keyof typeof t] += 1;
  const present = t.HADIR + t.TERLAMBAT;
  const total = rows.length;
  return { ...t, total, present, rate: total ? Math.round((present / total) * 100) : null };
}

const NOT_HELD = ["MENUNGGU PERSETUJUAN", "DITOLAK", "Dibatalkan"];

/** Rapat yang sudah berlangsung; hanya ini yang adil dihitung dalam persentase. */
export const isHeld = (m: { meeting_date: string; status: string }, today: string) =>
  m.meeting_date <= today && !NOT_HELD.includes(m.status);

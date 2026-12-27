import { supabase } from "@/integrations/supabase/client";
import { LETTER_TYPES } from "@/lib/brand";

/** Kode utama untuk surat yang tidak terikat kegiatan tertentu. */
export const GENERAL_CODE = "EXT";

export type Activity = { code: string; name: string };
export type NumberedLetter = { letter_number: string; number_int: number; year: number };

export const cleanCode = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 15);

/** Kode kegiatan pada nomor surat. Mengenali "016/MTQ/GEN-CB/…" dan "001/GEN-CB/MTQ/…". */
export function codeOf(letterNumber: string): string {
  const m = /^\d+\/(?:GEN-CB\/([^/]+)|([^/]+)\/GEN-CB)\//i.exec(letterNumber);
  return (m?.[1] ?? m?.[2] ?? "").toUpperCase();
}

/** Kode jenis surat (UND, PMH, …) dipakai penomoran lama, bukan kegiatan. */
export const isLegacyCode = (code: string) => LETTER_TYPES.some((t) => t.code === code);

/** Nomor berikutnya untuk satu kode dalam satu tahun. Lompatan lebih dari 50 dianggap salah ketik. */
export function nextNumber(letters: NumberedLetter[], code: string, year: number): number {
  let last = 0;
  const used = letters
    .filter((l) => l.year === year && codeOf(l.letter_number) === code)
    .map((l) => l.number_int)
    .sort((a, b) => a - b);
  for (const n of used) if (n > last && n - last <= 50) last = n;
  return last + 1;
}

/** Rentang nomor pada tahun terakhir kode ini dipakai, beserta nomor yang terlewat. */
export function numberRange(letters: NumberedLetter[], code: string) {
  const mine = letters.filter((l) => codeOf(l.letter_number) === code);
  if (!mine.length) return null;
  const year = Math.max(...mine.map((l) => l.year));
  const used = new Set(mine.filter((l) => l.year === year).map((l) => l.number_int));
  const first = Math.min(...used);
  const last = Math.max(...used);
  const missing: number[] = [];
  for (let n = first; n < last && missing.length < 100; n++) if (!used.has(n)) missing.push(n);
  return { year, first, last, missing, total: mine.length };
}

export const isNumberUsed = (
  letters: NumberedLetter[],
  n: { num: number; year: number; code: string },
) =>
  letters.some(
    (l) => l.number_int === n.num && l.year === n.year && codeOf(l.letter_number) === n.code,
  );

/** Nomor kosong pertama pada tahun itu, atau nomor berikutnya bila tidak ada yang terlewat. */
export function suggestedNumber(letters: NumberedLetter[], code: string, year: number): number {
  const next = nextNumber(letters, code, year);
  for (let num = 1; num < next; num++) {
    if (!isNumberUsed(letters, { num, year, code })) return num;
  }
  return next;
}

export async function fetchNumberedLetters(): Promise<NumberedLetter[]> {
  const { data, error } = await supabase
    .from("letters" as never)
    .select("letter_number, number_int, year");
  if (error) throw error;
  return data as unknown as NumberedLetter[];
}

const TABLE_MISSING = ["PGRST205", "42P01"];

/** `ready` = false bila tabelnya belum dibuat di database. */
export async function fetchActivities(): Promise<{ items: Activity[]; ready: boolean }> {
  const { data, error } = await supabase
    .from("letter_activities" as never)
    .select("code, name")
    .order("created_at");
  if (error) {
    if (TABLE_MISSING.includes(error.code)) return { items: [], ready: false };
    throw error;
  }
  return { items: data as unknown as Activity[], ready: true };
}

/** Kegiatan terdaftar, ditambah kode yang sudah dipakai surat di arsip. EXT selalu pertama. */
export function mergeActivities(saved: Activity[], letters: NumberedLetter[]): Activity[] {
  const map = new Map<string, Activity>([[GENERAL_CODE, { code: GENERAL_CODE, name: "Umum" }]]);
  for (const a of saved) map.set(a.code, a);
  for (const l of letters) {
    const code = codeOf(l.letter_number);
    if (code && !isLegacyCode(code) && !map.has(code)) map.set(code, { code, name: "" });
  }
  return [...map.values()];
}

export async function createActivity(a: Activity) {
  const { error } = await supabase.from("letter_activities" as never).insert(a as never);
  if (error?.code === "23505") throw new Error(`Kode ${a.code} sudah ada`);
  if (error) throw new Error(error.message);
}

/** Upsert karena kode yang hanya terbaca dari arsip belum tentu terdaftar. */
export async function renameActivity(a: Activity) {
  const { error } = await supabase.from("letter_activities" as never).upsert(a as never);
  if (error) throw new Error(error.message);
}

export async function deleteActivity(code: string) {
  const { error } = await supabase
    .from("letter_activities" as never)
    .delete()
    .eq("code" as never, code as never);
  if (error) throw new Error(error.message);
}

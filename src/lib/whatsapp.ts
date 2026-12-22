import { dayName, formatIdDate } from "@/lib/brand";
import type { Meeting } from "@/lib/rapat.types";

/** Nomor Indonesia ke format wa.me (62...). null bila bukan nomor HP yang masuk akal. */
export function waNumber(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "").replace(/^(?:0|(?=8))/, "62");
  return /^628\d{7,12}$/.test(digits) ? digits : null;
}

export const waLink = (number: string, text: string) =>
  `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

export const clock = (t?: string | null) => (t ?? "").slice(0, 5).replace(":", ".");

export const timeRange = (m: Pick<Meeting, "start_time" | "end_time">) =>
  `${clock(m.start_time)}${m.end_time ? `–${clock(m.end_time)}` : ""} WIB`;

export const invitationUrl = (qrToken: string, origin: string) =>
  `${origin}/hadir/${encodeURIComponent(qrToken)}`;

export const invitationText = (name: string, m: Meeting, qrToken: string, origin: string) =>
  [
    "*Undangan Rapat GEN-CB*",
    "",
    `Yth. ${name},`,
    "Anda diundang menghadiri:",
    "",
    `*${m.title.trim()}*`,
    `${dayName(m.meeting_date)}, ${formatIdDate(m.meeting_date)}`,
    `Pukul ${timeRange(m)}`,
    ...(m.location ? [`Tempat: ${m.location}`] : []),
    "",
    "QR kehadiran Anda:",
    invitationUrl(qrToken, origin),
    "",
    "Tunjukkan QR ini kepada admin saat datang. QR ini khusus untuk Anda, mohon tidak diteruskan.",
  ].join("\n");

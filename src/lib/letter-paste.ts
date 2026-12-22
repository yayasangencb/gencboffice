import { BULLET, HEADING, NUMBERED, TITLED_TYPES, type LetterData } from "./letter-content";

export type PastedLetter = {
  typeCode: string;
  /** Kosong bila nomornya masih titik-titik. */
  letterNumber: string;
  /** Kosong bila tanggalnya belum lengkap. */
  letterDate: string;
  form: Pick<
    LetterData,
    "lampiran" | "perihal" | "kepada" | "instansi" | "alamat" | "isi_surat" | "penutup"
  > &
    Partial<LetterData>;
  ketua: string;
  sekretaris: string;
  /** Hal yang perlu diperiksa pengguna. */
  notes: string[];
};

const MONTHS =
  "januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember".split(
    "|",
  );
const DATE = new RegExp(`(\\d{1,2})\\s+(${MONTHS.join("|")})\\s+(\\d{4})`, "i");
const BLANK = /^[\s.…_\-/()]*$/;
/** "Bogor, 3 Mei 2026" atau "Bogor, ........ 2026" */
const DATE_LINE = new RegExp(
  `^([A-Z][A-Za-z .'-]{1,40}?),?\\s*(?:\\d{1,2}\\s+(?:${MONTHS.join("|")})|[.…_]{3,}).*\\d{0,4}[.,]?$`,
  "i",
);
const SALAM = /^(dengan hormat|assalamu|salam sejahtera|salam hormat)/i;
const LABEL = /^(nomor|no|lampiran|lamp|perihal|hal)\s*\.?\s*:\s*(.*)$/i;
const DETAIL = /^(hari|tanggal|waktu|pukul|jam|tempat|tema|acara|agenda)\b[^:]{0,20}:/i;
const ROLE =
  /^(ketua|sekretaris|bendahara|pimpinan|direktur|kepala|koordinator|pembina)\b[^.:]{0,40}$/i;
const OURS = /gen-?\s?cb|generasi cerdas/i;
const OTHER_PARTY = /^(mengetahui|menyetujui|tanggapan|disetujui)/i;
const SIGN_START = /^(hormat kami|hormat saya|mengetahui|menyetujui|tanggapan dan persetujuan)/i;

const TYPES: [RegExp, string][] = [
  [/undangan/i, "UND"],
  [/pinjam/i, "PJM"],
  [/permohonan/i, "PMH"],
  [/tugas/i, "TGS"],
  [/rekomendasi/i, "REK"],
  [/keterangan/i, "KET"],
  [/keputusan/i, "KEP"],
];

const isList = (l: string) => BULLET.test(l) || NUMBERED.test(l);

function toISO(text: string) {
  const m = DATE.exec(text);
  if (!m) return "";
  const month = MONTHS.indexOf(m[2].toLowerCase()) + 1;
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** Merapikan spasi antar paragraf, poin, dan judul poin. Kata-katanya tidak diubah. */
export function tidyBody(source: string[]): string {
  const lines = source.filter(Boolean);
  const out: string[] = [];
  let titled = false;
  let inNumbered = false;
  let afterTitle = false;

  lines.forEach((line, i) => {
    const prev = lines[i - 1];
    const next = lines[i + 1] ?? "";
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);

    if (bullet) {
      out.push(`${inNumbered ? "   " : ""}- ${bullet[1]}`);
      afterTitle = false;
      return;
    }
    if (numbered) {
      const [, marker, text] = numbered;
      const digit = /^\d/.test(marker);
      if (/^1[.)]$/.test(marker)) titled = false;
      // Judul poin: pendek, lalu diikuti rincian atau paragraf penjelasnya sendiri.
      const plainNext = !!next && !isList(next) && !HEADING.test(next);
      const explained = plainNext && (titled || /^2[.)]\s/.test(lines[i + 2] ?? ""));
      const isTitle =
        digit && text.length < 80 && !/[.;,:]$/.test(text) && (BULLET.test(next) || explained);
      if (digit) inNumbered = true;
      titled = isTitle;
      afterTitle = isTitle && plainNext;
      out.push(`${marker} ${isTitle && !text.includes("**") ? `**${text}**` : text}`);
      return;
    }
    const heading = HEADING.test(line);
    const tight =
      afterTitle || (DETAIL.test(line) && !!prev && !isList(prev) && !HEADING.test(prev));
    if (out.length && !tight && !HEADING.test(prev ?? "")) out.push("");
    out.push(line);
    if (heading) titled = false;
    if (!afterTitle) inNumbered = false;
    afterTitle = false;
  });
  return out.join("\n");
}

/** "KOPERASI PRASAJA" menjadi "PRASAJA", "PT Maju Jaya Abadi" menjadi "MJA". */
export function codeFromName(name: string): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w && !/^(KOPERASI|PT|CV|UD|YAYASAN|DINAS|KANTOR|DAN|TBK)$/.test(w));
  return words.length === 1
    ? words[0].slice(0, 15)
    : words
        .map((w) => w[0])
        .join("")
        .slice(0, 8);
}

/** Memilah teks surat utuh (dari Word, WhatsApp, atau AI) ke kolom-kolom formulir. */
export function parsePastedLetter(text: string): PastedLetter {
  const notes: string[] = [];
  const lines = text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200b\ufeff]/g, "")
    .split("\n")
    .map((l) =>
      l
        .replace(/[\s\u00a0]+/g, " ")
        .trim()
        .replace(/^#{1,6}\s+/, "")
        .replace(/^\*\*([^*]+)\*\*$/, "$1"),
    )
    .filter((l) => l && !/^(-{3,}|\*{3,}|_{3,}|={3,})$/.test(l));

  // --- Kepala surat ---
  const found: Record<string, string> = {};
  let title = "";
  let place = "";
  let letterDate = "";
  const yth = lines.slice(0, 25).findIndex((l) => /^(kepada\b|yth\b)/i.test(l));
  const salamAt = lines.slice(0, 35).findIndex((l) => SALAM.test(l));
  const headLimit = yth >= 0 ? yth : salamAt >= 0 ? salamAt : Math.min(lines.length, 8);
  let start = 0;
  for (let i = 0; i < headLimit; i++) {
    let line = lines[i];
    const label = LABEL.exec(line);
    if (label) {
      const key = label[1].toLowerCase();
      let value = label[2];
      if (key.startsWith("no")) {
        // Nomor dan tanggal sering sebaris: "015/... Sasak Panjang, 18 Mei 2026".
        const [number, ...rest] = value.split(" ");
        if (DATE.test(value)) {
          value = number;
          line = rest.join(" ");
        } else line = "";
        found.nomor = BLANK.test(value) ? "" : value;
      } else {
        found[key.startsWith("lamp") ? "lampiran" : "perihal"] = BLANK.test(value) ? "" : value;
        line = "";
      }
      start = i + 1;
    } else if (/^SURAT\s[^a-z]+$/.test(line)) {
      title = line;
      start = i + 1;
      continue;
    } else if (
      /^(yayasan )?generasi cerdas beraksi/i.test(line) ||
      /^yayasan gen-?cb$/i.test(line)
    ) {
      start = i + 1; // Sudah ada di kop.
      continue;
    }
    const dated = DATE_LINE.exec(line);
    if (dated) {
      place = dated[1].trim();
      letterDate = toISO(line);
      start = i + 1;
    } else if (yth < 0 && start > 0 && line) break; // Isi surat sudah dimulai.
  }

  // --- Penerima ---
  let kepada = "";
  let instansi = "";
  let alamat = "";
  if (yth >= 0) {
    const to: string[] = [];
    const inline = lines[yth].replace(/^(kepada\s*)?(yth\b)?[\s.:,]*/i, "");
    if (inline) to.push(inline);
    let i = yth + 1;
    for (; i < lines.length && i <= yth + 8; i++) {
      const l = lines[i];
      if (SALAM.test(l) || l.length > 90 || HEADING.test(l)) break;
      if (/^yth\b/i.test(l) && !to.length) {
        const rest = l.replace(/^yth\b[\s.:,]*/i, "");
        if (rest) to.push(rest);
        continue;
      }
      const at = /^di\b[\s\-–:]*(.*)$/i.exec(l);
      if (at) {
        alamat = at[1] || lines[++i] || "";
        i++;
        break;
      }
      to.push(l);
    }
    start = i;
    kepada = to[0] ?? "";
    instansi = to.slice(1).join(", ");
  }

  let salam = "";
  if (SALAM.test(lines[start] ?? "")) salam = lines[start++];

  // --- Tanda tangan: baris-baris pendek di ujung surat ---
  let tailFrom = lines.length;
  while (
    tailFrom > start &&
    lines[tailFrom - 1].length <= 90 &&
    !isList(lines[tailFrom - 1]) &&
    !HEADING.test(lines[tailFrom - 1])
  )
    tailFrom--;
  const signAt = lines.findIndex(
    (l, i) =>
      i >= tailFrom &&
      i >= start &&
      (SIGN_START.test(l) || (DATE_LINE.test(l) && !DETAIL.test(l)) || ROLE.test(l)),
  );
  const tail = signAt >= 0 ? lines.slice(signAt) : [];
  const body = lines.slice(start, signAt >= 0 ? signAt : undefined);

  let ketua = "";
  let sekretaris = "";
  let jabatan = "";
  let partner: { org: string; role: string; name: string } | null = null;
  let org = "";
  let otherParty = false;
  for (let i = 0; i < tail.length; i++) {
    const l = tail[i];
    if (DATE_LINE.test(l)) {
      place = DATE_LINE.exec(l)![1].trim();
      letterDate = toISO(l) || letterDate;
    } else if (OTHER_PARTY.test(l)) {
      otherParty = true;
      org = "";
    } else if (ROLE.test(l)) {
      const role = l.replace(/[\s,]+$/, "");
      const hasName = !!tail[i + 1] && !ROLE.test(tail[i + 1]) && !SIGN_START.test(tail[i + 1]);
      const raw = hasName ? tail[++i].replace(/^\(\s*|\s*\)$/g, "") : "";
      const name = BLANK.test(raw) ? "" : raw;
      if (org ? !OURS.test(org) : otherParty) {
        if (partner)
          notes.push(`Penanda tangan "${role} ${name}" tidak muat, tambahkan di isi surat`);
        else partner = { org, role, name };
      } else if (/^sekretaris/i.test(role)) {
        sekretaris = name;
        if (!name) notes.push("Nama sekretaris belum ada");
      } else {
        ketua = name;
        jabatan = role;
      }
    } else if (!SIGN_START.test(l) && !BLANK.test(l)) {
      org = l.replace(/[\s,]+$/, "");
    }
  }
  const hasSekretaris = tail.some((l) => /^sekretaris/i.test(l));
  if (partner && hasSekretaris)
    notes.push("Format dua pihak hanya memuat ketua, tanda tangan sekretaris tidak ditampilkan");

  // --- Penutup: paragraf terakhir, supaya menempel pada tanda tangan ---
  const closing: string[] = [];
  const takeClosing = () => {
    const last = body[body.length - 1];
    if (body.length > 1 && !isList(last) && !HEADING.test(last) && !DETAIL.test(last))
      closing.unshift(body.pop()!);
  };
  takeClosing();
  if (/^wassalam/i.test(closing[0] ?? "")) takeClosing();

  const perihal = found.perihal || title;
  const typeCode = TYPES.find(([re]) => re.test(`${title} ${perihal}`))?.[1] ?? "LN";
  const titledFormat = yth < 0 && !!TITLED_TYPES[typeCode] && !!title;

  if (!perihal) notes.push("Perihal tidak ditemukan");
  if (yth < 0 && !titledFormat) notes.push("Penerima tidak ditemukan");
  if (!letterDate) notes.push("Tanggal belum lengkap, dipakai tanggal di formulir");
  if (!tail.length) notes.push("Tanda tangan tidak ditemukan");

  return {
    typeCode,
    letterNumber: found.nomor ?? "",
    letterDate,
    ketua,
    sekretaris,
    notes,
    form: {
      judul: titledFormat ? TITLED_TYPES[typeCode] : "",
      judul_atas: titledFormat || title === perihal ? "" : title,
      lampiran: found.lampiran ?? "",
      perihal,
      kepada,
      instansi,
      alamat,
      salam_pembuka: salam,
      isi_surat: tidyBody(body),
      penutup: closing.join("\n"),
      hari: "",
      tanggal_acara: "",
      jam: "",
      tempat: "",
      tempat_surat: place,
      jabatan: jabatan || "Ketua",
      ...(tail.length
        ? {
            ttd_mode: partner ? "ketua_mitra" : hasSekretaris ? "sekretaris_ketua" : "ketua",
            mitra_instansi: partner?.org ?? "",
            mitra_jabatan: partner?.role ?? "",
            mitra_nama: partner?.name ?? "",
          }
        : {}),
    },
  };
}

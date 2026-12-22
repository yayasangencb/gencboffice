export type SignMode = "sekretaris_ketua" | "ketua" | "ketua_mitra" | "tanpa";

export type LetterData = {
  letter_number: string;
  letter_date: string;
  lampiran: string;
  perihal: string;
  kepada: string;
  instansi: string;
  alamat: string;
  isi_surat: string;
  hari: string;
  tanggal_acara: string;
  jam: string;
  tempat: string;
  tempat_surat?: string;
  penutup: string;
  ketua_name: string;
  sekretaris_name: string;
  jabatan: string;
  ttd_ketua_url: string;
  ttd_sekretaris_url: string;
  extra_logo_url?: string;
  qr_data_url?: string;
  // Kolom di bawah hanya ada di payload, jadi bisa kosong pada arsip lama.
  /** Terisi = format berjudul di tengah (SURAT TUGAS, dst). Kosong = surat biasa dengan Kepada Yth. */
  judul?: string;
  /** Judul di tengah atas untuk surat biasa yang tetap memakai Kepada Yth. */
  judul_atas?: string;
  salam_pembuka?: string;
  /** Kode kegiatan pada nomor surat (EXT, MTQ). */
  kode_nomor?: string;
  ttd_mode?: SignMode;
  mitra_instansi?: string;
  mitra_jabatan?: string;
  mitra_nama?: string;
  kop_semua?: boolean;
  font_size?: number;
  line_height?: number;
};

export const PAGE_BREAK = "[halaman baru]";

/** Ukuran halaman dalam mm, dipakai bersama oleh pratinjau, PDF, dan Word. */
export const PAGE = {
  width: 210,
  height: 297,
  marginX: 22,
  /** Awal isi pada halaman ber-kop (tinggi kop 49 mm + jarak). */
  topWithHeader: 55,
  topPlain: 24,
  /** Batas bawah isi, tepat di atas ornamen gelombang. */
  bottom: 262,
} as const;

/** QR verifikasi di halaman terakhir (mm): di logo samar kanan bawah, di bawah batas isi surat. */
export const QR_BOX = { size: 22, left: 167.4, top: 263.5 } as const;

export const MM = 96 / 25.4;

export type Run = { text: string; bold: boolean };

export type TextBlock = {
  type: "text";
  kind: "paragraph" | "heading" | "list";
  runs: Run[];
  marker?: string;
  level: number;
  gap: number;
  keepNext?: boolean;
  /** Potongan lanjutan dari halaman sebelumnya (penanda daftar tidak diulang). */
  continued?: boolean;
  /** Masih bersambung ke halaman berikutnya (baris terakhir tetap rata kanan-kiri). */
  continues?: boolean;
};

export type Block =
  | TextBlock
  | { type: "opening" | "event" | "signature"; gap: number; keepNext?: boolean }
  | { type: "break"; gap: number; keepNext?: false };

export function parseRuns(text: string): Run[] {
  return text
    .split(/(\*\*.+?\*\*)/g)
    .filter(Boolean)
    .map((part) =>
      /^\*\*.+\*\*$/.test(part)
        ? { text: part.slice(2, -2), bold: true }
        : { text: part, bold: false },
    );
}

export const HEADING = /^[IVX]+\.\s+[^a-z]+$/;
export const NUMBERED = /^(\d{1,2}[.)]|[a-z][.)])\s+(.+)$/;
export const BULLET = /^(?:[•●◦▪\-–*]|o)\s+(.+)$/;

/** Mengubah teks isi surat menjadi blok: judul bagian, daftar bernomor, poin, dan paragraf. */
export function parseBody(text: string): Block[] {
  const blocks: Block[] = [];
  let blanks = 0;
  let inNumbered = false;

  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      blanks++;
      continue;
    }
    const gap = blanks ? 12 + (blanks - 1) * 20 : 0;
    blanks = 0;

    if (line.toLowerCase() === PAGE_BREAK) {
      blocks.push({ type: "break", gap: 0 });
      continue;
    }

    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);

    if (bullet) {
      blocks.push({
        type: "text",
        kind: "list",
        marker: "•",
        level: inNumbered ? 1 : 0,
        runs: parseRuns(bullet[1]),
        gap,
      });
    } else if (numbered) {
      const isLetter = /^[a-z]/.test(numbered[1]);
      blocks.push({
        type: "text",
        kind: "list",
        marker: numbered[1],
        level: isLetter && inNumbered ? 1 : 0,
        runs: parseRuns(numbered[2]),
        gap,
      });
      if (!isLetter) inNumbered = true;
    } else if (HEADING.test(line)) {
      inNumbered = false;
      blocks.push({
        type: "text",
        kind: "heading",
        level: 0,
        runs: [{ text: line.replace(/\*\*/g, ""), bold: true }],
        gap: Math.max(gap, blocks.length ? 10 : 0),
        keepNext: true,
      });
    } else {
      inNumbered = false;
      blocks.push({ type: "text", kind: "paragraph", level: 0, runs: parseRuns(line), gap });
    }
  }

  // Poin berjudul ("1. Izin Lahan" lalu paragraf penjelas): paragrafnya menjorok sejajar judul.
  let explained = false;
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1];
    const next = blocks[i + 1];
    if (b.type !== "text" || b.kind === "heading") {
      explained = false;
      return;
    }
    if (b.kind !== "paragraph") return;
    const underItem =
      !b.gap && prev?.type === "text" && prev.kind === "list" && /^\d/.test(prev.marker ?? "");
    const nextIsSecond =
      next?.type === "text" && next.kind === "list" && /^2[.)]$/.test(next.marker ?? "");
    if (underItem && (explained || nextIsSecond)) {
      b.level = 1;
      explained = true;
    } else explained = false;
  });

  // Judul poin ("1. Perawatan Jalan") jangan terpisah dari rinciannya.
  blocks.forEach((b, i) => {
    const next = blocks[i + 1];
    if (b.type !== "text" || b.kind !== "list" || next?.type !== "text") return;
    const short = b.runs.reduce((n, r) => n + r.text.length, 0) < 70;
    const nextIsSibling = next.kind === "list" && next.level === b.level;
    if (short && b.marker !== "•" && !nextIsSibling && next.kind !== "heading") b.keepNext = true;
  });

  return blocks;
}

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/** Baris "di" sudah dicetak template, jadi awalan "di" yang ikut diketik dibuang. */
export const addressLine = (alamat: string) => alamat.trim().replace(/^di\s+/i, "");

export function hasEventDetails(d: LetterData) {
  return !!(d.hari || d.tanggal_acara || d.jam || d.tempat);
}

export function buildBlocks(d: LetterData): Block[] {
  const blocks: Block[] = [{ type: "opening", gap: 0 }];
  const body = parseBody(d.isi_surat || "");

  // Arsip lama tidak menyimpan salam; bawaannya "Dengan hormat,". Lewati bila isi sudah memuatnya.
  const salam = (d.salam_pembuka ?? "Dengan hormat,").trim();
  const firstLine = d.isi_surat?.trim().split("\n")[0] ?? "";
  if (salam && !d.judul && normalize(firstLine) !== normalize(salam)) {
    blocks.push({
      type: "text",
      kind: "paragraph",
      level: 0,
      runs: [{ text: salam, bold: false }],
      gap: 18,
      keepNext: true,
    });
    if (body[0]) body[0].gap = 8;
  } else if (body[0]) {
    body[0].gap = 18;
  }
  blocks.push(...body);

  if (hasEventDetails(d)) blocks.push({ type: "event", gap: 12 });

  const mode = d.ttd_mode ?? "sekretaris_ketua";
  const penutup = (d.penutup || "").trim();
  if (penutup) {
    penutup.split(/\n+/).forEach((line, i) =>
      blocks.push({
        type: "text",
        kind: "paragraph",
        level: 0,
        runs: parseRuns(line.trim()),
        gap: i ? 0 : 14,
        // Tanda tangan tidak boleh berdiri sendirian di halaman baru.
        keepNext: mode !== "tanpa",
      }),
    );
  }
  if (mode !== "tanpa") blocks.push({ type: "signature", gap: 28 });
  return blocks;
}

function sliceRuns(runs: Run[], start: number, end: number): Run[] {
  const out: Run[] = [];
  let pos = 0;
  for (const r of runs) {
    const text = r.text.slice(Math.max(0, start - pos), Math.max(0, end - pos));
    if (text) out.push({ ...r, text });
    pos += r.text.length;
  }
  return out;
}

/** Hasil ukur satu blok. `lines` = posisi karakter akhir tiap baris (null bila baris jatuh di tengah kata). */
export type Measured = { height: number; lines?: (number | null)[] };

/**
 * Membagi blok ke halaman A4. `measure` dipanggil per indeks blok, `lineHeight` dalam px,
 * `capacity(page)` mengembalikan tinggi ruang isi halaman tersebut dalam px.
 */
export function paginate(
  blocks: Block[],
  measure: (index: number) => Measured,
  lineHeight: number,
  capacity: (page: number) => number,
): Block[][] {
  const pages: Block[][] = [[]];
  let used = 0;
  const EPS = 0.5;
  const newPage = () => {
    pages.push([]);
    used = 0;
  };
  const push = (b: Block, height: number) => {
    const page = pages[pages.length - 1];
    used += (page.length ? b.gap : 0) + height;
    page.push(b);
  };
  /** Tinggi minimum yang harus ikut di halaman yang sama setelah blok i. */
  const chain = (i: number): number => {
    const next = blocks[i + 1];
    if (!blocks[i].keepNext || !next || next.type === "break") return 0;
    const h = measure(i + 1).height;
    const min = next.type === "text" && !next.keepNext ? Math.min(h, 2 * lineHeight) : h;
    return next.gap + min + chain(i + 1);
  };

  blocks.forEach((block, i) => {
    if (block.type === "break") {
      if (pages[pages.length - 1].length) newPage();
      return;
    }
    const m = measure(i);
    const cap = () => capacity(pages.length - 1);
    const room = () => cap() - used - (pages[pages.length - 1].length ? block.gap : 0);
    const tail = chain(i);

    if (m.height + tail <= room() + EPS) return push(block, m.height);

    // Seluruh rangkaian muat di halaman kosong: pindahkan utuh bila blok ini memang harus menempel.
    if (tail && pages[pages.length - 1].length && m.height + tail <= capacity(pages.length)) {
      newPage();
      return push(block, m.height);
    }
    if (m.height <= room() + EPS) return push(block, m.height);

    if (block.type === "text" && m.lines) {
      const lines = m.lines;
      const length = block.runs.reduce((n, r) => n + r.text.length, 0);
      let line = 0;
      let start = 0;
      while (line < lines.length) {
        const remaining = lines.length - line;
        const fit = Math.floor((room() + EPS) / lineHeight);
        const part = { ...block, gap: line ? 0 : block.gap, continued: line > 0 };
        if (remaining <= fit) {
          push({ ...part, runs: sliceRuns(block.runs, start, length) }, remaining * lineHeight);
          return;
        }
        // Minimal dua baris di tiap sisi potongan.
        let take = Math.min(fit, remaining - 2);
        while (take >= 2 && lines[line + take - 1] == null) take--;
        if (take >= 2) {
          const end = lines[line + take - 1] as number;
          push(
            { ...part, runs: sliceRuns(block.runs, start, end), continues: true },
            take * lineHeight,
          );
          line += take;
          start = end;
          while (start < length && sliceRuns(block.runs, start, start + 1)[0]?.text === " ")
            start++;
        } else if (!pages[pages.length - 1].length) {
          push({ ...part, runs: sliceRuns(block.runs, start, length) }, remaining * lineHeight);
          return;
        }
        newPage();
      }
      return;
    }

    if (pages[pages.length - 1].length) newPage();
    push(block, m.height);
  });

  if (pages.length > 1 && !pages[pages.length - 1].length) pages.pop();
  return pages;
}

/** Kerangka isi per jenis surat. Bagian dalam kurung siku harus diganti pengguna. */
export const LETTER_TEMPLATES: Record<string, { perihal: string; isi: string }> = {
  UND: {
    perihal: "Undangan [nama kegiatan]",
    isi: "Sehubungan dengan akan dilaksanakannya [nama kegiatan], kami mengundang Bapak/Ibu/Saudara untuk hadir pada kegiatan tersebut yang akan diselenggarakan pada:",
  },
  PMH: {
    perihal: "Permohonan [hal yang dimohon]",
    isi: "Sehubungan dengan pelaksanaan [nama kegiatan] oleh Yayasan Generasi Cerdas Beraksi, kami mengajukan permohonan [hal yang dimohon].\n\nAdapun kebutuhan yang kami ajukan adalah sebagai berikut:\n1. [kebutuhan pertama]\n2. [kebutuhan kedua]\n\nBesar harapan kami agar permohonan ini dapat dikabulkan.",
  },
  PJM: {
    perihal: "Peminjaman [barang/tempat]",
    isi: "Sehubungan dengan pelaksanaan [nama kegiatan], kami bermaksud meminjam perlengkapan berikut:\n1. [barang], sebanyak [jumlah]\n2. [barang], sebanyak [jumlah]\n\nPeminjaman direncanakan mulai [tanggal pinjam] sampai dengan [tanggal kembali]. Kami bertanggung jawab atas keutuhan dan pengembalian barang tersebut tepat waktu.",
  },
  TGS: {
    perihal: "Penugasan [nama kegiatan]",
    isi: "Pengurus Yayasan Generasi Cerdas Beraksi dengan ini menugaskan:\n\n1. [nama], sebagai [jabatan]\n2. [nama], sebagai [jabatan]\n\nUntuk melaksanakan [uraian tugas]. Surat tugas ini berlaku sejak [tanggal mulai] sampai dengan [tanggal selesai].",
  },
  REK: {
    perihal: "Rekomendasi [nama]",
    isi: "Yayasan Generasi Cerdas Beraksi dengan ini memberikan rekomendasi kepada [nama], [jabatan/status], untuk [tujuan rekomendasi].\n\nSelama bergabung bersama kami, yang bersangkutan menunjukkan [uraian penilaian].",
  },
  KET: {
    perihal: "Keterangan [hal]",
    isi: "Yang bertanda tangan di bawah ini, pengurus Yayasan Generasi Cerdas Beraksi, menerangkan bahwa [nama], [jabatan/status], adalah benar [isi keterangan].\n\nSurat keterangan ini dibuat untuk keperluan [keperluan].",
  },
  KEP: {
    perihal: "[hal yang ditetapkan]",
    isi: "**Menimbang:**\na. bahwa [pertimbangan pertama];\nb. bahwa [pertimbangan kedua].\n\n**Mengingat:**\n1. Anggaran Dasar dan Anggaran Rumah Tangga Yayasan Generasi Cerdas Beraksi.\n\n**MEMUTUSKAN**\n\n**Menetapkan:**\n1. [ketetapan pertama].\n2. [ketetapan kedua].\n3. Keputusan ini berlaku sejak tanggal ditetapkan.",
  },
  LN: { perihal: "[perihal surat]", isi: "[isi surat]" },
};

/** Jenis surat yang lazimnya memakai judul di tengah, bukan "Kepada Yth". */
export const TITLED_TYPES: Record<string, string> = {
  TGS: "SURAT TUGAS",
  REK: "SURAT REKOMENDASI",
  KET: "SURAT KETERANGAN",
  KEP: "SURAT KEPUTUSAN",
};

export function findPlaceholders(...texts: string[]): string[] {
  const found = texts.join("\n").match(/\[[^\]\n]+\]/g) ?? [];
  return [...new Set(found)].filter((p) => p.toLowerCase() !== PAGE_BREAK);
}

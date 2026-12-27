import { z } from "zod";

const text = z.string();

export const proposalSchema = z.object({
  judul: text,
  keterangan: text,
  tema: text,
  tanggal: text,
  waktu: text,
  tempat: text,
  lokasi: text,
  latar: text,
  tujuan: text,
  sasaran: text,
  kegiatan: z.array(z.object({ nama: text, ketentuan: text, teknis: text })),
  tambahan: z.array(z.object({ judul: text, isi: text })),
  rundown: z.array(z.object({ waktu: text, acara: text })),
  panitia: z.array(z.object({ jabatan: text, nama: text })),
  anggaran: z.array(z.object({ uraian: text, volume: text, satuan: text, harga: text })),
  penutup: text,
  tempatTanggal: text,
  ttd: z.array(z.object({ jabatan: text, nama: text })),
});

export type Proposal = z.infer<typeof proposalSchema>;

const LOKASI = "Desa Sasak Panjang, Kecamatan Tajurhalang, Kabupaten Bogor";

export const emptyProposal = (): Proposal => ({
  judul: "",
  keterangan: "",
  tema: "",
  tanggal: "",
  waktu: "",
  tempat: "",
  lokasi: LOKASI,
  latar: "",
  tujuan: "",
  sasaran: "",
  kegiatan: [{ nama: "", ketentuan: "", teknis: "" }],
  tambahan: [],
  rundown: [{ waktu: "", acara: "" }],
  panitia: ["Ketua Pelaksana", "Sekretaris", "Bendahara"].map((jabatan) => ({ jabatan, nama: "" })),
  anggaran: [{ uraian: "", volume: "", satuan: "", harga: "" }],
  penutup:
    "Demikian proposal kegiatan ini dibuat sebagai acuan pelaksanaan kegiatan. Besar harapan kami agar kegiatan ini dapat terlaksana dengan baik serta mendapat dukungan dari berbagai pihak.\nAtas perhatian dan dukungannya kami ucapkan terima kasih.",
  tempatTanggal: "",
  ttd: ["Ketua Pelaksana", "Sekretaris"].map((jabatan) => ({ jabatan, nama: "" })),
});

/** Proposal MTQ 2026, contoh awal yang tinggal diubah. */
export const exampleProposal = (): Proposal => ({
  ...emptyProposal(),
  judul: "Musabaqoh Tilawatil Qur’an",
  keterangan: "MTQ Tingkat Desa Sasak Panjang",
  tema: "Mewujudkan Generasi Qur’ani, Cerdas, dan Berakhlak Mulia melalui Al-Qur’an",
  tanggal: "16 Juni 2026",
  tempat: "Aula Desa Sasak Panjang",
  latar: [
    "Musabaqoh Tilawatil Qur’an (MTQ) merupakan salah satu kegiatan Islami yang memiliki peran penting dalam membentuk generasi muda yang cinta terhadap Al-Qur’an. Kegiatan ini tidak hanya menjadi ajang perlombaan membaca Al-Qur’an, tetapi juga menjadi sarana pembinaan mental, spiritual, dan karakter Islami bagi anak-anak serta remaja.",
    "Di era modern saat ini, tantangan generasi muda semakin kompleks sehingga diperlukan wadah kegiatan positif yang mampu menanamkan nilai-nilai keislaman sejak dini. Melalui kegiatan MTQ, diharapkan peserta dapat meningkatkan kemampuan membaca, menghafal, dan memahami Al-Qur’an dengan baik dan benar.",
    "Selain sebagai ajang pembinaan, kegiatan ini juga menjadi momentum launching Generasi Cerdas Beraksi (GEN-CB), sebuah komunitas yang bergerak di bidang pendidikan, sosial, dan keagamaan dengan fokus utama pada pengembangan karakter generasi muda yang cerdas, aktif, dan berakhlak mulia.",
    "Oleh karena itu, Generasi Cerdas Beraksi (GEN-CB) berinisiatif menyelenggarakan kegiatan Musabaqoh Tilawatil Qur’an (MTQ) Tingkat Desa Sasak Panjang Tahun 2026 sebagai bentuk kontribusi nyata dalam menciptakan generasi Qur’ani di lingkungan masyarakat.",
  ].join("\n"),
  tujuan: [
    "Menanamkan kecintaan generasi muda terhadap Al-Qur’an sejak dini.",
    "Mengembangkan kemampuan tilawah dan hafalan Al-Qur’an peserta.",
    "Menjadi wadah pembinaan bakat dan potensi anak-anak serta remaja desa.",
    "Mempersiapkan peserta terbaik untuk mengikuti MTQ tingkat kecamatan.",
    "Memperkenalkan Generasi Cerdas Beraksi (GEN-CB) kepada masyarakat luas.",
  ].join("\n"),
  sasaran:
    "Sasaran kegiatan ini adalah anak-anak dan remaja usia 5–22 tahun di wilayah Desa Sasak Panjang dan sekitarnya dengan target peserta sebanyak ±75 peserta.",
  kegiatan: [
    {
      nama: "Tilawah Qur’an",
      ketentuan: "Maksimal 13 tahun & maksimal 22 tahun",
      teknis:
        "Peserta membacakan ayat Al-Qur’an dengan durasi 5–7 menit. Maqra disiapkan oleh masing-masing peserta. Penilaian meliputi tajwid, lagu, suara, dan adab.",
    },
    {
      nama: "Hifdzil Qur’an",
      ketentuan: "Maksimal 13 tahun & maksimal 18 tahun",
      teknis:
        "Kategori anak membawakan hafalan Juz 30, sedangkan kategori remaja membawakan hafalan Juz 1–5 dengan sistem sambung ayat.",
    },
    {
      nama: "Murottal Qur’an",
      ketentuan: "Usia 5–10 tahun",
      teknis:
        "Peserta membacakan Al-Qur’an dengan tartil menggunakan irama murottal. Penilaian berfokus pada ketepatan tajwid, kelancaran, dan variasi lagu.",
    },
    {
      nama: "Adzan",
      ketentuan: "Usia 7–12 tahun (Putra)",
      teknis:
        "Khusus peserta putra dengan jenis adzan Shubuh. Penilaian meliputi tajwid, suara, irama, dan adab.",
    },
  ],
  tambahan: [
    {
      judul: "Sistem Penilaian",
      isi: "Penilaian dilakukan oleh dewan juri yang kompeten dan berpengalaman di bidang Al-Qur’an dengan memperhatikan beberapa aspek utama seperti:\n- Tajwid\n- Irama/Lagu\n- Suara\n- Kelancaran\n- Adab dan penampilan\nPenilaian dilakukan secara objektif dan transparan untuk menentukan peserta terbaik pada setiap cabang lomba.",
    },
  ],
  rundown: [
    { waktu: "07.00 – 07.30", acara: "Registrasi Peserta" },
    { waktu: "07.30 – 09.00", acara: "Pembukaan, Sambutan & Launching GEN-CB" },
    { waktu: "09.00 – 12.00", acara: "Lomba Sesi 1" },
    { waktu: "12.00 – 13.00", acara: "ISHOMA" },
    { waktu: "13.00 – 15.30", acara: "Lomba Sesi 2 & Rekap Nilai" },
    { waktu: "15.30 – 16.00", acara: "Pengumuman Pemenang & Penutupan" },
  ],
  penutup:
    "Demikian proposal kegiatan Musabaqoh Tilawatil Qur’an (MTQ) Tingkat Desa Sasak Panjang Tahun 2026 ini dibuat sebagai acuan pelaksanaan kegiatan. Besar harapan kami agar kegiatan ini dapat terlaksana dengan baik serta mendapat dukungan dari berbagai pihak demi terciptanya generasi Qur’ani yang cerdas dan berakhlak mulia.\nAtas perhatian dan dukungannya kami ucapkan terima kasih.",
});

export type Block =
  | { kind: "bab" | "sub" | "teks" | "tema"; text: string }
  | { kind: "angka" | "butir"; items: string[] }
  | { kind: "tabel"; head?: string[]; rows: string[][]; widths: number[]; right?: number[] }
  | { kind: "ttd"; tempatTanggal: string; rows: Proposal["ttd"] };

export const lines = (s: string) => s.split("\n").flatMap((l) => (l.trim() ? [l.trim()] : []));

/** "1.500.000" atau "Rp1.500.000" menjadi 1500000. */
export const rupiahValue = (s: string) =>
  Number(
    s
      .trim()
      .replace(/[.,]\d{1,2}$/, "")
      .replace(/\D/g, ""),
  );
/** Volume boleh desimal: "1,5" atau "1.5". Titik diikuti tiga angka berarti ribuan. */
const volumeValue = (s: string) =>
  Number(
    s
      .trim()
      .replace(/\.(?=\d{3}(\D|$))/g, "")
      .replace(",", "."),
  ) || 0;
export const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID", { maximumFractionDigits: 0 })}`;

type BudgetRow = Proposal["anggaran"][number];
export const budgetAmount = (r: BudgetRow) =>
  Math.round((r.volume.trim() ? volumeValue(r.volume) : 1) * rupiahValue(r.harga));
export const budgetTotal = (rows: BudgetRow[]) => rows.reduce((n, r) => n + budgetAmount(r), 0);

const filled = <T extends object>(rows: T[]) =>
  rows.filter((r) => Object.values(r).some((v) => String(v).trim()));

/** Isi proposal setelah sampul. Dipakai pratinjau dan Word, bagian yang kosong tidak ikut. */
export function proposalBlocks(p: Proposal): Block[] {
  const out: Block[] = [];
  const bab = (text: string, blocks: Block[]) => {
    if (blocks.length) out.push({ kind: "bab", text }, ...blocks);
  };
  const teks = (s: string): Block[] => lines(s).map((text) => ({ kind: "teks", text }));

  bab("Latar Belakang", teks(p.latar));
  const tujuan = lines(p.tujuan);
  bab(
    "Tujuan Kegiatan",
    tujuan.length
      ? [
          { kind: "teks", text: "Kegiatan ini bertujuan untuk:" },
          { kind: "angka", items: tujuan },
        ]
      : [],
  );
  bab("Tema Kegiatan", p.tema.trim() ? [{ kind: "tema", text: `“${p.tema.trim()}”` }] : []);
  bab("Nama Kegiatan", teks([p.judul, p.keterangan].filter((s) => s.trim()).join(", ")));

  const jadwal = [
    ["Tanggal", p.tanggal],
    ["Waktu", p.waktu],
    ["Tempat", p.tempat],
  ].filter(([, v]) => v.trim());
  bab(
    "Waktu dan Tempat Pelaksanaan",
    jadwal.length ? [{ kind: "tabel", rows: jadwal, widths: [2400, 7012] }] : [],
  );
  bab("Sasaran Peserta", teks(p.sasaran));

  const kegiatan = filled(p.kegiatan);
  bab(
    "Bentuk Kegiatan",
    kegiatan.length
      ? [
          {
            kind: "tabel",
            head: ["Kegiatan", "Ketentuan"],
            rows: kegiatan.map((k) => [k.nama, k.ketentuan]),
            widths: [3600, 5812],
          },
        ]
      : [],
  );
  bab(
    "Teknis Pelaksanaan",
    kegiatan.flatMap((k): Block[] =>
      k.teknis.trim() ? [{ kind: "sub", text: k.nama }, ...teks(k.teknis)] : [],
    ),
  );

  for (const t of filled(p.tambahan)) {
    const isi: Block[] = [];
    for (const l of lines(t.isi)) {
      const last = isi.at(-1);
      if (!/^[-•]\s/.test(l)) isi.push({ kind: "teks", text: l });
      else if (last?.kind === "butir") last.items.push(l.slice(2).trim());
      else isi.push({ kind: "butir", items: [l.slice(2).trim()] });
    }
    bab(t.judul.trim() || "Bagian Tambahan", isi);
  }

  const rundown = filled(p.rundown);
  bab(
    "Rundown Acara",
    rundown.length
      ? [
          {
            kind: "tabel",
            head: ["Waktu", "Kegiatan"],
            rows: rundown.map((r) => [r.waktu, r.acara]),
            widths: [2400, 7012],
          },
        ]
      : [],
  );
  const panitia = p.panitia.filter((r) => r.nama.trim());
  bab(
    "Susunan Panitia",
    panitia.length
      ? [
          {
            kind: "tabel",
            head: ["Jabatan", "Nama"],
            rows: panitia.map((r) => [r.jabatan, r.nama]),
            widths: [3600, 5812],
          },
        ]
      : [],
  );
  const anggaran = filled(p.anggaran);
  bab(
    "Rencana Anggaran Biaya",
    anggaran.length
      ? [
          {
            kind: "tabel",
            head: ["Uraian", "Volume", "Harga satuan", "Jumlah"],
            rows: [
              ...anggaran.map((r) => [
                r.uraian,
                `${r.volume} ${r.satuan}`.trim(),
                rupiah(rupiahValue(r.harga)),
                rupiah(budgetAmount(r)),
              ]),
              ["Total", "", "", rupiah(budgetTotal(anggaran))],
            ],
            widths: [3812, 1800, 1900, 1900],
            right: [1, 2, 3],
          },
        ]
      : [],
  );
  bab("Penutup", teks(p.penutup));
  const ttd = p.ttd.filter((r) => r.nama.trim());
  if (ttd.length) out.push({ kind: "ttd", tempatTanggal: p.tempatTanggal.trim(), rows: ttd });
  return out;
}

export const proposalYear = (p: Proposal) => /\b20\d{2}\b/.exec(p.tanggal)?.[0] ?? "";

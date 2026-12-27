import JSZip from "jszip";

const kids = (el: Element | undefined, name: string) =>
  el ? [...el.children].filter((c) => c.localName === name) : [];
const val = (el: Element | undefined) => el?.getAttribute("w:val") ?? "";

type Level = { bullet: boolean; format: string; text: string };

/** Penomoran otomatis Word tidak tersimpan sebagai teks, jadi dibaca dari numbering.xml. */
function readLevels(xml: Document | null): Map<string, Level> {
  const levels = new Map<string, Level>();
  if (!xml) return levels;
  const root = xml.documentElement;
  const abstracts = new Map(
    kids(root, "abstractNum").map((a) => [a.getAttribute("w:abstractNumId"), a]),
  );
  for (const num of kids(root, "num")) {
    const abstract = abstracts.get(val(kids(num, "abstractNumId")[0])) ?? undefined;
    for (const lvl of kids(abstract, "lvl")) {
      const format = val(kids(lvl, "numFmt")[0]);
      levels.set(`${num.getAttribute("w:numId")}/${lvl.getAttribute("w:ilvl")}`, {
        bullet: format === "bullet",
        format,
        text: val(kids(lvl, "lvlText")[0]),
      });
    }
  }
  return levels;
}

function paragraphLines(p: Element): string[] {
  let text = "";
  const walk = (el: Element) => {
    for (const c of el.children) {
      if (c.localName === "t") text += c.textContent ?? "";
      else if (c.localName === "tab") text += "\t";
      else if (c.localName === "br" || c.localName === "cr") text += "\n";
      // Teks yang sudah dihapus lewat Track Changes, salinan cadangan, dan kode field dilewati.
      else if (!["del", "Fallback", "pPr", "rPr"].includes(c.localName)) walk(c);
    }
  };
  walk(p);
  return text.split("\n").map((l) => l.trim());
}

/** Isi teks sebuah .docx, satu paragraf per baris, termasuk nomor dan poin daftar. */
export async function readDocx(file: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(file).catch(() => null);
  const parse = async (name: string) => {
    const xml = await zip?.file(name)?.async("string");
    return xml ? new DOMParser().parseFromString(xml, "application/xml") : null;
  };
  const doc = await parse("word/document.xml");
  if (!doc) throw new Error("Berkas ini bukan dokumen Word (.docx) yang bisa dibaca");
  const levels = readLevels(await parse("word/numbering.xml"));
  const counters = new Map<string, number>();

  const paragraph = (p: Element): string[] => {
    const lines = paragraphLines(p);
    const numPr = kids(kids(p, "pPr")[0], "numPr")[0];
    if (!numPr || !lines[0]) return lines;
    const id = val(kids(numPr, "numId")[0]);
    const depth = Number(val(kids(numPr, "ilvl")[0]) || 0);
    const level = levels.get(`${id}/${depth}`);
    if (!level) return lines;
    if (level.bullet) return [`- ${lines[0]}`, ...lines.slice(1)];
    const key = `${id}/${depth}`;
    const n = (counters.get(key) ?? 0) + 1;
    counters.set(key, n);
    for (const k of counters.keys()) {
      const [other, d] = k.split("/");
      if (other === id && Number(d) > depth) counters.delete(k);
    }
    const mark = /letter/i.test(level.format)
      ? String.fromCharCode((/upper/i.test(level.format) ? 64 : 96) + (((n - 1) % 26) + 1))
      : String(n);
    return [`${mark}${level.text.endsWith(")") ? ")" : "."} ${lines[0]}`, ...lines.slice(1)];
  };

  const blocks = (parent: Element): string[] =>
    [...parent.children].flatMap((el) => {
      if (el.localName === "p") return paragraph(el);
      if (el.localName === "tbl") return table(el);
      return ["sdt", "sdtContent", "ins"].includes(el.localName) ? blocks(el) : [];
    });

  const table = (tbl: Element): string[] => {
    const rows = kids(tbl, "tr").map((tr) =>
      kids(tr, "tc").map((tc) => blocks(tc).filter(Boolean)),
    );
    const isDetail = rows.some((r) => r.some((c) => /^:|:$/.test(c[0] ?? "")));
    if (isDetail) return rows.map((r) => r.flat().join(" "));
    // Tabel tanda tangan: baca per kolom supaya jabatan bertemu nama di bawahnya.
    const width = Math.max(0, ...rows.map((r) => r.length));
    return Array.from({ length: width }, (_, i) => rows.flatMap((r) => r[i] ?? [])).flat();
  };

  const body = doc.getElementsByTagName("w:body")[0];
  return (body ? blocks(body) : [])
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Satu berkas sering memuat banyak surat; setiap surat dimulai dari baris "Nomor :". */
export function splitLetters(text: string): string[] {
  const lines = text.split("\n");
  const starts: number[] = [];
  lines.forEach((l, i) => {
    if (!/^(nomor|no)\s*\.?\s*:/i.test(l.trim())) return;
    // Judul seperti "SURAT TUGAS" berada tepat di atas nomornya.
    let at = i;
    for (let j = i - 1; j >= 0 && j >= i - 3; j--) {
      if (/^SURAT\s[^a-z]+$/.test(lines[j].trim())) at = j;
      else if (lines[j].trim()) break;
    }
    starts.push(at);
  });
  if (starts.length < 2) return [text];
  starts[0] = 0;
  return starts.map((s, i) =>
    lines
      .slice(s, starts[i + 1])
      .join("\n")
      .trim(),
  );
}

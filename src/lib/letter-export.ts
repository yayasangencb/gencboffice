import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  FrameAnchorType,
  Header,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalPositionRelativeFrom,
  WidthType,
} from "docx";
import { formatIdDate } from "@/lib/brand";
import { PAGE, QR_BOX, addressLine, buildBlocks, type LetterData } from "@/lib/letter-content";
import type { Organization } from "@/lib/org";
import headerImg from "@/assets/letter-header.png";
import footerImg from "@/assets/letter-footer.png";

type LoadedImage = { png: string; jpeg: string; width: number; height: number };

/** Memuat gambar dan menormalkannya (apa pun format aslinya) menjadi PNG dan JPEG. */
export async function loadImage(url: string): Promise<LoadedImage> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gambar gagal dimuat (${res.status})`);
  const objectUrl = URL.createObjectURL(await res.blob());
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    // 2480 piksel = lebar A4 pada 300 dpi.
    const ratio = Math.min(1, 2480 / img.naturalWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * ratio);
    canvas.height = Math.round(img.naturalHeight * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL("image/png");
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return {
      png,
      jpeg: canvas.toDataURL("image/jpeg", 0.92),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function dataUrlBytes(dataUrl: string): Uint8Array {
  return Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
}

const twip = (mm: number) => Math.round((mm / 25.4) * 1440);
const emu = (mm: number) => Math.round(mm * 36000);
const px = (mm: number) => Math.round((mm / 25.4) * 96);
const pxToTwip = (v: number) => Math.round(v * 15);

const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_BORDERS = {
  top: NONE,
  bottom: NONE,
  left: NONE,
  right: NONE,
  insideHorizontal: NONE,
  insideVertical: NONE,
};
const NO_MARGINS = { top: 0, bottom: 0, left: 0, right: 0 };
const CONTENT = twip(PAGE.width - PAGE.marginX * 2);

/** Word: kop dan ornamen di header/footer, isi berupa teks asli sehingga Word membagi halaman sendiri. */
export async function generateLetterDocx(data: LetterData): Promise<Blob> {
  const optional = (url?: string) =>
    url ? loadImage(url).catch(() => null) : Promise.resolve(null);
  const [kop, wave, ttdKetua, ttdSekretaris, qr] = await Promise.all([
    loadImage(headerImg),
    loadImage(footerImg),
    optional(data.ttd_ketua_url),
    optional(data.ttd_sekretaris_url),
    optional(data.qr_data_url),
  ]);

  const size = (data.font_size ?? 12) * 2;
  const line = Math.round((data.line_height ?? 1.5) * (data.font_size ?? 12) * 20);
  const spacing = (gap = 0) => ({
    before: pxToTwip(gap),
    after: 0,
    line,
    lineRule: LineRuleType.EXACT,
  });
  const run = (text: string, bold = false, extra: object = {}) =>
    new TextRun({ text, bold, size, font: "Times New Roman", ...extra });
  type Align = (typeof AlignmentType)[keyof typeof AlignmentType];
  const p = (
    text: string,
    o: {
      bold?: boolean;
      align?: Align;
      gap?: number;
      underline?: boolean;
      keepNext?: boolean;
      indent?: number;
    } = {},
  ) =>
    new Paragraph({
      alignment: o.align,
      spacing: spacing(o.gap),
      keepNext: o.keepNext,
      indent: o.indent ? { left: o.indent } : undefined,
      children: [
        run(text, o.bold, o.underline ? { underline: { type: UnderlineType.SINGLE } } : {}),
      ],
    });

  const tc = (children: Paragraph[], width: number, columnSpan = 1) =>
    new TableCell({
      children,
      columnSpan,
      width: { size: width, type: WidthType.DXA },
      borders: { top: NONE, bottom: NONE, left: NONE, right: NONE },
      margins: NO_MARGINS,
    });
  const table = (widths: number[], rows: Paragraph[][][], indent = 0) =>
    new Table({
      layout: TableLayoutType.FIXED,
      width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
      columnWidths: widths,
      indent: { size: indent, type: WidthType.DXA },
      borders: NO_BORDERS,
      margins: NO_MARGINS,
      rows: rows.map(
        (cells) =>
          new TableRow({
            cantSplit: true,
            // Baris dengan sel lebih sedikit: sel terakhir melebar menutupi kolom sisanya.
            children: cells.map((c, i) => {
              const span = i === cells.length - 1 ? widths.slice(i) : [widths[i]];
              return tc(
                c,
                span.reduce((a, b) => a + b, 0),
                span.length,
              );
            }),
          }),
      ),
    });

  const place = (data.tempat_surat || "").trim();
  const datePlace = `${place ? `${place}, ` : ""}${formatIdDate(data.letter_date)}`;
  const children: (Paragraph | Table)[] = [];
  // Word menggabungkan tabel yang berurutan dan mengabaikan jarak sebelum tabel.
  const spacer = (gap: number, keepNext = false) =>
    new Paragraph({
      keepNext,
      spacing: {
        before: 0,
        after: 0,
        line: Math.max(20, pxToTwip(gap)),
        lineRule: LineRuleType.EXACT,
      },
      children: [],
    });

  let breakNext = false;
  for (const b of buildBlocks(data)) {
    if (b.type === "break") {
      breakNext = true;
      continue;
    }
    if (breakNext && b.type !== "text") {
      children.push(new Paragraph({ children: [new PageBreak()] }));
      breakNext = false;
    }

    if (b.type === "text") {
      const indent = pxToTwip(26);
      children.push(
        new Paragraph({
          pageBreakBefore: breakNext,
          alignment: b.kind === "heading" ? AlignmentType.LEFT : AlignmentType.JUSTIFIED,
          spacing: spacing(b.gap),
          keepNext: b.keepNext,
          widowControl: true,
          ...(b.kind === "list"
            ? {
                indent: { left: indent * (b.level + 1), hanging: indent },
                tabStops: [{ type: "left" as const, position: indent * (b.level + 1) }],
              }
            : { indent: { left: indent * b.level } }),
          children: [
            ...(b.kind === "list" ? [run(`${b.marker}\t`)] : []),
            ...b.runs.map((r) => run(r.text, r.bold)),
          ],
        }),
      );
      breakNext = false;
    } else if (b.type === "opening") {
      if (data.judul) {
        const center = { align: AlignmentType.CENTER };
        children.push(
          p(data.judul, { ...center, bold: true, underline: true }),
          p(`Nomor: ${data.letter_number}`, center),
        );
        if (data.judul === "SURAT KEPUTUSAN" && data.perihal) {
          children.push(
            p("TENTANG", { ...center, bold: true, gap: 10 }),
            p(data.perihal.toUpperCase(), { ...center, bold: true }),
          );
        }
      } else {
        if (data.judul_atas) {
          children.push(
            p(data.judul_atas, { align: AlignmentType.CENTER, bold: true }),
            spacer(14),
          );
        }
        const right = twip(62);
        const label = pxToTwip(76);
        const colon = pxToTwip(14);
        const row = (k: string, v: string, bold = false, date = "") => [
          [p(k)],
          [p(":")],
          [p(v, { bold })],
          ...(date ? [[p(date, { align: AlignmentType.RIGHT })]] : []),
        ];
        children.push(
          table(
            [label, colon, CONTENT - label - colon - right, right],
            [
              row("Nomor", data.letter_number, false, datePlace),
              ...(data.lampiran ? [row("Lampiran", data.lampiran)] : []),
              row("Perihal", data.perihal, true),
            ],
          ),
        );
        if (data.kepada || data.instansi || data.alamat) {
          children.push(p("Kepada Yth.", { gap: 18 }));
          if (data.kepada) children.push(p(data.kepada, { bold: true }));
          if (data.instansi) children.push(p(data.instansi, { bold: !data.kepada }));
          if (data.alamat) children.push(p(`di ${addressLine(data.alamat)}`));
        }
      }
    } else if (b.type === "event") {
      const rows = [
        ["Hari", data.hari],
        ["Tanggal", formatIdDate(data.tanggal_acara)],
        ["Waktu", data.jam],
        ["Tempat", data.tempat],
      ].filter(([, v]) => v);
      const indent = pxToTwip(26);
      const widths = [pxToTwip(76), pxToTwip(14)];
      children.push(
        spacer(b.gap),
        table(
          [...widths, CONTENT - indent - widths[0] - widths[1]],
          rows.map(([k, v]) => [[p(k)], [p(":")], [p(v)]]),
          indent,
        ),
      );
    } else {
      const mode = data.ttd_mode ?? "sekretaris_ketua";
      const center = { align: AlignmentType.CENTER, keepNext: true };
      const sign = (lines: string[], name: string, img: LoadedImage | null) => {
        const scale = img ? Math.min(160 / img.width, 80 / img.height) : 1;
        return [
          ...lines.map((l) => p(l, center)),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: img
              ? { before: 0, after: 0 }
              : { before: 0, after: 0, line: pxToTwip(80), lineRule: LineRuleType.EXACT },
            children: img
              ? [
                  new ImageRun({
                    type: "png",
                    data: dataUrlBytes(img.png),
                    transformation: {
                      width: Math.round(img.width * scale),
                      height: Math.round(img.height * scale),
                    },
                  }),
                ]
              : [],
          }),
          p(name || "(..............................)", {
            align: AlignmentType.CENTER,
            bold: true,
            underline: true,
          }),
        ];
      };
      const jabatan = data.jabatan || "Ketua";
      const empty = [p("")];
      const [left, right] = data.judul ? [["\u00a0"], [datePlace]] : [[], []];
      const cells =
        mode === "ketua_mitra"
          ? [
              sign([...left, "Hormat kami,", "YAYASAN GEN-CB", jabatan], data.ketua_name, ttdKetua),
              sign(
                [
                  ...right,
                  "Menyetujui,",
                  data.mitra_instansi || "—",
                  data.mitra_jabatan || "Pimpinan",
                ],
                data.mitra_nama || "",
                null,
              ),
            ]
          : [
              mode === "sekretaris_ketua"
                ? sign([...left, "Sekretaris"], data.sekretaris_name, ttdSekretaris)
                : empty,
              sign([...right, jabatan], data.ketua_name, ttdKetua),
            ];
      children.push(spacer(b.gap, true));
      children.push(table([CONTENT / 2, CONTENT / 2].map(Math.round), [cells]));
    }
  }

  if (qr) {
    // Posisi tetap terhadap halaman, sama dengan pratinjau: di logo samar kanan bawah halaman terakhir.
    children.push(
      new Paragraph({
        frame: {
          type: "absolute",
          position: { x: twip(QR_BOX.left - 47), y: twip(QR_BOX.top + 7) },
          width: twip(45),
          height: twip(9),
          anchor: { horizontal: FrameAnchorType.PAGE, vertical: FrameAnchorType.PAGE },
        },
        alignment: AlignmentType.RIGHT,
        children: ["Pindai untuk memverifikasi", "keabsahan surat ini"].map(
          (text, i) =>
            new TextRun({
              text,
              break: i,
              size: 15,
              color: "444444",
              font: "Times New Roman",
            }),
        ),
      }),
      new Paragraph({
        spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT },
        children: [
          new ImageRun({
            type: "png",
            data: dataUrlBytes(qr.png),
            transformation: { width: px(QR_BOX.size), height: px(QR_BOX.size) },
            floating: {
              horizontalPosition: {
                relative: HorizontalPositionRelativeFrom.PAGE,
                offset: emu(QR_BOX.left),
              },
              verticalPosition: {
                relative: VerticalPositionRelativeFrom.PAGE,
                offset: emu(QR_BOX.top),
              },
            },
          }),
        ],
      }),
    );
  }

  const fullWidth = (img: LoadedImage, topMm: number, heightMm: number) =>
    new ImageRun({
      type: "jpg",
      data: dataUrlBytes(img.jpeg),
      // Dilebihkan 0,4 mm per sisi agar garis tipis di tepi berkas gambar terpotong halaman.
      transformation: { width: px(PAGE.width + 0.8), height: px(heightMm) },
      floating: {
        horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: emu(-0.4) },
        verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: emu(topMm) },
        behindDocument: true,
      },
    });
  const heightOf = (img: LoadedImage) => (PAGE.width * img.height) / img.width;

  const HEADER_TOP = 5;
  // Paragraf setinggi kop: Word otomatis menurunkan isi hanya di halaman yang memakai header ini.
  const kopHeader = (numbered = false) =>
    new Header({
      children: [
        new Paragraph({
          spacing: {
            before: 0,
            after: 0,
            line: twip(PAGE.topWithHeader - HEADER_TOP - (numbered ? 5 : 0)),
            lineRule: LineRuleType.EXACT,
          },
          children: [fullWidth(kop, 0, heightOf(kop))],
        }),
        ...(numbered ? [pageLabel(0)] : []),
      ],
    });
  const small = { size: 18, color: "555555", font: "Times New Roman" };
  const pageLabel = (beforeMm: number) =>
    new Paragraph({
      spacing: { before: twip(beforeMm), after: 0, line: twip(5), lineRule: LineRuleType.EXACT },
      tabStops: [{ type: "right", position: CONTENT }],
      children: [
        new TextRun({ ...small, text: `${data.letter_number}\t` }),
        new TextRun({
          ...small,
          children: ["Halaman ", PageNumber.CURRENT, " dari ", PageNumber.TOTAL_PAGES],
        }),
      ],
    });
  const waveFooter = () =>
    new Footer({
      children: [
        new Paragraph({
          children: [fullWidth(wave, PAGE.height - heightOf(wave), heightOf(wave))],
        }),
      ],
    });

  const doc = new Document({
    styles: { default: { document: { run: { font: "Times New Roman", size } } } },
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: { width: 11906, height: 16838 },
            margin: {
              top: twip(PAGE.topPlain),
              bottom: twip(PAGE.height - PAGE.bottom),
              left: twip(PAGE.marginX),
              right: twip(PAGE.marginX),
              header: twip(HEADER_TOP),
              footer: twip(5),
            },
          },
        },
        headers: {
          first: kopHeader(),
          default: data.kop_semua ? kopHeader(true) : new Header({ children: [pageLabel(6)] }),
        },
        footers: { first: waveFooter(), default: waveFooter() },
        children,
      },
    ],
  });
  return Packer.toBlob(doc);
}

export function sanitizeClonedDocForCanvas(clonedDoc: globalThis.Document) {
  const linkElements = clonedDoc.querySelectorAll("link[rel='stylesheet']");
  linkElements.forEach((link) => link.remove());

  const styleElements = clonedDoc.querySelectorAll("style");
  styleElements.forEach((style) => {
    if (style.textContent) {
      style.textContent = style.textContent.replace(/oklch\([^)]+\)/gi, (match) => {
        if (match.includes("0.36")) return "#003B8F";
        if (match.includes("0.72")) return "#FF7A00";
        if (match.includes("0.99")) return "#FAFBFD";
        if (match.includes("0.2")) return "#1A202C";
        if (match.includes("1 0 0")) return "#FFFFFF";
        return "#003B8F";
      });
    }
  });

  const allElements = clonedDoc.querySelectorAll("*");
  allElements.forEach((el) => {
    const htmlEl = el as HTMLElement;
    if (htmlEl.style && htmlEl.style.cssText && htmlEl.style.cssText.includes("oklch")) {
      htmlEl.style.cssText = htmlEl.style.cssText.replace(/oklch\([^)]+\)/gi, "#003B8F");
    }
  });
}

export async function renderSvgForeignObjectToCanvas(
  el: HTMLElement,
  opts?: { width?: number; height?: number },
): Promise<HTMLCanvasElement> {
  const width = opts?.width || el.offsetWidth || 1080;
  const height = opts?.height || el.offsetHeight || 1350;

  const clone = el.cloneNode(true) as HTMLElement;
  clone.style.transform = "none";
  clone.style.margin = "0";
  clone.style.position = "static";

  const imgs = clone.querySelectorAll("img");
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i];
    if (img.src && !img.src.startsWith("data:")) {
      try {
        const res = await fetch(img.src);
        const blob = await res.blob();
        await new Promise<void>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            img.src = reader.result as string;
            resolve();
          };
          reader.readAsDataURL(blob);
        });
      } catch {
        // Keep original src if fetch fails
      }
    }
  }

  const serialized = new XMLSerializer().serializeToString(clone);
  const svgString = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <foreignObject width="100%" height="100%">
      <div xmlns="http://www.w3.org/1999/xhtml">
        ${serialized}
      </div>
    </foreignObject>
  </svg>`;

  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context not available");

  const img = new Image();
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  await new Promise<void>((resolve, reject) => {
    img.onload = () => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve();
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });

  return canvas;
}

export async function renderElementToCanvas(
  el: HTMLElement,
  opts?: { width?: number; height?: number },
): Promise<HTMLCanvasElement> {
  try {
    const { default: html2canvas } = await import("html2canvas");
    return await html2canvas(el, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      onclone: (clonedDoc) => {
        sanitizeClonedDocForCanvas(clonedDoc);
        const elementsWithTransform = clonedDoc.querySelectorAll("*");
        elementsWithTransform.forEach((node) => {
          const htmlNode = node as HTMLElement;
          if (
            htmlNode.style &&
            htmlNode.style.transform &&
            htmlNode.style.transform.includes("scale")
          ) {
            htmlNode.style.transform = "none";
          }
        });
      },
    });
  } catch (err) {
    console.warn("html2canvas error, using SVG foreignObject fallback:", err);
    return await renderSvgForeignObjectToCanvas(el, opts);
  }
}

// Karakter yang tersedia di font Times bawaan PDF (WinAnsi).
const WIN_ANSI = /^[\x20-\x7e\xa0-\xff–—‘’‚“”„†‡•…‰‹›€™]*$/;

/**
 * PDF dari lembar surat yang sedang dirender. Posisi tiap kata diambil dari browser lalu
 * ditulis sebagai teks asli, sehingga pembagian halaman persis sama dengan pratinjau,
 * hurufnya tajam saat dicetak, dan isinya bisa dicari.
 */
export async function generateLetterPdf(sheets: HTMLElement[], title: string): Promise<Blob> {
  if (!sheets.length) throw new Error("Surat belum siap diekspor");
  const { default: jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  pdf.setProperties({ title, author: "Yayasan Generasi Cerdas Beraksi" });

  const sources = new Set(
    sheets.flatMap((s) => Array.from(s.querySelectorAll("img"), (i) => i.src)),
  );
  const images = new Map<string, LoadedImage>();
  await Promise.all(
    Array.from(sources, async (src) => {
      try {
        images.set(src, await loadImage(src));
      } catch (e) {
        console.warn("Gambar surat dilewati:", src, e);
      }
    }),
  );

  sheets.forEach((sheet, index) => {
    if (index) pdf.addPage();
    drawSheet(pdf, sheet, images);
  });
  return pdf.output("blob");
}

function drawSheet(
  pdf: import("jspdf").jsPDF,
  sheet: HTMLElement,
  images: Map<string, LoadedImage>,
) {
  const origin = sheet.getBoundingClientRect();
  const k = PAGE.width / origin.width;
  const X = (v: number) => (v - origin.left) * k;
  const Y = (v: number) => (v - origin.top) * k;

  for (const img of sheet.querySelectorAll("img")) {
    const loaded = images.get(img.src);
    const r = img.getBoundingClientRect();
    if (!loaded || !r.width || !r.height) continue;
    const opaque = img.hasAttribute("data-opaque");
    const opacity = Number(getComputedStyle(img).opacity);
    pdf.saveGraphicsState();
    if (opacity < 1) pdf.setGState(pdf.GState({ opacity }));
    pdf.addImage(
      opaque ? loaded.jpeg : loaded.png,
      opaque ? "JPEG" : "PNG",
      X(r.left),
      Y(r.top),
      r.width * k,
      r.height * k,
      img.src.slice(-80),
      "FAST",
    );
    pdf.restoreGraphicsState();
  }

  const range = document.createRange();
  const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    const text = node.nodeValue ?? "";
    if (!parent || !text.trim()) continue;
    const style = getComputedStyle(parent);
    const fontPx = parseFloat(style.fontSize);
    const bold = Number(style.fontWeight) >= 600;
    const [red, green, blue] = (style.color.match(/\d+/g) ?? ["0", "0", "0"]).map(Number);
    pdf.setFont("times", bold ? "bold" : "normal");
    pdf.setFontSize((fontPx * 72) / 96);
    pdf.setTextColor(red, green, blue);

    const draw = (start: number, end: number) => {
      range.setStart(node, start);
      range.setEnd(node, end);
      const rects = range.getClientRects();
      const word = text.slice(start, end);
      if (rects.length > 1 && end - start > 1) {
        // Kata panjang yang terpotong ke baris berikutnya: gambar per huruf.
        for (let i = start; i < end; i++) draw(i, i + 1);
        return;
      }
      const r = rects[0];
      if (!r || !r.width) return;
      // Garis dasar Times berada di 0,891 dari total 1,107 em.
      const baseline = r.top + r.height * 0.805;
      if (WIN_ANSI.test(word)) {
        // Dijumlah per huruf: getTextWidth satu kata menghitung kerning, padahal PDF-nya ditulis tanpa kerning.
        const width = Array.from(word).reduce((sum, ch) => sum + pdf.getTextWidth(ch), 0);
        pdf.text(word, X(r.left), Y(baseline), {
          horizontalScale: width ? (r.width * k) / width : 1,
        });
      } else {
        const canvas = document.createElement("canvas");
        const q = 6;
        canvas.width = Math.ceil(r.width * q);
        canvas.height = Math.ceil(r.height * q);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.scale(q, q);
        ctx.font = `${bold ? 700 : 400} ${fontPx}px ${style.fontFamily}`;
        ctx.fillStyle = style.color;
        ctx.fillText(word, 0, r.height * 0.805);
        pdf.addImage(
          canvas.toDataURL("image/png"),
          "PNG",
          X(r.left),
          Y(r.top),
          r.width * k,
          r.height * k,
          undefined,
          "FAST",
        );
      }
    };
    for (const m of text.matchAll(/\S+/g)) draw(m.index, m.index + m[0].length);

    if (style.textDecorationLine.includes("underline")) {
      range.selectNodeContents(node);
      pdf.setDrawColor(red, green, blue);
      pdf.setLineWidth(0.2);
      for (const r of range.getClientRects()) {
        const y = Y(r.top + r.height * 0.805) + 0.5;
        pdf.line(X(r.left), y, X(r.right), y);
      }
    }
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

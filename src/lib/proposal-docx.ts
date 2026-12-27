import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  HeightRule,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LevelFormat,
  LineRuleType,
  NoBreakHyphen,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlign,
  VerticalPositionRelativeFrom,
  WidthType,
  type IParagraphOptions,
  type IRunOptions,
} from "docx";
import JSZip from "jszip";
import cornerImg from "@/assets/proposal-corner.png";
import coverImg from "@/assets/proposal-cover.png";
import { LOGO_URL } from "@/lib/brand";
import { dataUrlBytes, loadImage } from "@/lib/letter-export";
import { proposalBlocks, proposalYear, type Block, type Proposal } from "@/lib/proposal";

const NAVY = "001C5C";
const ORANGE = "FF6A00";
const INK = "1D2740";
const GREY = "56607A";
const HEAD = "Century Gothic";
/** Lebar isi A4 dalam twip. */
const W = 9412;
const PX = 9525;

const none = { style: BorderStyle.NONE, size: 0, color: "auto" };
const NO_BORDERS = {
  top: none,
  bottom: none,
  left: none,
  right: none,
  insideHorizontal: none,
  insideVertical: none,
};
const HAIRLINE = { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT };

/** "Al-Qur’an" dan "GEN-CB" tidak boleh terpotong di ujung baris. */
const run = (text: string, options: IRunOptions = {}) =>
  new TextRun({
    ...options,
    children: text
      .split(/(?<=\bAl|GEN)-(?=Qur|CB)/)
      .flatMap((part, i) => (i ? [new NoBreakHyphen(), part] : [part])),
  });
const para = (text: string, options: IParagraphOptions = {}, runOptions: IRunOptions = {}) =>
  new Paragraph({ ...options, children: [run(text, runOptions)] });

async function image(
  url: string,
  width: number,
  height: number,
  alt: string,
  at?: [number, number],
) {
  return new ImageRun({
    type: "png",
    data: dataUrlBytes((await loadImage(url)).png),
    transformation: { width, height },
    altText: { name: alt, title: alt, description: alt },
    ...(at && {
      floating: {
        horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: at[0] * PX },
        verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: at[1] * PX },
        behindDocument: true,
        allowOverlap: true,
      },
    }),
  });
}

function dataTable({ head, rows, widths, right = [] }: Extract<Block, { kind: "tabel" }>) {
  const row = (cells: string[], header: boolean, last: boolean) =>
    new TableRow({
      tableHeader: header,
      cantSplit: true,
      children: cells.map(
        (text, i) =>
          new TableCell({
            width: { size: widths[i], type: WidthType.DXA },
            margins: { top: 90, bottom: 90, left: 140, right: 140 },
            verticalAlign: VerticalAlign.CENTER,
            ...(header && { shading: { type: ShadingType.CLEAR, fill: NAVY, color: "auto" } }),
            children: [
              para(
                text,
                {
                  style: "Sel",
                  keepNext: header || (!last && rows.length <= 12),
                  alignment: right.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT,
                },
                {
                  bold: header || i === 0 || text === "" || cells[0] === "Total",
                  color: header ? "FFFFFF" : i === 0 ? NAVY : INK,
                },
              ),
            ],
          }),
      ),
    });
  const edge = { style: BorderStyle.SINGLE, size: 8, color: NAVY };
  return new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    borders: {
      ...NO_BORDERS,
      top: edge,
      bottom: edge,
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "CBD3E3" },
    },
    rows: [
      ...(head ? [row(head, true, false)] : []),
      ...rows.map((r, i) => row(r, false, i === rows.length - 1)),
    ],
  });
}

function signatures({ tempatTanggal, rows }: Extract<Block, { kind: "ttd" }>) {
  const half = W / 2;
  const cell = (children: Paragraph[]) =>
    new TableCell({ width: { size: half, type: WidthType.DXA }, children });
  const empty = () => cell([new Paragraph({ keepNext: true })]);
  const center = AlignmentType.CENTER;
  const person = (r?: Proposal["ttd"][number]) =>
    r
      ? cell([
          para(r.jabatan, { alignment: center, keepNext: true, spacing: { after: 1300 } }),
          para(r.nama, { alignment: center, spacing: { after: 320 } }, { bold: true, color: NAVY }),
        ])
      : empty();
  const pairs = rows.flatMap((r, i) => (i % 2 ? [] : [[r, rows[i + 1]]]));
  return new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: [half, half],
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          empty(),
          cell([
            para(tempatTanggal, {
              alignment: center,
              keepNext: true,
              spacing: { before: 200, after: 60 },
            }),
          ]),
        ],
      }),
      ...pairs.map(
        ([a, b]) =>
          new TableRow({
            cantSplit: true,
            children: b ? [person(a), person(b)] : [empty(), person(a)],
          }),
      ),
    ],
  });
}

function blockToDocx(block: Block, next?: Block): (Paragraph | Table)[] {
  switch (block.kind) {
    case "bab":
      return [
        para(block.text, {
          heading: HeadingLevel.HEADING_1,
          numbering: { reference: "bab", level: 0 },
        }),
      ];
    case "sub":
      return [para(block.text, { heading: HeadingLevel.HEADING_2 })];
    case "tema":
      return [para(block.text, { style: "Tema" })];
    case "teks":
      // Kalimat pengantar menempel pada daftarnya, penutup menempel pada tanda tangan.
      return [
        para(block.text, {
          style: "Isi",
          keepNext: next?.kind === "angka" || next?.kind === "butir" || next?.kind === "ttd",
        }),
      ];
    case "angka":
    case "butir":
      return block.items.map((text, i) => {
        const last = i === block.items.length - 1;
        return para(text, {
          style: "Daftar",
          keepNext: !last && block.items.length <= 10,
          numbering: { reference: block.kind, level: 0 },
          ...(last && { spacing: { after: 160 } }),
        });
      });
    case "tabel":
      return [dataTable(block)];
    case "ttd":
      return [signatures(block)];
  }
}

function cover(p: Proposal, logo: ImageRun) {
  const width = 9300;
  const row = (
    height: number,
    verticalAlign: "top" | "center" | "bottom",
    children: (Paragraph | Table)[],
  ) =>
    new TableRow({
      height: { value: height, rule: HeightRule.EXACT },
      children: [
        new TableCell({ width: { size: width, type: WidthType.DXA }, verticalAlign, children }),
      ],
    });
  const info = [
    ["Waktu", p.tanggal],
    ["Tempat", p.tempat],
    ["Penyelenggara", "Generasi Cerdas Beraksi"],
  ].filter(([, v]) => v.trim());
  const third = width / 3;
  // Judul panjang dikecilkan supaya tetap muat di sampul.
  const size = p.judul.length > 80 ? 40 : p.judul.length > 45 ? 52 : 66;
  const year = proposalYear(p);

  return [
    new Table({
      width: { size: width, type: WidthType.DXA },
      columnWidths: [width],
      layout: TableLayoutType.FIXED,
      borders: NO_BORDERS,
      rows: [
        row(3500, VerticalAlign.TOP, [new Paragraph({ indent: { left: -180 }, children: [logo] })]),
        row(5900, VerticalAlign.CENTER, [
          para(
            "Proposal Kegiatan",
            { spacing: { after: 200 } },
            { font: HEAD, size: 30, bold: true, color: "C94F00" },
          ),
          para(p.judul, { style: "JudulSampul" }, { size }),
          ...(p.keterangan.trim()
            ? [
                para(
                  p.keterangan,
                  { spacing: { after: 360 } },
                  { font: HEAD, size: 28, color: NAVY },
                ),
              ]
            : []),
          ...(p.tema.trim()
            ? [para(`“${p.tema.trim()}”`, { indent: { right: 1500 } }, { italics: true, size: 26 })]
            : []),
        ]),
        row(1700, VerticalAlign.TOP, [
          new Table({
            width: { size: width, type: WidthType.DXA },
            columnWidths: info.map(() => third),
            layout: TableLayoutType.FIXED,
            borders: NO_BORDERS,
            rows: [
              new TableRow({
                children: info.map(
                  ([label, value]) =>
                    new TableCell({
                      width: { size: third, type: WidthType.DXA },
                      margins: { right: 200 },
                      children: [
                        para(label, { spacing: { after: 40 } }, { size: 19, color: GREY }),
                        para(value, {}, { size: 23, bold: true, color: NAVY }),
                      ],
                    }),
                ),
              }),
            ],
          }),
          new Paragraph({ spacing: HAIRLINE }),
        ]),
        row(4350, VerticalAlign.BOTTOM, [
          para(p.lokasi, { spacing: { after: 60 } }, { size: 23, bold: true, color: "FFFFFF" }),
          ...(year
            ? [para(`Tahun ${year}`, { spacing: { after: 0 } }, { size: 23, color: "FFFFFF" })]
            : []),
        ]),
      ],
    }),
    new Paragraph({ spacing: HAIRLINE }),
  ];
}

const heading = (size: number, before: number, after: number) => ({
  run: { font: HEAD, size, bold: true, color: NAVY },
  paragraph: { spacing: { before, after }, keepNext: true, keepLines: true },
});
const level = (
  format: "upperLetter" | "decimal" | "bullet",
  text: string,
  color: string,
  hanging: number,
) => [
  {
    level: 0,
    format,
    text,
    alignment: AlignmentType.LEFT,
    style: { run: { color, bold: true }, paragraph: { indent: { left: 520, hanging } } },
  },
];
const A4 = { width: 11906, height: 16838 };

export async function generateProposalDocx(p: Proposal): Promise<Blob> {
  const [background, corner, logo, smallLogo] = await Promise.all([
    image(coverImg, 794, 1123, "Latar sampul", [0, 0]),
    image(cornerImg, 190, 91, "Hiasan sudut", [604, 0]),
    image(LOGO_URL, 200, 200, "Logo GEN-CB"),
    image(LOGO_URL, 58, 58, "Logo GEN-CB", [83, 30]),
  ]);
  const blocks = proposalBlocks(p);

  const doc = new Document({
    creator: "GEN-CB",
    title: `Proposal Kegiatan ${p.judul}`.trim(),
    styles: {
      default: {
        document: {
          run: { font: "Calibri", size: 23, color: INK, language: { value: "id-ID" } },
          paragraph: { spacing: { line: 288, after: 120 } },
        },
        heading1: heading(28, 360, 120),
        heading2: heading(22, 180, 50),
      },
      paragraphStyles: [
        {
          id: "Isi",
          name: "Isi Proposal",
          basedOn: "Normal",
          quickFormat: true,
          paragraph: { spacing: { line: 300, after: 140 } },
        },
        {
          id: "Daftar",
          name: "Daftar Proposal",
          basedOn: "Normal",
          quickFormat: true,
          paragraph: { spacing: { after: 70 } },
        },
        {
          id: "Sel",
          name: "Isi Tabel",
          basedOn: "Normal",
          quickFormat: true,
          run: { size: 22 },
          paragraph: { spacing: { line: 252, before: 0, after: 0 } },
        },
        {
          id: "Tema",
          name: "Tema Kegiatan",
          basedOn: "Normal",
          quickFormat: true,
          run: { font: HEAD, size: 25, bold: true, color: NAVY },
          paragraph: { spacing: { before: 60, after: 160, line: 330 } },
        },
        {
          id: "JudulSampul",
          name: "Judul Sampul",
          basedOn: "Normal",
          quickFormat: true,
          run: { font: HEAD, size: 66, bold: true, color: NAVY },
          paragraph: { spacing: { line: 252, after: 200 } },
        },
      ],
    },
    numbering: {
      config: [
        { reference: "bab", levels: level(LevelFormat.UPPER_LETTER, "%1.", ORANGE, 520) },
        { reference: "angka", levels: level(LevelFormat.DECIMAL, "%1.", NAVY, 400) },
        { reference: "butir", levels: level(LevelFormat.BULLET, "•", ORANGE, 400) },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: A4,
            margin: { top: 850, bottom: 300, left: 1247, right: 1247, header: 0, footer: 0 },
          },
        },
        headers: {
          default: new Header({
            children: [new Paragraph({ spacing: HAIRLINE, children: [background] })],
          }),
        },
        footers: { default: new Footer({ children: [new Paragraph({ spacing: HAIRLINE })] }) },
        children: cover(p, logo),
      },
      {
        properties: {
          page: {
            size: A4,
            margin: { top: 1900, bottom: 1500, left: 1247, right: 1247, header: 620, footer: 560 },
            pageNumbers: { start: 1 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({ spacing: { after: 0 }, children: [corner, smallLogo] }),
              para(
                `Proposal Kegiatan ${p.judul}`.trim(),
                { indent: { left: 1000, right: 2200 }, spacing: { before: 0, after: 0 } },
                { size: 19, color: GREY },
              ),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                border: { top: { style: BorderStyle.SINGLE, size: 12, color: NAVY, space: 8 } },
                tabStops: [{ type: TabStopType.RIGHT, position: W }],
                spacing: { after: 0 },
                children: [
                  run("Generasi Cerdas Beraksi (GEN-CB)", { size: 19, color: GREY }),
                  new TextRun({
                    children: ["\t", PageNumber.CURRENT],
                    size: 21,
                    bold: true,
                    color: NAVY,
                  }),
                ],
              }),
            ],
          }),
        },
        children: blocks.flatMap((b, i) => blockToDocx(b, blocks[i + 1])),
      },
    ],
  });

  // docx memberi startOverride dan tidak memberi nsid; Word lalu mengulang huruf bab dari A.
  const zip = await JSZip.loadAsync(await Packer.toBlob(doc));
  const path = "word/numbering.xml";
  const xml = await zip.file(path)?.async("string");
  if (!xml) throw new Error("Penomoran bab tidak terbentuk");
  let id = 0;
  zip.file(
    path,
    xml
      .replace(/<w:lvlOverride.*?<\/w:lvlOverride>/g, "")
      .replace(/<w:abstractNum [^>]*>/g, (tag) => `${tag}<w:nsid w:val="4A1C00${10 + id++}"/>`),
  );
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

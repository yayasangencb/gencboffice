import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { LOGO_URL, formatIdDate } from "@/lib/brand";
import type { Organization } from "@/lib/org";
import {
  MM,
  PAGE,
  QR_BOX,
  addressLine,
  buildBlocks,
  paginate,
  type Block,
  type LetterData,
  type Measured,
  type TextBlock,
} from "@/lib/letter-content";
import headerImg from "@/assets/letter-header.png";
import footerImg from "@/assets/letter-footer.png";

export type { LetterData } from "@/lib/letter-content";

const PAGE_W = PAGE.width * MM;
const PAGE_H = PAGE.height * MM;
const CONTENT_W = (PAGE.width - PAGE.marginX * 2) * MM;

const fontPx = (d: LetterData) => ((d.font_size ?? 12) * 96) / 72;
const linePx = (d: LetterData) => fontPx(d) * (d.line_height ?? 1.5);
const hasHeader = (d: LetterData, page: number) => page === 0 || !!d.kop_semua;
const contentTop = (d: LetterData, page: number) =>
  hasHeader(d, page) ? PAGE.topWithHeader : PAGE.topPlain;

const typeStyle = (d: LetterData): CSSProperties => ({
  fontFamily: "'Times New Roman', Times, serif",
  fontSize: fontPx(d),
  lineHeight: `${linePx(d)}px`,
  color: "#000000",
});

/** Mencari batas tiap baris hasil pembungkusan browser, untuk memotong paragraf antarhalaman. */
function measureLines(el: HTMLElement): (number | null)[] {
  const lines: (number | null)[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let lastTop = -Infinity;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    for (const m of text.matchAll(/\S+/g)) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      for (const rect of range.getClientRects()) {
        if (rect.top > lastTop + 4) {
          lines.push(null);
          lastTop = rect.top;
        }
      }
      if (lines.length) lines[lines.length - 1] = offset + m.index + m[0].length;
    }
    offset += text.length;
  }
  return lines;
}

/**
 * Membagi surat ke halaman A4. `measurer` harus ikut dirender: elemen tersembunyi
 * tempat setiap blok diukur pada lebar isi yang sebenarnya.
 */
export function useLetterPages(data: LetterData): { pages: Block[][]; measurer: ReactNode } {
  const ref = useRef<HTMLDivElement>(null);
  const blocks = useMemo(() => buildBlocks(data), [data]);
  const [pages, setPages] = useState<Block[][]>([]);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const cache = new Map<number, Measured>();
    const measure = (i: number): Measured => {
      const hit = cache.get(i);
      if (hit) return hit;
      const el = root.children[i] as HTMLElement;
      const text = el.querySelector<HTMLElement>("[data-letter-text]");
      const lines = text ? measureLines(text) : undefined;
      const result = {
        height: lines
          ? Math.max(1, lines.length) * linePx(data)
          : el.getBoundingClientRect().height,
        lines,
      };
      cache.set(i, result);
      return result;
    };
    setPages(
      paginate(blocks, measure, linePx(data), (p) => (PAGE.bottom - contentTop(data, p)) * MM),
    );
  }, [blocks, data]);

  const measurer = (
    <div
      ref={ref}
      aria-hidden
      className="no-print"
      style={{
        ...typeStyle(data),
        position: "fixed",
        left: -10000,
        top: 0,
        width: CONTENT_W,
        visibility: "hidden",
      }}
    >
      {blocks.map((b, i) => (
        // flow-root supaya tinggi yang terukur tidak bocor lewat margin anak.
        <div key={i} style={{ display: "flow-root" }}>
          <BlockView block={b} data={data} />
        </div>
      ))}
    </div>
  );
  return { pages, measurer };
}

const bleed: CSSProperties = {
  // Berkas gambar punya garis tipis di tepinya; dilebihkan 1px agar terpotong halaman.
  position: "absolute",
  left: -1,
  width: PAGE_W + 2,
  maxWidth: "none",
  height: "auto",
};

/** Satu lembar A4 berukuran asli (210 x 297 mm). */
export function LetterSheet({
  data,
  org,
  blocks,
  index,
  total,
}: {
  data: LetterData;
  org: Organization;
  blocks: Block[];
  index: number;
  total: number;
}) {
  const withHeader = hasHeader(data, index);
  return (
    <div
      data-letter-sheet
      style={{
        ...typeStyle(data),
        position: "relative",
        width: PAGE_W,
        height: PAGE_H,
        overflow: "hidden",
        backgroundColor: "#ffffff",
        textAlign: "left",
      }}
    >
      <img src={footerImg} alt="" data-opaque style={{ ...bleed, bottom: -1 }} />
      <img
        src={org.logo_url || LOGO_URL}
        alt=""
        style={{
          position: "absolute",
          left: "26%",
          top: "34%",
          width: "48%",
          maxWidth: "none",
          opacity: 0.06,
        }}
      />
      {withHeader && (
        <img src={headerImg} alt="Kop Surat GEN-CB" data-opaque style={{ ...bleed, top: -1 }} />
      )}

      {index > 0 && (
        <div
          style={{
            position: "absolute",
            left: PAGE.marginX * MM,
            right: PAGE.marginX * MM,
            top: (withHeader ? 49.5 : 12) * MM,
            display: "flex",
            justifyContent: "space-between",
            fontSize: 12,
            lineHeight: "16px",
            color: "#555555",
          }}
        >
          <span>{data.letter_number}</span>
          <span>
            Halaman {index + 1} dari {total}
          </span>
        </div>
      )}

      <div
        style={{
          position: "absolute",
          left: PAGE.marginX * MM,
          width: CONTENT_W,
          top: contentTop(data, index) * MM,
        }}
      >
        {blocks.map((b, i) => (
          <div key={i} style={{ display: "flow-root", marginTop: i ? b.gap : 0 }}>
            <BlockView block={b} data={data} />
          </div>
        ))}
      </div>

      {index === total - 1 && data.qr_data_url && (
        <div
          style={{
            position: "absolute",
            right: (PAGE.width - QR_BOX.left - QR_BOX.size) * MM,
            top: QR_BOX.top * MM,
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 10,
            lineHeight: "13px",
            color: "#444444",
            textAlign: "right",
          }}
        >
          <div>
            <div>Pindai untuk memverifikasi</div>
            <div>keabsahan surat ini</div>
          </div>
          <img
            src={data.qr_data_url}
            alt="QR verifikasi"
            style={{ height: QR_BOX.size * MM, width: QR_BOX.size * MM, maxWidth: "none" }}
          />
        </div>
      )}
    </div>
  );
}

function BlockView({ block, data }: { block: Block; data: LetterData }) {
  switch (block.type) {
    case "text":
      return <TextView block={block} />;
    case "opening":
      return data.judul ? <TitledOpening data={data} /> : <LetterOpening data={data} />;
    case "event":
      return <EventDetails data={data} />;
    case "signature":
      return <Signatures data={data} />;
    default:
      return null;
  }
}

const INDENT = 26;

function TextView({ block }: { block: TextBlock }) {
  const isList = block.kind === "list";
  const base = block.level * INDENT;
  return (
    <div style={{ position: "relative", paddingLeft: isList ? base + INDENT : base }}>
      {isList && !block.continued && (
        <span style={{ position: "absolute", left: base, top: 0 }}>{block.marker}</span>
      )}
      <div
        data-letter-text
        style={{
          textAlign: block.kind === "heading" ? "left" : "justify",
          textAlignLast: block.continues && block.kind !== "heading" ? "justify" : "auto",
          overflowWrap: "anywhere",
        }}
      >
        {block.runs.map((r, i) => (
          <span key={i} style={{ fontWeight: r.bold ? 700 : 400 }}>
            {r.text}
          </span>
        ))}
      </div>
    </div>
  );
}

const cell: CSSProperties = { verticalAlign: "top", padding: 0 };

function datePlace(d: LetterData) {
  const place = (d.tempat_surat || "").trim();
  return `${place ? `${place}, ` : ""}${formatIdDate(d.letter_date)}`;
}

function LetterOpening({ data }: { data: LetterData }) {
  const rows: [string, ReactNode][] = [
    ["Nomor", data.letter_number || "—"],
    ...(data.lampiran ? ([["Lampiran", data.lampiran]] as [string, ReactNode][]) : []),
    [
      "Perihal",
      <strong key="p" style={{ fontWeight: 700 }}>
        {data.perihal || "—"}
      </strong>,
    ],
  ];
  return (
    <>
      {data.judul_atas && (
        <div style={{ textAlign: "center", fontWeight: 700, marginBottom: 14 }}>
          {data.judul_atas}
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 24 }}>
        <table style={{ borderCollapse: "collapse" }}>
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label}>
                <td style={{ ...cell, width: 76 }}>{label}</td>
                <td style={{ ...cell, width: 14 }}>:</td>
                <td style={{ ...cell, overflowWrap: "anywhere" }}>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ whiteSpace: "nowrap" }}>{datePlace(data)}</div>
      </div>
      {(data.kepada || data.instansi || data.alamat) && (
        <div style={{ marginTop: 18 }}>
          <div>Kepada Yth.</div>
          {data.kepada && <div style={{ fontWeight: 700 }}>{data.kepada}</div>}
          {data.instansi && (
            <div style={{ fontWeight: data.kepada ? 400 : 700 }}>{data.instansi}</div>
          )}
          {data.alamat && <div>di {addressLine(data.alamat)}</div>}
        </div>
      )}
    </>
  );
}

function TitledOpening({ data }: { data: LetterData }) {
  const isDecree = data.judul === "SURAT KEPUTUSAN";
  return (
    <div style={{ textAlign: "center" }}>
      <div>
        <span style={{ fontWeight: 700, textDecoration: "underline" }}>{data.judul}</span>
      </div>
      <div>Nomor: {data.letter_number || "—"}</div>
      {isDecree && data.perihal && (
        <div style={{ marginTop: 10, fontWeight: 700 }}>
          <div>TENTANG</div>
          <div>{data.perihal.toUpperCase()}</div>
        </div>
      )}
    </div>
  );
}

function EventDetails({ data }: { data: LetterData }) {
  const date = formatIdDate(data.tanggal_acara);
  const rows = [
    ["Hari", data.hari],
    ["Tanggal", date],
    ["Waktu", data.jam],
    ["Tempat", data.tempat],
  ].filter(([, v]) => v);
  return (
    <table style={{ borderCollapse: "collapse", marginLeft: INDENT }}>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <td style={{ ...cell, width: 76 }}>{k}</td>
            <td style={{ ...cell, width: 14 }}>:</td>
            <td style={cell}>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Signatures({ data }: { data: LetterData }) {
  const mode = data.ttd_mode ?? "sekretaris_ketua";
  const ketua = { name: data.ketua_name, img: data.ttd_ketua_url };
  const jabatan = data.jabatan || "Ketua";
  // Format berjudul: tempat dan tanggal berada di atas tanda tangan kanan.
  const [left, right] = data.judul ? [["\u00a0"], [datePlace(data)]] : [[], []];
  return (
    <div
      style={{
        display: "flex",
        justifyContent: mode === "ketua" ? "flex-end" : "space-between",
        gap: 24,
      }}
    >
      {mode === "sekretaris_ketua" && (
        <SignBlock
          lines={[...left, "Sekretaris"]}
          name={data.sekretaris_name}
          img={data.ttd_sekretaris_url}
        />
      )}
      {mode === "ketua_mitra" ? (
        <>
          <SignBlock lines={[...left, "Hormat kami,", "YAYASAN GEN-CB", jabatan]} {...ketua} />
          <SignBlock
            lines={[
              ...right,
              "Menyetujui,",
              data.mitra_instansi || "—",
              data.mitra_jabatan || "Pimpinan",
            ]}
            name={data.mitra_nama || ""}
          />
        </>
      ) : (
        <SignBlock lines={[...right, jabatan]} {...ketua} />
      )}
    </div>
  );
}

function SignBlock({ lines, name, img }: { lines: string[]; name: string; img?: string }) {
  return (
    <div style={{ width: 260, textAlign: "center" }}>
      {lines.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
      <div style={{ height: 80, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {img && <img src={img} alt="" style={{ maxHeight: 80, maxWidth: 160 }} />}
      </div>
      <div>
        <span style={{ fontWeight: 700, textDecoration: "underline" }}>
          {name || "(..............................)"}
        </span>
      </div>
    </div>
  );
}

/** Menampilkan halaman-halaman surat yang sudah dibagi. `zoom="fit"` menyesuaikan lebar wadah. */
export function LetterPages({
  pages,
  data,
  org,
  zoom = "fit",
}: {
  pages: Block[][];
  data: LetterData;
  org: Organization;
  zoom?: number | "fit";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = zoom === "fit" ? Math.min(1, width / PAGE_W) : zoom;
  return (
    <div ref={ref} className="min-w-0">
      {scale > 0 && (
        <div className="mx-auto flex w-max flex-col gap-5">
          {pages.map((blocks, i) => (
            <div
              key={i}
              className="overflow-hidden shadow-sm ring-1 ring-black/10"
              style={{ width: PAGE_W * scale, height: PAGE_H * scale }}
            >
              <div
                style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: PAGE_W }}
              >
                <LetterSheet data={data} org={org} blocks={blocks} index={i} total={pages.length} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LetterPreview({ data, org }: { data: LetterData; org: Organization }) {
  const { pages, measurer } = useLetterPages(data);
  return (
    <>
      {measurer}
      <LetterPages pages={pages} data={data} org={org} />
    </>
  );
}

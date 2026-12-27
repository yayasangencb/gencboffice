import type { CSSProperties } from "react";
import cornerImg from "@/assets/proposal-corner.png";
import coverImg from "@/assets/proposal-cover.png";
import { LOGO_URL } from "@/lib/brand";
import { proposalBlocks, proposalYear, type Block, type Proposal } from "@/lib/proposal";

export const PREVIEW_WIDTH = 794;

const NAVY = "#001c5c";
const HEAD: CSSProperties = {
  fontFamily: "'Century Gothic', 'Outfit', 'Trebuchet MS', sans-serif",
  fontWeight: 700,
  color: NAVY,
};
const PAPER: CSSProperties = {
  width: PREVIEW_WIDTH,
  background: "#fff",
  color: "#1d2740",
  fontFamily: "Calibri, Carlito, sans-serif",
  fontSize: 15.5,
  lineHeight: 1.5,
  position: "relative",
};

/** Isi dan gaya proposal. Pembagian halaman yang sebenarnya diatur Word. */
export function ProposalPreview({ proposal: p }: { proposal: Proposal }) {
  const year = proposalYear(p);
  let bab = 0;
  return (
    <div className="space-y-6">
      <div className="shadow-md ring-1 ring-black/10" style={{ ...PAPER, height: 1123 }}>
        <img src={coverImg} alt="" className="absolute inset-0 h-full w-full max-w-none" />
        <img
          src={LOGO_URL}
          alt="Logo GEN-CB"
          className="absolute left-[71px] top-[57px] w-[200px]"
        />
        <div className="absolute left-[83px] top-[290px] flex h-[393px] w-[620px] flex-col justify-center">
          <p style={{ ...HEAD, color: "#c94f00", fontSize: 20 }}>Proposal Kegiatan</p>
          <p
            className="mt-3 break-words"
            style={{
              ...HEAD,
              lineHeight: 1.15,
              fontSize: p.judul.length > 80 ? 27 : p.judul.length > 45 ? 35 : 44,
            }}
          >
            {p.judul || "Nama kegiatan"}
          </p>
          <p className="mt-3" style={{ ...HEAD, fontWeight: 400, fontSize: 19 }}>
            {p.keterangan}
          </p>
          {p.tema.trim() && (
            <p className="mt-6 max-w-[520px] text-[17px] italic">“{p.tema.trim()}”</p>
          )}
        </div>
        <dl className="absolute left-[83px] top-[683px] grid w-[620px] grid-cols-3 gap-4">
          {[
            ["Waktu", p.tanggal],
            ["Tempat", p.tempat],
            ["Penyelenggara", "Generasi Cerdas Beraksi"],
          ].map(
            ([label, value]) =>
              value.trim() && (
                <div key={label}>
                  <dt className="text-[13px] text-[#56607a]">{label}</dt>
                  <dd className="font-bold" style={{ color: NAVY }}>
                    {value}
                  </dd>
                </div>
              ),
          )}
        </dl>
        <div className="absolute bottom-[36px] left-[83px] text-white">
          <p className="font-bold">{p.lokasi}</p>
          {year && <p>Tahun {year}</p>}
        </div>
      </div>

      <div
        className="shadow-md ring-1 ring-black/10"
        style={{ ...PAPER, minHeight: 1123, padding: "96px 83px 72px" }}
      >
        <img src={cornerImg} alt="" className="absolute right-0 top-0 w-[190px]" />
        <img src={LOGO_URL} alt="" className="absolute left-[83px] top-[30px] w-[58px]" />
        <p className="absolute left-[150px] right-[220px] top-[62px] truncate text-[13px] text-[#56607a]">
          Proposal Kegiatan {p.judul}
        </p>
        {proposalBlocks(p).map((block, i) => (
          <PreviewBlock
            key={i}
            block={block}
            letter={String.fromCharCode(64 + (block.kind === "bab" ? ++bab : bab))}
          />
        ))}
      </div>
    </div>
  );
}

function PreviewBlock({ block, letter }: { block: Block; letter: string }) {
  switch (block.kind) {
    case "bab":
      return (
        <h2 className="mb-2 mt-6 flex text-[19px]" style={HEAD}>
          <span className="w-[35px] shrink-0 text-[#ff6a00]">{letter}.</span>
          {block.text}
        </h2>
      );
    case "sub":
      return (
        <h3 className="mb-0.5 mt-3 text-[15px]" style={HEAD}>
          {block.text}
        </h3>
      );
    case "tema":
      return (
        <p className="mb-3 text-[17px]" style={HEAD}>
          {block.text}
        </p>
      );
    case "teks":
      return <p className="mb-2.5 break-words">{block.text}</p>;
    case "angka":
    case "butir": {
      const List = block.kind === "angka" ? "ol" : "ul";
      return (
        <List
          className={`mb-3 space-y-1 pl-[35px] ${block.kind === "angka" ? "list-decimal marker:font-bold marker:text-[#001c5c]" : "list-disc marker:text-[#ff6a00]"}`}
        >
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </List>
      );
    }
    case "tabel":
      return (
        <table className="w-full table-fixed border-collapse border-y-[1.5px] border-[#001c5c] text-[14.5px]">
          <colgroup>
            {block.widths.map((w, i) => (
              <col key={i} style={{ width: `${(w / 9412) * 100}%` }} />
            ))}
          </colgroup>
          {block.head && (
            <thead className="bg-[#001c5c] text-white">
              <tr>
                {block.head.map((h, i) => (
                  <th
                    key={h}
                    className={`px-2.5 py-1.5 ${block.right?.includes(i) ? "text-right" : "text-left"}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {block.rows.map((row, r) => (
              <tr key={r} className="border-t border-[#cbd3e3]">
                {row.map((cell, i) => (
                  <td
                    key={i}
                    className={`break-words px-2.5 py-1.5 ${block.right?.includes(i) ? "text-right" : ""} ${i === 0 || row[0] === "Total" ? "font-bold" : ""}`}
                    style={i === 0 ? { color: NAVY } : undefined}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "ttd":
      return (
        <div className="mt-6 text-center">
          <p className="ml-auto w-1/2">{block.tempatTanggal}</p>
          <div className="grid grid-cols-2 gap-y-6">
            {block.rows.map((r, i) => (
              <div
                key={i}
                className={i === block.rows.length - 1 && i % 2 === 0 ? "col-start-2" : ""}
              >
                <p>{r.jabatan}</p>
                <p className="mt-16 font-bold" style={{ color: NAVY }}>
                  {r.nama}
                </p>
              </div>
            ))}
          </div>
        </div>
      );
  }
}

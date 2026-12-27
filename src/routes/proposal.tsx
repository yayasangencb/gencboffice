import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page";
import { PREVIEW_WIDTH, ProposalPreview } from "@/components/proposal-preview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  budgetAmount,
  budgetTotal,
  emptyProposal,
  exampleProposal,
  proposalSchema,
  rupiah,
  type Proposal,
} from "@/lib/proposal";

export const Route = createFileRoute("/proposal")({
  head: () => ({ meta: [{ title: "Buat Proposal — GEN-CB Office" }] }),
  component: ProposalPage,
});

const DRAFT_KEY = "gencb_proposal_draft";

function readDraft(): Proposal {
  try {
    const draft = proposalSchema.safeParse(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null"));
    return draft.success ? draft.data : exampleProposal();
  } catch {
    return exampleProposal();
  }
}

function ProposalPage() {
  const [proposal, setProposal] = useState<Proposal>(readDraft);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(0);
  const [height, setHeight] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<Proposal>) => setProposal((p) => ({ ...p, ...patch }));

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(proposal));
      } catch {
        toast.error("Draf tidak tersimpan di perangkat ini. Unduh Word sebelum menutup halaman.", {
          id: "draf-proposal",
        });
      }
    }, 400);
    return () => window.clearTimeout(id);
  }, [proposal]);

  useEffect(() => {
    const stage = stageRef.current;
    const paper = paperRef.current;
    if (!stage || !paper) return;
    const fit = () => {
      setScale(Math.min(stage.clientWidth / PREVIEW_WIDTH, 1));
      setHeight(paper.offsetHeight);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);
    ro.observe(paper);
    return () => ro.disconnect();
  }, []);

  const replace = (next: Proposal, message: string) => {
    const before = proposal;
    setProposal(next);
    toast(message, { action: { label: "Urungkan", onClick: () => setProposal(before) } });
  };

  const download = async () => {
    if (!proposal.judul.trim()) {
      toast.error("Isi nama kegiatan dulu");
      document.getElementById("proposal-judul")?.focus();
      return;
    }
    setBusy(true);
    try {
      const [{ generateProposalDocx }, { downloadBlob }] = await Promise.all([
        import("@/lib/proposal-docx"),
        import("@/lib/letter-export"),
      ]);
      const name = proposal.judul
        .replace(/[\\/:*?"<>|]+/g, " ")
        .trim()
        .slice(0, 120);
      downloadBlob(await generateProposalDocx(proposal), `Proposal ${name}.docx`);
    } catch (e) {
      toast.error(
        "Proposal gagal dibuat: " + (e instanceof Error ? e.message : "coba sekali lagi"),
      );
    } finally {
      setBusy(false);
    }
  };

  const line = (
    key:
      "judul" | "keterangan" | "tema" | "tanggal" | "waktu" | "tempat" | "lokasi" | "tempatTanggal",
    label: string,
    placeholder?: string,
  ) => (
    <Field id={`proposal-${key}`} label={label}>
      <Input
        id={`proposal-${key}`}
        value={proposal[key]}
        placeholder={placeholder}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </Field>
  );
  const area = (key: "latar" | "tujuan" | "sasaran" | "penutup", label: string, rows: number) => (
    <Field id={`proposal-${key}`} label={label}>
      <Textarea
        id={`proposal-${key}`}
        rows={rows}
        value={proposal[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </Field>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6">
      <PageHeader
        title="Buat proposal"
        description="Draf tersimpan di perangkat ini. Bagian yang kosong tidak ikut ke proposal."
      >
        <Button
          variant="outline"
          onClick={() => replace(exampleProposal(), "Contoh proposal MTQ dimuat")}
        >
          Isi contoh MTQ
        </Button>
        <Button variant="outline" onClick={() => replace(emptyProposal(), "Proposal dikosongkan")}>
          Mulai kosong
        </Button>
        <Button disabled={busy} onClick={download}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Unduh Word
        </Button>
      </PageHeader>

      <div className="grid items-start gap-8 lg:grid-cols-[26rem_1fr]">
        <div className="min-w-0 space-y-8">
          <Group title="Sampul dan jadwal">
            {line("judul", "Nama kegiatan")}
            {line("keterangan", "Tingkat atau keterangan")}
            {line("tema", "Tema")}
            <div className="grid grid-cols-2 gap-3">
              {line("tanggal", "Tanggal", "16 Juni 2026")}
              {line("waktu", "Waktu", "07.00 – 16.00 WIB")}
            </div>
            {line("tempat", "Tempat")}
            {line("lokasi", "Alamat di sampul")}
          </Group>

          <Group title="Isi">
            {area("latar", "Latar belakang, satu paragraf per baris", 10)}
            {area("tujuan", "Tujuan, satu butir per baris", 6)}
            {area("sasaran", "Sasaran peserta", 3)}
          </Group>

          <Rows
            title="Bentuk kegiatan"
            item="Kegiatan"
            rows={proposal.kegiatan}
            fields={[
              { key: "nama", label: "Nama" },
              { key: "ketentuan", label: "Ketentuan peserta" },
              { key: "teknis", label: "Teknis pelaksanaan", area: true },
            ]}
            blank={{ nama: "", ketentuan: "", teknis: "" }}
            onChange={(kegiatan) => set({ kegiatan })}
          />
          <Rows
            title="Bagian tambahan"
            help="Untuk penilaian, hadiah, atau hal lain. Awali baris dengan tanda - untuk membuat daftar."
            item="Bagian"
            rows={proposal.tambahan}
            fields={[
              { key: "judul", label: "Judul bagian" },
              { key: "isi", label: "Isi", area: true },
            ]}
            blank={{ judul: "", isi: "" }}
            onChange={(tambahan) => set({ tambahan })}
          />
          <Rows
            title="Rundown acara"
            item="Acara"
            rows={proposal.rundown}
            columns="8rem 1fr"
            fields={[
              { key: "waktu", label: "Waktu" },
              { key: "acara", label: "Acara" },
            ]}
            blank={{ waktu: "", acara: "" }}
            onChange={(rundown) => set({ rundown })}
          />
          <Rows
            title="Susunan panitia"
            help="Jabatan tanpa nama tidak ikut dicetak."
            item="Panitia"
            rows={proposal.panitia}
            columns="1fr 1fr"
            fields={[
              { key: "jabatan", label: "Jabatan" },
              { key: "nama", label: "Nama" },
            ]}
            blank={{ jabatan: "", nama: "" }}
            onChange={(panitia) => set({ panitia })}
          />
          <Rows
            title="Rencana anggaran"
            item="Anggaran"
            rows={proposal.anggaran}
            columns="4.5rem 5.5rem 1fr"
            fields={[
              { key: "uraian", label: "Uraian", wide: true },
              { key: "volume", label: "Volume", numeric: true },
              { key: "satuan", label: "Satuan" },
              { key: "harga", label: "Harga satuan (Rp)", numeric: true },
            ]}
            blank={{ uraian: "", volume: "", satuan: "", harga: "" }}
            note={(r) => (r.harga.trim() ? `Jumlah ${rupiah(budgetAmount(r))}` : "")}
            onChange={(anggaran) => set({ anggaran })}
          />
          <p className="!mt-3 text-sm font-semibold">
            Total anggaran {rupiah(budgetTotal(proposal.anggaran))}
          </p>

          <Group title="Penutup">
            {area("penutup", "Kalimat penutup", 5)}
            {line("tempatTanggal", "Tempat dan tanggal", "Sasak Panjang, 1 Juni 2026")}
          </Group>
          <Rows
            title="Tanda tangan"
            help="Hanya yang sudah diberi nama yang dicetak."
            item="Tanda tangan"
            rows={proposal.ttd}
            columns="1fr 1fr"
            fields={[
              { key: "jabatan", label: "Jabatan" },
              { key: "nama", label: "Nama" },
            ]}
            blank={{ jabatan: "", nama: "" }}
            onChange={(ttd) => set({ ttd })}
          />
        </div>

        <div className="min-w-0 lg:sticky lg:top-20">
          <p className="mb-2 text-sm text-muted-foreground">
            Pratinjau isi. Pembagian halaman mengikuti Word.
          </p>
          <div
            className="overflow-y-auto lg:max-h-[calc(100vh-8rem)]"
            tabIndex={0}
            role="region"
            aria-label="Pratinjau proposal"
          >
            <div ref={stageRef} className="overflow-hidden" style={{ height: height * scale }}>
              <div
                ref={paperRef}
                style={{
                  width: PREVIEW_WIDTH,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }}
              >
                <ProposalPreview proposal={proposal} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="border-b pb-2 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

type RowField<K> = { key: K; label: string; area?: boolean; wide?: boolean; numeric?: boolean };

function Rows<K extends string>({
  title,
  help,
  item,
  rows,
  fields,
  columns = "1fr",
  blank,
  note,
  onChange,
}: {
  title: string;
  help?: string;
  item: string;
  rows: Record<K, string>[];
  fields: RowField<K>[];
  columns?: string;
  blank: Record<K, string>;
  note?: (row: Record<K, string>) => string;
  onChange: (rows: Record<K, string>[]) => void;
}) {
  const edit = (index: number, key: K, value: string) =>
    onChange(rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)));

  return (
    <Group title={title}>
      {help && <p className="!mt-2 text-sm text-muted-foreground">{help}</p>}
      <ul className="divide-y">
        {rows.map((row, i) => (
          <li key={i} className="flex items-start gap-1 py-3 first:pt-0">
            <div className="grid min-w-0 flex-1 gap-2" style={{ gridTemplateColumns: columns }}>
              {fields.map(({ key, label, area, wide, numeric }) => {
                const props = {
                  "aria-label": `${label}, ${item.toLowerCase()} ${i + 1}`,
                  placeholder: label,
                  value: row[key],
                };
                return (
                  <div key={key} className={wide ? "col-span-full" : "min-w-0"}>
                    {area ? (
                      <Textarea
                        {...props}
                        rows={3}
                        onChange={(e) => edit(i, key, e.target.value)}
                      />
                    ) : (
                      <Input
                        {...props}
                        inputMode={numeric ? "decimal" : undefined}
                        onChange={(e) => edit(i, key, e.target.value)}
                      />
                    )}
                  </div>
                );
              })}
              {note?.(row) && (
                <p className="col-span-full text-sm text-muted-foreground">{note(row)}</p>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Hapus ${item.toLowerCase()} ${i + 1}`}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
      <Button variant="outline" size="sm" onClick={() => onChange([...rows, { ...blank }])}>
        <Plus className="h-4 w-4" /> Tambah {item.toLowerCase()}
      </Button>
    </Group>
  );
}

import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePlus2, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  GENERAL_CODE,
  cleanCode,
  createActivity,
  deleteActivity,
  fetchActivities,
  fetchNumberedLetters,
  mergeActivities,
  numberRange,
  renameActivity,
  type Activity,
} from "@/lib/letter-activities";

export function useActivities() {
  const saved = useQuery({ queryKey: ["letter-activities"], queryFn: fetchActivities });
  const letters = useQuery({ queryKey: ["letters", "numbers"], queryFn: fetchNumberedLetters });
  return {
    activities: mergeActivities(saved.data?.items ?? [], letters.data ?? []),
    saved: saved.data?.items ?? [],
    letters: letters.data,
    /** Tabel kegiatan belum dibuat di database. */
    tableMissing: saved.data?.ready === false,
    failed: saved.isError || letters.isError,
  };
}

const pad = (n: number) => String(n).padStart(3, "0");

/** Dialog membuat kegiatan baru, atau mengganti nama bila `edit` diisi. */
export function ActivityDialog({
  open,
  edit,
  existing,
  tableMissing,
  onClose,
  onSaved,
}: {
  open: boolean;
  edit?: Activity | null;
  existing: Activity[];
  tableMissing: boolean;
  onClose: () => void;
  onSaved?: (a: Activity) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        {open && (
          <ActivityForm {...{ edit, existing, tableMissing, onClose, onSaved }} key={edit?.code} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ActivityForm({
  edit,
  existing,
  tableMissing,
  onClose,
  onSaved,
}: Omit<Parameters<typeof ActivityDialog>[0], "open">) {
  const qc = useQueryClient();
  const [name, setName] = useState(edit?.name ?? "");
  const [code, setCode] = useState(edit?.code ?? "");
  const taken = !edit && existing.some((a) => a.code === code);
  const year = new Date().getFullYear();

  const save = useMutation({
    mutationFn: async () => {
      const a = { code, name: name.trim() };
      await (edit ? renameActivity(a) : createActivity(a));
      return a;
    },
    onSuccess: async (a) => {
      await qc.invalidateQueries({ queryKey: ["letter-activities"] });
      toast.success(edit ? "Nama kegiatan diperbarui" : `Kegiatan ${a.code} dibuat`);
      onSaved?.(a);
      onClose();
    },
    onError: (e: Error) => toast.error("Gagal menyimpan kegiatan: " + e.message),
  });

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <DialogHeader>
        <DialogTitle>{edit ? `Ubah nama ${edit.code}` : "Kegiatan baru"}</DialogTitle>
        <DialogDescription>
          {edit
            ? "Kode tidak bisa diganti karena sudah menjadi bagian nomor surat."
            : "Setiap kegiatan punya urutan nomor sendiri, mulai dari 001."}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="kegiatan-nama">Nama kegiatan atau instansi</Label>
        <Input
          id="kegiatan-nama"
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          placeholder="Kerja sama Koperasi Prasaja"
        />
      </div>
      {!edit && (
        <div className="space-y-1.5">
          <Label htmlFor="kegiatan-kode">Kode di nomor surat</Label>
          <Input
            id="kegiatan-kode"
            className="font-mono"
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value))}
            placeholder="PRASAJA"
          />
          <p className={`text-xs ${taken ? "text-destructive" : "text-muted-foreground"}`}>
            {taken ? `Kode ${code} sudah ada.` : `Contoh: 001/${code || "KODE"}/GEN-CB/I/${year}`}
          </p>
        </div>
      )}
      {tableMissing && (
        <p className="rounded-md border border-destructive/40 p-3 text-xs text-destructive">
          Tabel kegiatan belum ada di database. Jalankan berkas migrasi
          20261222090000_kegiatan_surat.sql di Lovable terlebih dahulu.
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Batal
        </Button>
        <Button
          type="submit"
          disabled={!name.trim() || code.length < 2 || taken || tableMissing || save.isPending}
        >
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Simpan
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Daftar kegiatan di Arsip: kode, nama, rentang nomor. Klik untuk menyaring surat. */
export function ActivityList({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (code: string) => void;
}) {
  const qc = useQueryClient();
  const { activities, saved, letters, tableMissing, failed } = useActivities();
  const [dialog, setDialog] = useState<{ edit: Activity | null } | null>(null);
  const remove = useMutation({
    mutationFn: deleteActivity,
    onSuccess: (_, code) => {
      toast.success(`Kegiatan ${code} dihapus`);
      if (selected === code) onSelect("");
      qc.invalidateQueries({ queryKey: ["letter-activities"] });
    },
    onError: (e: Error) => toast.error("Gagal menghapus kegiatan: " + e.message),
  });

  return (
    <section className="mb-4 rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="font-semibold">Kegiatan</h2>
        <Button size="sm" variant="outline" onClick={() => setDialog({ edit: null })}>
          <Plus className="h-4 w-4" /> Kegiatan baru
        </Button>
      </div>
      {failed && (
        <p className="px-4 py-3 text-sm text-destructive">
          Daftar kegiatan gagal dimuat. Muat ulang halaman ini.
        </p>
      )}
      <ul className="divide-y">
        {activities.map((a) => {
          const range = letters && numberRange(letters, a.code);
          const missing = range?.missing ?? [];
          const removable =
            !!letters && !range && a.code !== GENERAL_CODE && saved.some((s) => s.code === a.code);
          return (
            <li
              key={a.code}
              className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 ${selected === a.code ? "bg-primary/5" : ""}`}
            >
              <button
                type="button"
                aria-pressed={selected === a.code}
                title={selected === a.code ? "Tampilkan semua surat" : `Tampilkan surat ${a.code}`}
                onClick={() => onSelect(selected === a.code ? "" : a.code)}
                className="min-w-0 flex-1 basis-56 rounded text-left focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="flex items-baseline gap-2">
                  <span className="font-mono text-sm font-semibold text-primary">{a.code}</span>
                  <span className="truncate text-sm">{a.name || "Belum diberi nama"}</span>
                </span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {range
                    ? `Nomor ${pad(range.first)}–${pad(range.last)} (${range.year}), ${range.total} surat`
                    : letters
                      ? "Belum ada surat, mulai dari 001"
                      : "Memuat…"}
                  {missing.length > 0 &&
                    `. Tidak ada: ${missing.slice(0, 5).map(pad).join(", ")}${missing.length > 5 ? ", …" : ""}`}
                </span>
              </button>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" asChild>
                  <Link to="/surat" search={{ kegiatan: a.code }}>
                    <FilePlus2 className="h-4 w-4" /> Buat surat
                  </Link>
                </Button>
                <Button size="sm" variant="ghost" asChild>
                  <Link to="/surat" search={{ kegiatan: a.code, unggah: true }}>
                    <Upload className="h-4 w-4" /> Upload
                  </Link>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Ubah nama ${a.code}`}
                  onClick={() => setDialog({ edit: a })}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                {removable && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    aria-label={`Hapus kegiatan ${a.code}`}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(a.code)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <ActivityDialog
        open={!!dialog}
        edit={dialog?.edit}
        existing={activities}
        tableMissing={tableMissing}
        onClose={() => setDialog(null)}
      />
    </section>
  );
}

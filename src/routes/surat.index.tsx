import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import QRCode from "qrcode";
import { toast } from "sonner";
import { z } from "zod";
import {
  Bold,
  ChevronDown,
  FileDown,
  FilePlus2,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Plus,
  Printer,
  Save,
  SeparatorHorizontal,
  Sparkles,
  Upload,
} from "lucide-react";
import { RequireAuth } from "@/components/app-shell";
import { ActivityDialog, useActivities } from "@/components/letter-activities";
import { LetterPages, LetterSheet, useLetterPages } from "@/components/letter-preview";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { generateLetterContent } from "@/lib/ai.functions";
import { LETTER_TYPES, dayName, formatIdDate, formatLetterNumber, todayISO } from "@/lib/brand";
import {
  LETTER_TEMPLATES,
  PAGE_BREAK,
  TITLED_TYPES,
  findPlaceholders,
  type LetterData,
  type SignMode,
} from "@/lib/letter-content";
import { downloadBlob, generateLetterDocx, generateLetterPdf } from "@/lib/letter-export";
import {
  GENERAL_CODE,
  cleanCode,
  codeOf,
  fetchNumberedLetters,
  isLegacyCode,
  isNumberUsed,
  nextNumber,
  suggestedNumber,
} from "@/lib/letter-activities";
import { codeFromName, parsePastedLetter, type PastedLetter } from "@/lib/letter-paste";
import { fetchOrganization, type Organization } from "@/lib/org";

const searchSchema = z.object({
  /** Edit surat dari arsip. */
  id: z.string().optional(),
  /** Buat surat baru dengan menyalin surat di arsip. */
  salin: z.string().optional(),
  /** Surat baru untuk kode kegiatan ini. */
  kegiatan: z.string().optional(),
  /** Langsung membuka upload surat. */
  unggah: z.boolean().optional(),
});

export const Route = createFileRoute("/surat/")({
  validateSearch: searchSchema,
  head: () => ({ meta: [{ title: "Buat Surat — GEN-CB Office" }] }),
  component: () => (
    <RequireAuth>
      <SuratPage />
    </RequireAuth>
  ),
});

const DEFAULT_FORM = {
  lampiran: "",
  perihal: "",
  kepada: "",
  instansi: "",
  alamat: "",
  isi_surat: "",
  hari: "",
  tanggal_acara: "",
  jam: "",
  tempat: "",
  tempat_surat: "",
  salam_pembuka: "Dengan hormat,",
  penutup:
    "Demikian surat ini kami sampaikan. Atas perhatian dan kerja samanya, kami ucapkan terima kasih.",
  jabatan: "Ketua",
  judul: "",
  judul_atas: "",
  kode_nomor: GENERAL_CODE,
  ttd_mode: "sekretaris_ketua" as SignMode,
  mitra_instansi: "",
  mitra_jabatan: "",
  mitra_nama: "",
  kop_semua: false,
  font_size: 12,
  line_height: 1.5,
};

type Form = typeof DEFAULT_FORM;
type Signers = Pick<
  LetterData,
  "ketua_name" | "sekretaris_name" | "ttd_ketua_url" | "ttd_sekretaris_url"
>;

const pickSigners = (
  src: { [K in keyof Signers]?: unknown } | Record<string, unknown>,
): Signers => ({
  ketua_name: String(src.ketua_name ?? ""),
  sekretaris_name: String(src.sekretaris_name ?? ""),
  ttd_ketua_url: String(src.ttd_ketua_url ?? ""),
  ttd_sekretaris_url: String(src.ttd_sekretaris_url ?? ""),
});
/** Gambar tanda tangan hanya ikut bila namanya sama dengan pengurus di Pengaturan. */
const signersFor = (org: Organization | undefined, ketua: string, sekretaris: string): Signers => {
  const same = (a: string, b?: string | null) =>
    !!a.trim() && a.trim().toLowerCase() === (b ?? "").trim().toLowerCase();
  return {
    ketua_name: ketua,
    sekretaris_name: sekretaris,
    ttd_ketua_url: same(ketua, org?.ketua_name) ? (org?.ttd_ketua_url ?? "") : "",
    ttd_sekretaris_url: same(sekretaris, org?.sekretaris_name)
      ? (org?.ttd_sekretaris_url ?? "")
      : "",
  };
};
/** Nomor milik surat ini, atau nomor yang dipilih untuk draf dan belum disimpan. */
type Reserved = { num: number; year: number; code: string };
type Draft = {
  typeCode: string;
  /** false = mengikuti tanggal hari ini sampai surat disimpan. */
  manualDate: boolean;
  letterDate: string;
  /** true = pengguna mengetik nomor sendiri di customLetterNumber. */
  manualNumber: boolean;
  customLetterNumber: string;
  reserved: Reserved | null;
  aiPrompt: string;
  /** null = ikut pengurus di Pengaturan. Terisi = nama khusus surat ini, atau yang tercatat di arsip. */
  signers: Signers | null;
  form: Form;
};

const DRAFT_KEY = "gencb_surat_draft";
const QR_OPTIONS = { margin: 1, width: 440 };
const verifyUrlOf = (id: string) => `${window.location.origin}/verify/${id}`;

const emptyDraft = (): Draft => ({
  typeCode: "UND",
  manualDate: false,
  letterDate: todayISO(),
  manualNumber: false,
  customLetterNumber: "",
  reserved: null,
  aiPrompt: "",
  signers: null,
  form: DEFAULT_FORM,
});

function readDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Draft>;
    // Draf versi lama belum punya semua kolom.
    return {
      ...emptyDraft(),
      manualNumber: !!parsed.customLetterNumber,
      ...parsed,
      letterDate: (parsed.manualDate && parsed.letterDate) || todayISO(),
      form: { ...DEFAULT_FORM, ...parsed.form },
    };
  } catch {
    return null;
  }
}

/** Bagian yang ikut tersimpan ke arsip; dipakai untuk mendeteksi perubahan. */
const snapshot = (d: Draft) =>
  JSON.stringify([
    d.typeCode,
    d.letterDate,
    d.manualNumber ? d.customLetterNumber : null,
    d.signers,
    Object.entries(d.form).sort(),
  ]);

const yearOf = (iso: string) => Number(iso.slice(0, 4));

const SIGN_MODES: { value: SignMode; label: string }[] = [
  { value: "sekretaris_ketua", label: "Sekretaris dan Ketua" },
  { value: "ketua", label: "Ketua saja" },
  { value: "ketua_mitra", label: "Ketua dan pihak mitra" },
  { value: "tanpa", label: "Tanpa blok tanda tangan" },
];

function SuratPage() {
  const { id: editId, salin: copyId, kegiatan, unggah } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: org, isError: orgError } = useQuery({
    queryKey: ["org"],
    queryFn: fetchOrganization,
  });
  const genAI = useServerFn(generateLetterContent);
  const { activities, letters, tableMissing } = useActivities();

  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const {
    typeCode,
    letterDate,
    manualNumber,
    customLetterNumber,
    reserved,
    aiPrompt,
    signers,
    form,
  } = draft;
  const patch = useCallback((p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p })), []);
  const upd = useCallback(
    <K extends keyof Form>(k: K, v: Form[K]) =>
      setDraft((d) => ({ ...d, form: { ...d.form, [k]: v } })),
    [],
  );

  const [qr, setQr] = useState("");
  /** Id surat baru, ditentukan sebelum disimpan supaya QR sudah tampil di pratinjau. */
  const [newId, setNewId] = useState<string | null>(null);
  const [activityOpen, setActivityOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  /** Surat-surat di dalam berkas yang diunggah; satu berkas bisa memuat banyak surat. */
  const [fileLetters, setFileLetters] = useState<string[]>([]);
  const [fileIndex, setFileIndex] = useState(0);
  const [reading, setReading] = useState(false);
  /** Kosong = kode ditebak dari isi surat. */
  const [pasteCode, setPasteCode] = useState("");
  /** null = belum diubah pengguna, jadi memakai nomor saran. */
  const [pasteNumber, setPasteNumber] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState<null | "ai" | "save" | "pdf" | "docx" | "print">(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [mobileView, setMobileView] = useState<"form" | "preview">("form");
  const [mounted, setMounted] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const loadedKey = useRef<string | null>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const key = editId ? `id:${editId}` : copyId ? `salin:${copyId}` : `draft:${kegiatan ?? ""}`;
    // Setelah surat baru disimpan, URL berubah ke ?id=… tetapi isinya sudah ada di layar.
    if (loadedKey.current === key) return;
    loadedKey.current = key;

    if (!editId && !copyId) {
      const stored = readDraft() ?? emptyDraft();
      setDraft(
        kegiatan
          ? {
              ...stored,
              manualNumber: false,
              form: { ...stored.form, kode_nomor: cleanCode(kegiatan) || GENERAL_CODE },
            }
          : stored,
      );
      setSavedId(null);
      setSavedSnapshot(null);
      setQr("");
      setLoadState("ready");
      return;
    }

    setLoadState("loading");
    (async () => {
      const { data, error } = await supabase
        .from("letters" as never)
        .select("*" as never)
        .eq("id" as never, (editId ?? copyId) as never)
        .single();
      if (loadedKey.current !== key) return;
      if (error) {
        setLoadState("error");
        return;
      }
      const row = data as unknown as Record<string, unknown> & {
        payload: Partial<LetterData> | null;
      };
      const loadedForm = { ...DEFAULT_FORM };
      for (const k of Object.keys(DEFAULT_FORM) as (keyof Form)[]) {
        const value = row[k] ?? row.payload?.[k];
        if (value != null) (loadedForm as Record<string, unknown>)[k] = value;
      }
      const type = String(row.letter_type || "UND");
      const date = String(row.letter_date || todayISO());

      if (editId) {
        const number = String(row.letter_number || "");
        const num = Number(row.number_int) || 0;
        const code = codeOf(number);
        const isAuto =
          num > 0 && !!code && number === formatLetterNumber(num, code, new Date(date));
        if (code) loadedForm.kode_nomor = code;
        const recorded = pickSigners(row);
        const next: Draft = {
          ...emptyDraft(),
          typeCode: type,
          manualDate: true,
          letterDate: date,
          manualNumber: !isAuto,
          customLetterNumber: isAuto ? "" : number,
          reserved: isAuto ? { num, year: Number(row.year) || yearOf(date), code } : null,
          signers: recorded.ketua_name || recorded.sekretaris_name ? recorded : null,
          form: loadedForm,
        };
        setDraft(next);
        setSavedId(String(row.id));
        setSavedSnapshot(snapshot(next));
        setQr(String(row.qr_data || ""));
      } else {
        const previous = readDraft();
        const code = codeOf(String(row.letter_number || ""));
        loadedForm.kode_nomor = code && !isLegacyCode(code) ? code : GENERAL_CODE;
        setDraft({ ...emptyDraft(), typeCode: type, form: loadedForm });
        setSavedId(null);
        setSavedSnapshot(null);
        setQr("");
        toast.success("Surat disalin. Nomor baru diambil saat disimpan.", {
          duration: 10_000,
          action: previous?.form.isi_surat
            ? { label: "Kembalikan draf lama", onClick: () => setDraft(previous) }
            : undefined,
        });
      }
      setLoadState("ready");
    })();
  }, [editId, copyId, kegiatan]);

  useEffect(() => {
    if (loadState !== "ready" || savedId || editId || qr) return;
    let cancelled = false;
    const id = crypto.randomUUID();
    setNewId(null);
    QRCode.toDataURL(verifyUrlOf(id), QR_OPTIONS).then((url) => {
      if (cancelled) return;
      setNewId(id);
      setQr(url);
    });
    return () => {
      cancelled = true;
    };
  }, [loadState, savedId, editId, qr]);

  // Datang dari tombol "Upload" di arsip.
  useEffect(() => {
    if (!unggah || loadState !== "ready") return;
    setPasteCode(cleanCode(kegiatan ?? ""));
    setPasteNumber(null);
    setPasteOpen(true);
    navigate({ to: "/surat", search: { kegiatan }, replace: true });
  }, [unggah, kegiatan, loadState, navigate]);

  // Draf surat baru disimpan otomatis di perangkat ini.
  useEffect(() => {
    if (loadState !== "ready" || savedId || editId) return;
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [loadState, savedId, editId, draft]);

  // Tab yang dibiarkan terbuka melewati tengah malam tetap memakai tanggal hari ini.
  useEffect(() => {
    if (savedId) return;
    const refresh = () =>
      setDraft((d) =>
        d.manualDate || d.letterDate === todayISO() ? d : { ...d, letterDate: todayISO() },
      );
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [savedId]);

  const dirty = snapshot(draft) !== savedSnapshot;
  const hasContent = !!(form.isi_surat.trim() || form.perihal.trim());

  useEffect(() => {
    if (!savedId || !dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [savedId, dirty]);

  const year = yearOf(letterDate);
  const numberCode = form.kode_nomor || GENERAL_CODE;
  const activeReserved =
    reserved && reserved.year === year && reserved.code === numberCode ? reserved : null;
  const autoNum = activeReserved?.num ?? (letters && nextNumber(letters, numberCode, year));
  const autoNumber = autoNum ? formatLetterNumber(autoNum, numberCode, new Date(letterDate)) : null;
  const letterNumber =
    (manualNumber && customLetterNumber.trim()) ||
    autoNumber ||
    formatLetterNumber(0, numberCode, new Date(letterDate)).replace(/^000/, "…");

  // Surat baru selalu memakai TTD terbaru dari Pengaturan; surat arsip tetap seperti saat disimpan.
  const activeSigners = useMemo<Signers>(() => {
    if (!signers) return pickSigners(org ?? {});
    return savedId ? signers : signersFor(org, signers.ketua_name, signers.sekretaris_name);
  }, [signers, savedId, org]);

  const letterData = useMemo<LetterData>(
    () => ({
      ...form,
      letter_number: letterNumber,
      letter_date: letterDate,
      ...activeSigners,
      qr_data_url: qr,
    }),
    [form, letterNumber, letterDate, activeSigners, qr],
  );
  const { pages, measurer } = useLetterPages(letterData);

  // TTD yang ada di Pengaturan tetapi belum tampil di surat ini.
  const signable = signersFor(org, activeSigners.ketua_name, activeSigners.sekretaris_name);
  const usesKetua = form.ttd_mode !== "tanpa";
  const usesSekretaris = form.ttd_mode === "sekretaris_ketua";
  const canAddSignature =
    (usesKetua && !activeSigners.ttd_ketua_url && !!signable.ttd_ketua_url) ||
    (usesSekretaris && !activeSigners.ttd_sekretaris_url && !!signable.ttd_sekretaris_url);
  const nameMismatch =
    (usesKetua && !activeSigners.ttd_ketua_url && !!org?.ttd_ketua_url) ||
    (usesSekretaris && !activeSigners.ttd_sekretaris_url && !!org?.ttd_sekretaris_url);
  const placeholders = findPlaceholders(form.perihal, form.isi_surat);

  const changeType = (code: string) =>
    setDraft((d) => ({
      ...d,
      typeCode: code,
      form: { ...d.form, judul: TITLED_TYPES[code] ?? "" },
    }));

  const replaceForm = (next: Partial<Form>, message: string) => {
    const before = form;
    setDraft((d) => ({ ...d, form: { ...d.form, ...next } }));
    toast.success(message, {
      duration: 10_000,
      action: before.isi_surat.trim()
        ? { label: "Urungkan", onClick: () => patch({ form: before }) }
        : undefined,
    });
  };

  const withNames = (ketua: string, sekretaris: string) => signersFor(org, ketua, sekretaris);

  const pasted = useMemo(
    () => (pasteOpen && pasteText.trim().length >= 40 ? parsePastedLetter(pasteText) : null),
    [pasteOpen, pasteText],
  );
  // Pakai kegiatan yang sudah terdaftar bila disebut di surat, selain itu kode umum.
  const guessCode = (p: PastedLetter) => {
    const partnerCode = codeFromName(p.form.mitra_instansi ?? "");
    const words = p.form.perihal.toUpperCase().split(/[^A-Z0-9-]+/);
    return (
      activities.find(
        (a) =>
          a.code === codeOf(p.letterNumber) || a.code === partnerCode || words.includes(a.code),
      )?.code ?? GENERAL_CODE
    );
  };
  const targetCode = pasteCode || (pasted ? guessCode(pasted) : GENERAL_CODE);
  const targetYear = yearOf(pasted?.letterDate || todayISO());
  const writtenNumber =
    pasted && codeOf(pasted.letterNumber) === targetCode ? parseInt(pasted.letterNumber, 10) : 0;
  const targetNumber =
    pasteNumber ??
    String(writtenNumber || (letters && suggestedNumber(letters, targetCode, targetYear)) || "");
  const targetNum = /^\d{1,4}$/.test(targetNumber) ? Number(targetNumber) : 0;
  const numberTaken =
    !!letters && isNumberUsed(letters, { num: targetNum, year: targetYear, code: targetCode });

  const fileOptions = useMemo(
    () =>
      fileLetters.map((text, i) => {
        const l = parsePastedLetter(text);
        const to = [l.form.kepada, l.form.instansi].filter(Boolean).join(", ");
        return [l.letterNumber || `Surat ${i + 1}`, l.form.perihal, to].filter(Boolean).join(" · ");
      }),
    [fileLetters],
  );

  const closePaste = () => {
    setPasteOpen(false);
    setPasteText("");
    setFileLetters([]);
    setPasteNumber(null);
    setPasteCode("");
  };

  const pickLetter = (all: string[], i: number) => {
    setFileIndex(i);
    setPasteText(all[i]);
    setPasteNumber(null);
  };

  const readFile = async (file: File) => {
    setReading(true);
    try {
      if (!/\.docx$/i.test(file.name))
        throw new Error("Pilih berkas .docx. Untuk PDF atau .doc, simpan dulu sebagai .docx");
      if (file.size > 25 * 1024 * 1024) throw new Error("Ukuran berkas maksimal 25 MB");
      const { readDocx, splitLetters } = await import("@/lib/letter-docx");
      const text = await readDocx(file);
      if (text.length < 40)
        throw new Error("Tidak ada teks surat di berkas ini. Mungkin isinya hanya gambar");
      const all = splitLetters(text);
      setFileLetters(all);
      pickLetter(all, 0);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setReading(false);
    }
  };

  const applyPaste = () => {
    if (!pasted) return;
    const before = draft;
    const p = pasted;
    const form: Form = { ...DEFAULT_FORM, ...p.form };
    form.kode_nomor = savedId ? before.form.kode_nomor : targetCode;
    // Tata letak pilihan pengguna tidak ikut diatur ulang.
    form.kop_semua = before.form.kop_semua;
    form.font_size = before.form.font_size;
    form.line_height = before.form.line_height;
    setDraft((d) => ({
      ...d,
      form,
      signers:
        p.ketua || p.sekretaris
          ? withNames(p.ketua || letterData.ketua_name, p.sekretaris || letterData.sekretaris_name)
          : d.signers,
      // Surat yang sudah ada di arsip mempertahankan jenis, nomor, dan tanggalnya.
      ...(savedId
        ? {}
        : {
            typeCode: p.typeCode,
            manualDate: !!p.letterDate,
            letterDate: p.letterDate || todayISO(),
            // Nomor yang tertulis di surat dipertahankan persis bila angkanya sama.
            ...(writtenNumber === targetNum
              ? { manualNumber: true, customLetterNumber: p.letterNumber, reserved: null }
              : {
                  manualNumber: false,
                  customLetterNumber: "",
                  reserved: { num: targetNum, year: targetYear, code: targetCode },
                }),
          }),
    }));
    closePaste();
    toast.success("Surat sudah dipilah ke formulir", {
      description: p.notes.length ? `Periksa: ${p.notes.join("; ")}.` : undefined,
      duration: 12_000,
      action: { label: "Urungkan", onClick: () => setDraft(before) },
    });
  };

  const useTemplate = () => {
    const t = LETTER_TEMPLATES[typeCode];
    if (t)
      replaceForm({ isi_surat: t.isi, perihal: form.perihal || t.perihal }, "Template dimasukkan");
  };

  const runAI = async (mode: "tulis" | "rapikan") => {
    if (mode === "tulis" && aiPrompt.trim().length < 3)
      return void toast.error("Tulis dulu maksud suratnya");
    setBusy("ai");
    try {
      const letterType = LETTER_TYPES.find((t) => t.code === typeCode)?.label ?? "Surat";
      const res = await genAI({
        data: {
          letterType,
          mode,
          prompt: aiPrompt,
          isi: mode === "rapikan" ? form.isi_surat : undefined,
          context: form,
        },
      });
      replaceForm(
        { isi_surat: res.text },
        mode === "tulis" ? "Isi surat dibuat" : "Isi surat dirapikan",
      );
    } catch (e) {
      toast.error("AI gagal: " + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  /** Menyimpan bila ada perubahan. Mengembalikan data final, atau null bila gagal. */
  const save = async (): Promise<LetterData | null> => {
    if (!org) {
      toast.error("Data organisasi belum termuat. Coba lagi sebentar.");
      return null;
    }
    const missing = [
      !form.perihal.trim() && "perihal",
      !form.isi_surat.trim() && "isi surat",
    ].filter(Boolean);
    if (missing.length) {
      toast.error(`Lengkapi ${missing.join(" dan ")} terlebih dahulu`);
      return null;
    }
    if (placeholders.length) {
      toast.error(`Masih ada bagian yang belum diisi: ${placeholders.slice(0, 3).join(", ")}`);
      return null;
    }
    if (savedId && !dirty) return letterData;

    const manual = manualNumber ? customLetterNumber.trim() : "";
    if (manualNumber && !manual) {
      toast.error("Isi nomor surat, atau pilih Otomatis");
      return null;
    }
    let slot = activeReserved;
    if (!manual && !(slot && savedId)) {
      const latest = await fetchNumberedLetters();
      if (slot && isNumberUsed(latest, slot)) {
        toast.error(
          `Nomor ${String(slot.num).padStart(3, "0")} untuk ${slot.code} sudah dipakai. Klik Otomatis untuk nomor berikutnya.`,
        );
        return null;
      }
      slot ??= { num: nextNumber(latest, numberCode, year), year, code: numberCode };
    }
    const number = manual || formatLetterNumber(slot!.num, numberCode, new Date(letterDate));

    const { data: clash, error: clashError } = await supabase
      .from("letters" as never)
      .select("id, perihal")
      .eq("letter_number" as never, number as never)
      .maybeSingle();
    if (clashError) throw clashError;
    const other = clash as unknown as { id: string; perihal: string } | null;
    if (other && other.id !== savedId) {
      toast.error(`Nomor ${number} sudah dipakai surat "${other.perihal}". Gunakan nomor lain.`);
      return null;
    }

    const id = savedId ?? newId ?? crypto.randomUUID();
    const verifyUrl = verifyUrlOf(id);
    const qrData = await QRCode.toDataURL(verifyUrl, QR_OPTIONS);
    const final: LetterData = { ...letterData, letter_number: number, qr_data_url: qrData };
    const row = {
      letter_number: number,
      number_int: manual ? parseInt(manual, 10) || 0 : slot!.num,
      year,
      letter_type: typeCode,
      letter_date: letterDate,
      perihal: form.perihal,
      kepada: form.kepada,
      instansi: form.instansi,
      alamat: form.alamat,
      lampiran: form.lampiran,
      isi_surat: form.isi_surat,
      hari: form.hari,
      tanggal_acara: form.tanggal_acara || null,
      jam: form.jam,
      tempat: form.tempat,
      penutup: form.penutup,
      jabatan: form.jabatan,
      ...pickSigners(final),
      payload: final,
      qr_data: qrData,
      verify_url: verifyUrl,
    };
    const table = supabase.from("letters" as never);
    const { error } = savedId
      ? await table.update(row as never).eq("id" as never, id as never)
      : await table.insert({ id, ...row } as never);
    if (error) {
      throw new Error(
        error.code === "23505"
          ? `Nomor ${number} baru saja dipakai surat lain. ${manual ? "Gunakan nomor lain" : "Klik Simpan lagi untuk nomor berikutnya"}.`
          : error.message,
      );
    }

    if (slot && !manual) patch({ reserved: slot });
    setSavedId(id);
    // Catat TTD yang ikut tersimpan, karena surat arsip tidak lagi mengikuti Pengaturan.
    const savedSigners = signers && pickSigners(final);
    patch({ signers: savedSigners });
    setSavedSnapshot(snapshot({ ...draft, signers: savedSigners }));
    setQr(qrData);
    localStorage.removeItem(DRAFT_KEY);
    queryClient.invalidateQueries({ queryKey: ["letters"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    if (!savedId) {
      loadedKey.current = `id:${id}`;
      navigate({ to: "/surat", search: { id }, replace: true });
    }
    toast.success(`Tersimpan di arsip dengan nomor ${number}`);
    return final;
  };

  const run = async (kind: "save" | "pdf" | "docx" | "print") => {
    setBusy(kind);
    try {
      const final = await save();
      if (!final || kind === "save") return;
      const name = `${final.letter_number.replace(/[\\/:*?"<>|]/g, "-")} ${final.perihal}`
        .slice(0, 120)
        .trim();
      if (kind === "docx") {
        downloadBlob(await generateLetterDocx(final), `${name}.docx`);
        return;
      }
      // Beri waktu React merender nomor dan QR yang baru, lalu tunggu semua gambar siap.
      await new Promise((r) => setTimeout(r, 80));
      const sheets = Array.from(
        printRef.current?.querySelectorAll<HTMLElement>("[data-letter-sheet]") ?? [],
      );
      await Promise.all(
        sheets.flatMap((s) =>
          Array.from(s.querySelectorAll("img"), (i) => i.decode().catch(() => undefined)),
        ),
      );
      if (kind === "pdf") {
        downloadBlob(await generateLetterPdf(sheets, final.perihal), `${name}.pdf`);
      } else {
        const title = document.title;
        document.title = name;
        window.print();
        document.title = title;
      }
    } catch (e) {
      toast.error((kind === "save" ? "Gagal menyimpan: " : "Gagal: ") + (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const startNew = () => {
    localStorage.removeItem(DRAFT_KEY);
    loadedKey.current = "draft:";
    setDraft(emptyDraft());
    setSavedId(null);
    setSavedSnapshot(null);
    setQr("");
    setLoadState("ready");
    navigate({ to: "/surat", search: {}, replace: true });
  };

  if (loadState === "error") {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="text-lg font-semibold">Surat tidak dapat dibuka</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Surat mungkin sudah dihapus, atau koneksi sedang bermasalah.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/admin" hash="arsip">
              Ke arsip
            </Link>
          </Button>
          <Button onClick={startNew}>Buat surat baru</Button>
        </div>
      </div>
    );
  }

  const status = savedId
    ? dirty
      ? "Ada perubahan yang belum disimpan"
      : "Tersimpan di arsip"
    : "Draf tersimpan otomatis di perangkat ini";
  const isTitled = !!form.judul;
  const spin = <Loader2 className="h-4 w-4 animate-spin" />;

  return (
    <div className="-mb-12 lg:flex lg:h-[calc(100vh-3.5rem)] lg:flex-col lg:overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-3 md:px-6">
        <div className="min-w-0">
          <h1 className="text-lg font-bold leading-tight">
            {savedId ? "Edit surat" : "Surat baru"}
          </h1>
          <p
            className={`text-xs ${savedId && dirty ? "font-medium text-destructive" : "text-muted-foreground"}`}
          >
            {status}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={!!busy}
            onClick={() => (dirty && hasContent ? setConfirmNew(true) : startNew())}
          >
            <FilePlus2 className="h-4 w-4" /> Baru
          </Button>
          <Button variant="outline" size="sm" disabled={!!busy} onClick={() => run("print")}>
            {busy === "print" ? spin : <Printer className="h-4 w-4" />} Cetak
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={!!busy}>
                {busy === "pdf" || busy === "docx" ? spin : <FileDown className="h-4 w-4" />} Unduh
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => run("pdf")}>PDF (.pdf)</DropdownMenuItem>
              <DropdownMenuItem onClick={() => run("docx")}>Word (.docx)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" disabled={!!busy || (!!savedId && !dirty)} onClick={() => run("save")}>
            {busy === "save" ? spin : <Save className="h-4 w-4" />} Simpan
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 border-b bg-card lg:hidden">
        {(["form", "preview"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={mobileView === v}
            onClick={() => setMobileView(v)}
            className={`border-b-2 py-2.5 text-sm ${mobileView === v ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground"}`}
          >
            {v === "form" ? "Isian" : `Pratinjau (${pages.length} hal.)`}
          </button>
        ))}
      </div>

      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(340px,420px)_1fr]">
        <div
          className={`divide-y bg-card lg:block lg:overflow-y-auto lg:border-r ${mobileView === "form" ? "" : "hidden"}`}
          aria-busy={loadState === "loading"}
        >
          <div className="px-4 py-4 md:px-6">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setPasteOpen(true)}
            >
              <Upload className="h-4 w-4" /> Upload atau tempel surat
            </Button>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Sudah punya suratnya di Word atau WhatsApp? Kolom terisi sendiri, tinggal diperiksa.
            </p>
          </div>

          <Section title="Identitas surat">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Jenis surat">
                {(id) => (
                  <Select value={typeCode} onValueChange={changeType}>
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LETTER_TYPES.map((t) => (
                        <SelectItem key={t.code} value={t.code}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <Field label="Kegiatan">
                {(id) => (
                  <Select
                    value={numberCode}
                    disabled={manualNumber}
                    onValueChange={(v) =>
                      v === "+" ? setActivityOpen(true) : upd("kode_nomor", v)
                    }
                  >
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(activities.some((a) => a.code === numberCode)
                        ? activities
                        : [...activities, { code: numberCode, name: "" }]
                      ).map((a) => (
                        <SelectItem key={a.code} value={a.code}>
                          {a.name ? `${a.code} · ${a.name}` : a.code}
                        </SelectItem>
                      ))}
                      <SelectItem value="+">Kegiatan baru…</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </Field>
            </div>
            <Field label="Tanggal surat">
              {(id) => (
                <div className="flex flex-wrap gap-2">
                  <ModeToggle
                    label="Cara mengisi tanggal"
                    manual={draft.manualDate}
                    onChange={(manual) =>
                      patch({ manualDate: manual, ...(manual ? {} : { letterDate: todayISO() }) })
                    }
                  />
                  {draft.manualDate ? (
                    <Input
                      id={id}
                      type="date"
                      className="min-w-40 flex-1"
                      value={letterDate}
                      onChange={(e) => e.target.value && patch({ letterDate: e.target.value })}
                    />
                  ) : (
                    <Input
                      id={id}
                      readOnly
                      className="min-w-40 flex-1 bg-muted text-muted-foreground"
                      value={formatIdDate(letterDate)}
                    />
                  )}
                </div>
              )}
            </Field>
            <Field
              label="Nomor surat"
              hint={
                manualNumber
                  ? "Ketik nomor lengkap. Nomor yang sudah dipakai akan ditolak."
                  : activeReserved
                    ? savedId
                      ? "Nomor ini sudah menjadi milik surat ini."
                      : "Nomor pilihan Anda. Klik Otomatis untuk memakai nomor berikutnya."
                    : `Nomor berikutnya untuk ${numberCode}, dipastikan saat surat disimpan.`
              }
            >
              {(id) => (
                <div className="flex flex-wrap gap-2">
                  <ModeToggle
                    label="Cara penomoran"
                    manual={manualNumber}
                    onChange={(manual) =>
                      patch({
                        manualNumber: manual,
                        ...(!manual && !savedId ? { reserved: null } : {}),
                        // Mulai dari nomor otomatis supaya tinggal diubah angkanya.
                        customLetterNumber:
                          customLetterNumber || (manual ? (autoNumber ?? "") : ""),
                      })
                    }
                  />
                  <Input
                    id={id}
                    className="min-w-64 flex-1 read-only:bg-muted read-only:text-muted-foreground"
                    readOnly={!manualNumber}
                    value={manualNumber ? customLetterNumber : (autoNumber ?? "")}
                    onChange={(e) => patch({ customLetterNumber: e.target.value })}
                    placeholder={manualNumber ? "001/UND/GEN-CB/I/2026" : "Otomatis"}
                  />
                </div>
              )}
            </Field>
            <TextField
              label="Perihal"
              value={form.perihal}
              onChange={(v) => upd("perihal", v)}
              placeholder="Undangan Rapat Koordinasi"
            />
            {!isTitled && (
              <TextField
                label="Judul di tengah (opsional)"
                value={form.judul_atas}
                onChange={(v) => upd("judul_atas", v)}
                placeholder="SURAT PENAWARAN KERJA SAMA"
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              {!isTitled && (
                <TextField
                  label="Lampiran"
                  value={form.lampiran}
                  onChange={(v) => upd("lampiran", v)}
                  placeholder="1 (satu) berkas"
                />
              )}
              <TextField
                label="Dibuat di"
                value={form.tempat_surat}
                onChange={(v) => upd("tempat_surat", v)}
                placeholder="Bogor"
              />
            </div>
          </Section>

          {!isTitled && (
            <Section title="Penerima">
              <TextField
                label="Kepada Yth."
                value={form.kepada}
                onChange={(v) => upd("kepada", v)}
                placeholder="Bapak/Ibu …"
              />
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="Instansi"
                  value={form.instansi}
                  onChange={(v) => upd("instansi", v)}
                />
                <TextField
                  label="Alamat (di)"
                  value={form.alamat}
                  onChange={(v) => upd("alamat", v)}
                  placeholder="Tempat"
                />
              </div>
            </Section>
          )}

          <Section
            title="Isi surat"
            action={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-primary"
                onClick={useTemplate}
              >
                Pakai template
              </Button>
            }
          >
            <BodyEditor value={form.isi_surat} onChange={(v) => upd("isi_surat", v)} />
            {placeholders.length > 0 && (
              <p className="text-xs font-medium text-destructive">
                Ganti {placeholders.length} bagian dalam kurung siku sebelum menyimpan.
              </p>
            )}
            <details className="group rounded-md border">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium">
                <Sparkles className="h-4 w-4 text-primary" /> Bantuan AI
                <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground group-open:rotate-180" />
              </summary>
              <div className="space-y-2 border-t p-3">
                <Textarea
                  rows={3}
                  aria-label="Instruksi untuk AI"
                  value={aiPrompt}
                  onChange={(e) => patch({ aiPrompt: e.target.value })}
                  placeholder="Permohonan peminjaman sound system untuk pelatihan pemuda"
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" disabled={!!busy} onClick={() => runAI("tulis")}>
                    {busy === "ai" && spin} Tulis isi surat
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!!busy || !form.isi_surat.trim()}
                    onClick={() => runAI("rapikan")}
                  >
                    Rapikan isi sekarang
                  </Button>
                </div>
              </div>
            </details>
          </Section>

          <Section title="Detail acara" note="Opsional">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tanggal">
                {(id) => (
                  <Input
                    id={id}
                    type="date"
                    value={form.tanggal_acara}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDraft((d) => ({
                        ...d,
                        form: { ...d.form, tanggal_acara: v, hari: v ? dayName(v) : "" },
                      }));
                    }}
                  />
                )}
              </Field>
              <TextField
                label="Hari"
                value={form.hari}
                onChange={(v) => upd("hari", v)}
                placeholder="Terisi otomatis"
              />
              <TextField
                label="Waktu"
                value={form.jam}
                onChange={(v) => upd("jam", v)}
                placeholder="09.00 WIB - selesai"
              />
              <TextField label="Tempat" value={form.tempat} onChange={(v) => upd("tempat", v)} />
            </div>
          </Section>

          <Section title="Penutup dan tanda tangan">
            <Field label="Kalimat penutup" hint="Kosongkan bila sudah tertulis di isi surat.">
              {(id) => (
                <Textarea
                  id={id}
                  rows={3}
                  value={form.penutup}
                  onChange={(e) => upd("penutup", e.target.value)}
                />
              )}
            </Field>
            <Field label="Penandatangan">
              {(id) => (
                <Select value={form.ttd_mode} onValueChange={(v) => upd("ttd_mode", v as SignMode)}>
                  <SelectTrigger id={id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SIGN_MODES.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            {form.ttd_mode !== "tanpa" && (
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="Jabatan GEN-CB"
                  value={form.jabatan}
                  onChange={(v) => upd("jabatan", v)}
                />
                <TextField
                  label="Nama ketua"
                  value={letterData.ketua_name}
                  onChange={(v) => patch({ signers: withNames(v, letterData.sekretaris_name) })}
                />
                {form.ttd_mode === "sekretaris_ketua" && (
                  <TextField
                    label="Nama sekretaris"
                    value={letterData.sekretaris_name}
                    onChange={(v) => patch({ signers: withNames(letterData.ketua_name, v) })}
                  />
                )}
              </div>
            )}
            {canAddSignature ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  patch({
                    signers: {
                      ...activeSigners,
                      ttd_ketua_url: activeSigners.ttd_ketua_url || signable.ttd_ketua_url,
                      ttd_sekretaris_url:
                        activeSigners.ttd_sekretaris_url || signable.ttd_sekretaris_url,
                    },
                  })
                }
              >
                Pasang TTD dari Pengaturan
              </Button>
            ) : (
              nameMismatch && (
                <p className="text-xs text-muted-foreground">
                  TTD tidak dipasang karena nama di surat berbeda dengan nama di Pengaturan.
                </p>
              )
            )}
            {form.ttd_mode === "ketua_mitra" && (
              <>
                <TextField
                  label="Instansi mitra"
                  value={form.mitra_instansi}
                  onChange={(v) => upd("mitra_instansi", v)}
                  placeholder="KOPERASI PRASAJA"
                />
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    label="Jabatan mitra"
                    value={form.mitra_jabatan}
                    onChange={(v) => upd("mitra_jabatan", v)}
                    placeholder="Ketua"
                  />
                  <TextField
                    label="Nama mitra"
                    value={form.mitra_nama}
                    onChange={(v) => upd("mitra_nama", v)}
                  />
                </div>
              </>
            )}
            <p className="text-xs text-muted-foreground">
              Nama bawaan dan gambar tanda tangan diatur di{" "}
              <Link
                to="/admin"
                hash="pengaturan"
                className="text-primary underline underline-offset-2"
              >
                Pengaturan
              </Link>
              .
            </p>
          </Section>

          <Section title="Tata letak">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ukuran huruf">
                {(id) => (
                  <Select
                    value={String(form.font_size)}
                    onValueChange={(v) => upd("font_size", Number(v))}
                  >
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="11">11 pt</SelectItem>
                      <SelectItem value="12">12 pt</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <Field label="Jarak baris">
                {(id) => (
                  <Select
                    value={String(form.line_height)}
                    onValueChange={(v) => upd("line_height", Number(v))}
                  >
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1.15">1,15</SelectItem>
                      <SelectItem value="1.3">1,3</SelectItem>
                      <SelectItem value="1.5">1,5</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </Field>
            </div>
            {!isTitled && (
              <TextField
                label="Salam pembuka"
                value={form.salam_pembuka}
                onChange={(v) => upd("salam_pembuka", v)}
              />
            )}
            <SwitchRow
              label="Kop surat di semua halaman"
              checked={form.kop_semua}
              onChange={(v) => upd("kop_semua", v)}
            />
            {TITLED_TYPES[typeCode] && (
              <SwitchRow
                label="Judul di tengah, tanpa Kepada Yth."
                checked={isTitled}
                onChange={(v) => upd("judul", v ? TITLED_TYPES[typeCode] : "")}
              />
            )}
          </Section>
        </div>

        <div
          className={`min-w-0 flex-col bg-muted lg:flex lg:min-h-0 ${mobileView === "preview" ? "flex" : "hidden"}`}
        >
          <div className="flex items-center justify-between border-b bg-card px-4 py-1.5 text-sm">
            <span className="text-muted-foreground tabular-nums">{pages.length} halaman A4</span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                aria-label="Perkecil"
                onClick={() => setZoom((z) => Math.max(0.4, (z === "fit" ? 0.8 : z) - 0.1))}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <button
                type="button"
                className="min-w-16 rounded px-2 py-1 text-xs tabular-nums hover:bg-muted"
                onClick={() => setZoom("fit")}
                title="Sesuaikan lebar"
              >
                {zoom === "fit" ? "Pas lebar" : `${Math.round(zoom * 100)}%`}
              </button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                aria-label="Perbesar"
                onClick={() => setZoom((z) => Math.min(1.5, (z === "fit" ? 0.8 : z) + 0.1))}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
            {org ? (
              <LetterPages pages={pages} data={letterData} org={org} zoom={zoom} />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {orgError
                  ? "Data organisasi gagal dimuat. Muat ulang halaman ini."
                  : "Memuat pratinjau…"}
              </p>
            )}
          </div>
        </div>
      </div>

      {measurer}
      {mounted &&
        org &&
        createPortal(
          <div ref={printRef} className="letter-print" aria-hidden>
            {pages.map((blocks, i) => (
              <LetterSheet
                key={i}
                data={letterData}
                org={org}
                blocks={blocks}
                index={i}
                total={pages.length}
              />
            ))}
          </div>,
          document.body,
        )}

      <ActivityDialog
        open={activityOpen}
        existing={activities}
        tableMissing={tableMissing}
        onClose={() => setActivityOpen(false)}
        onSaved={(a) => upd("kode_nomor", a.code)}
      />

      <Dialog open={pasteOpen} onOpenChange={(v) => (v ? setPasteOpen(true) : closePaste())}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Upload atau tempel surat</DialogTitle>
            <DialogDescription>
              Surat masuk ke draf dulu, belum ke arsip. Kata-katanya tidak diubah, hanya dipilah dan
              dirapikan.
              {hasContent && " Isian yang sekarang akan diganti."}
            </DialogDescription>
          </DialogHeader>
          <Input
            type="file"
            accept=".docx"
            aria-label="Berkas Word (.docx)"
            disabled={reading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void readFile(file);
            }}
          />
          {fileLetters.length > 1 && (
            <Field label={`Berkas ini berisi ${fileLetters.length} surat, pilih satu`}>
              {(id) => (
                <Select
                  value={String(fileIndex)}
                  onValueChange={(v) => pickLetter(fileLetters, Number(v))}
                >
                  <SelectTrigger id={id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {fileOptions.map((label, i) => (
                      <SelectItem key={i} value={String(i)}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          )}
          <Textarea
            rows={10}
            aria-label="Teks surat utuh"
            placeholder="Atau tempel teks suratnya di sini, dari judul sampai tanda tangan"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            className="max-h-[40vh]"
          />
          {!savedId && (
            <div className="grid grid-cols-[1fr_8rem] items-start gap-3">
              <Field label="Kegiatan untuk nomor">
                {(id) => (
                  <Select
                    value={targetCode}
                    onValueChange={(v) => {
                      setPasteCode(v);
                      setPasteNumber(null);
                    }}
                  >
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(activities.some((a) => a.code === targetCode)
                        ? activities
                        : [...activities, { code: targetCode, name: "" }]
                      ).map((a) => (
                        <SelectItem key={a.code} value={a.code}>
                          {a.name ? `${a.code} · ${a.name}` : a.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <Field label="Nomor urut">
                {(id) => (
                  <Input
                    id={id}
                    inputMode="numeric"
                    value={targetNumber && targetNumber.padStart(3, "0")}
                    aria-invalid={numberTaken}
                    aria-describedby="surat-nomor-info"
                    onChange={(e) =>
                      setPasteNumber(
                        e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 4),
                      )
                    }
                  />
                )}
              </Field>
              <p
                id="surat-nomor-info"
                className={`col-span-2 text-xs ${numberTaken ? "text-destructive" : "text-muted-foreground"}`}
              >
                {numberTaken
                  ? `Nomor ${targetNumber.padStart(3, "0")} untuk ${targetCode} tahun ${targetYear} sudah ada di arsip. Pilih nomor lain, atau buka surat itu di arsip untuk mengubahnya.`
                  : targetNum
                    ? `Menjadi ${
                        writtenNumber === targetNum && pasted
                          ? pasted.letterNumber
                          : formatLetterNumber(
                              targetNum,
                              targetCode,
                              new Date(pasted?.letterDate || todayISO()),
                            )
                      }`
                    : "Isi nomor urut, misalnya 002."}
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={closePaste}>
              Batal
            </Button>
            <Button
              disabled={!pasted || reading || (!savedId && (!targetNum || numberTaken))}
              onClick={applyPaste}
            >
              {reading && spin} Masukkan ke draf
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmNew} onOpenChange={setConfirmNew}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Buang isian ini?</AlertDialogTitle>
            <AlertDialogDescription>
              {savedId
                ? "Perubahan terakhir belum disimpan dan akan hilang. Versi di arsip tidak berubah."
                : "Draf ini belum disimpan ke arsip dan akan dihapus dari perangkat."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={startNew}>Buang dan mulai baru</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Section({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 px-4 py-5 md:px-6">
      <div className="flex min-h-7 items-center justify-between">
        <h2 className="text-sm font-semibold">
          {title}
          {note && <span className="ml-2 font-normal text-muted-foreground">{note}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
}) {
  const id = `surat-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children(id)}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      {(id) => (
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      )}
    </Field>
  );
}

function ModeToggle({
  label,
  manual,
  onChange,
}: {
  label: string;
  manual: boolean;
  onChange: (manual: boolean) => void;
}) {
  return (
    <div className="flex rounded-md border p-0.5" role="group" aria-label={label}>
      {[false, true].map((m) => (
        <button
          key={String(m)}
          type="button"
          aria-pressed={manual === m}
          onClick={() => onChange(m)}
          className={`rounded px-2.5 py-1 text-xs focus-visible:outline-2 focus-visible:outline-ring ${
            manual === m
              ? "bg-primary font-semibold text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {m ? "Manual" : "Otomatis"}
        </button>
      ))}
    </div>
  );
}

function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function BodyEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  /** execCommand menjaga riwayat Ctrl+Z milik browser; setter biasa menghapusnya. */
  const insert = (
    start: number,
    end: number,
    text: string,
    selectFrom: number,
    selectTo: number,
  ) => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(start, end);
    if (!document.execCommand("insertText", false, text))
      onChange(value.slice(0, start) + text + value.slice(end));
    requestAnimationFrame(() => el.setSelectionRange(selectFrom, selectTo));
  };

  const bold = () => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const text = value.slice(s, e) || "teks tebal";
    // Penanda tebal berlaku per baris.
    const out = text.replace(/[^\n]+/g, (l) =>
      /^\*\*.*\*\*$/.test(l) ? l.slice(2, -2) : `**${l}**`,
    );
    insert(s, e, out, s, s + out.length);
  };

  const list = (ordered: boolean) => {
    const el = ref.current;
    if (!el) return;
    const s = value.lastIndexOf("\n", el.selectionStart - 1) + 1;
    const nl = value.indexOf("\n", el.selectionEnd);
    const e = nl === -1 ? value.length : nl;
    let n = 0;
    const out = value
      .slice(s, e)
      .split("\n")
      .map((l) => {
        const clean = l.replace(/^\s*(?:\d{1,2}[.)]|[•\-–*]|o)\s+/, "");
        return l.trim() || s === e ? `${ordered ? `${++n}.` : "-"} ${clean}` : l;
      })
      .join("\n");
    insert(s, e, out, s + out.length, s + out.length);
  };

  const pageBreak = () => {
    const el = ref.current;
    if (!el) return;
    const at = el.selectionEnd;
    const before = at > 0 && value[at - 1] !== "\n" ? "\n" : "";
    const text = `${before}${PAGE_BREAK}\n`;
    insert(at, at, text, at + text.length, at + text.length);
  };

  const tools = [
    { label: "Tebal", icon: Bold, run: bold },
    { label: "Daftar bernomor", icon: ListOrdered, run: () => list(true) },
    { label: "Daftar poin", icon: List, run: () => list(false) },
    { label: "Mulai halaman baru di sini", icon: SeparatorHorizontal, run: pageBreak },
  ];

  return (
    <div className="overflow-hidden rounded-md border focus-within:ring-1 focus-within:ring-ring">
      <div className="flex gap-0.5 border-b bg-muted/50 p-1">
        {tools.map((t) => (
          <button
            key={t.label}
            type="button"
            title={t.label}
            aria-label={t.label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={t.run}
            className="grid h-8 w-8 place-items-center rounded hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <t.icon className="h-4 w-4" />
          </button>
        ))}
      </div>
      <Textarea
        ref={ref}
        rows={14}
        aria-label="Isi surat"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
            e.preventDefault();
            bold();
          }
        }}
        placeholder="Tulis atau tempel isi surat di sini"
        className="resize-y rounded-none border-0 leading-relaxed shadow-none focus-visible:ring-0"
      />
    </div>
  );
}

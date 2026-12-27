import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, ImagePlus, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { Meeting } from "@/lib/rapat.types";
import { formatIdDate, todayISO } from "@/lib/brand";
import {
  FLYER_FONTS,
  FLYER_SIZES,
  FLYER_TEMPLATES,
  FlyerCanvas,
  isMeeting,
  isPoster,
  type Flyer,
} from "@/components/flyer-canvas";
import { waNumber } from "@/lib/whatsapp";
import { PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/flayer")({
  validateSearch: z.object({ meetingId: z.string().optional() }),
  head: () => ({
    meta: [{ title: "Buat Flayer — GEN-CB Office" }],
    links: [
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: FLYER_FONTS },
    ],
  }),
  component: FlayerPage,
});

const DRAFT_KEY = "gencb_flyer_draft_v2";
/** Draf sebelum poster rapat menjadi tampilan awal. Isinya dibawa, desainnya diganti sekali. */
const OLD_DRAFT_KEY = "gencb_flyer_draft";

const PLACES = { meja: "Aula Desa Sasak Panjang", online: "Zoom Meeting" };
const isOnline = (place?: string | null) =>
  /\b(zoom|google meet|gmeet|teams|online|daring|virtual)\b/i.test(place ?? "");

const emptyFlyer = (): Flyer => ({
  template: "meja",
  size: "poster",
  category: "Undangan Rapat GEN-CB",
  title: "Rapat Koordinasi Pengurus",
  date: todayISO(),
  time: "09.00 WIB – selesai",
  place: PLACES.meja,
  agenda: "",
  note: "Mohon hadir 10 menit sebelum rapat dimulai.",
  theme: "",
  contact: "",
  phone: "",
  link: "",
  instagram: "gencb_official",
  youtube: "Gen-CB Official",
  facebook: "",
  photo: "",
  photoY: 50,
});

function readDraft(): Flyer {
  try {
    const base = emptyFlyer();
    const saved = localStorage.getItem(DRAFT_KEY);
    const f: Flyer = {
      ...base,
      ...JSON.parse(saved ?? localStorage.getItem(OLD_DRAFT_KEY) ?? "{}"),
    };
    if (!saved) {
      f.template = base.template;
      f.size = base.size;
      f.instagram ||= base.instagram;
      f.youtube ||= base.youtube;
    }
    if (!(f.template in FLYER_TEMPLATES)) f.template = "meja";
    if (!(f.size in FLYER_SIZES)) f.size = "feed";
    return f;
  } catch {
    return emptyFlyer();
  }
}

const clock = (t?: string | null) => (t ?? "").slice(0, 5).replace(":", ".");

const fromMeeting = (m: Meeting): Partial<Flyer> => ({
  category: m.category || "Undangan Rapat",
  title: m.title,
  date: m.meeting_date,
  time: `${clock(m.start_time)}${m.end_time ? ` – ${clock(m.end_time)}` : ""} WIB`,
  place: m.location ?? "",
  agenda: m.agenda ?? "",
});

/** Foto dikecilkan supaya ringan diedit dan muat di draf perangkat. */
async function preparePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

function FlayerPage() {
  const { meetingId } = Route.useSearch();
  const [flyer, setFlyer] = useState<Flyer>(readDraft);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const loadedMeeting = useRef<string | null>(null);
  const set = (patch: Partial<Flyer>) => setFlyer((f) => ({ ...f, ...patch }));
  const { width, height } = FLYER_SIZES[flyer.size];
  const poster = isPoster(flyer.template);
  const online = flyer.template === "online";

  const { data: meetings } = useQuery({
    queryKey: ["flyer_meetings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("meetings")
        .select("*")
        .order("meeting_date", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as Meeting[];
    },
  });

  const applyMeeting = (id: string) => {
    const m = meetings?.find((x) => x.id === id);
    if (m) set(fromMeeting(m));
  };

  // Datang dari tombol "Buat flayer" di halaman rapat.
  useEffect(() => {
    if (!meetingId || !meetings || loadedMeeting.current === meetingId) return;
    loadedMeeting.current = meetingId;
    const m = meetings.find((x) => x.id === meetingId);
    if (m)
      setFlyer((f) => ({
        ...f,
        template: isOnline(m.location) ? "online" : "meja",
        size: "poster",
        ...fromMeeting(m),
      }));
    else toast.error("Rapat tidak ditemukan");
  }, [meetingId, meetings]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      localStorage.removeItem(OLD_DRAFT_KEY);
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(flyer));
      } catch {
        // Foto terlalu besar untuk penyimpanan browser: simpan teksnya saja.
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...flyer, photo: "" }));
      }
    }, 400);
    return () => window.clearTimeout(id);
  }, [flyer]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const fit = () =>
      setScale(Math.min(el.clientWidth / width, (window.innerHeight - 150) / height, 1));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);

  const focusField = (field: "date" | "agenda" | "photo") => {
    const el = document.getElementById(`flyer-${field}`);
    el?.scrollIntoView({ block: "nearest" });
    if (field === "photo") el?.click();
    else el?.focus();
  };

  const render = async () => {
    await document.fonts.ready;
    const { flyerToCanvas } = await import("@/lib/flyer-export");
    return flyerToCanvas(exportRef.current!.firstElementChild as HTMLElement, {
      width,
      height,
      // 3510 x 4963 piksel: A3 pada 300 dpi.
      scale: flyer.size === "poster" ? 3.25 : 2,
    });
  };

  const fileName = `flayer-${
    flyer.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "rapat"
  }`;

  const run = async (kind: "png" | "jpg" | "pdf" | "share") => {
    setBusy(true);
    try {
      const canvas = await render();
      if (kind === "pdf") {
        const { default: jsPDF } = await import("jspdf");
        const image = canvas.toDataURL("image/jpeg", 0.95);
        const pdf =
          flyer.size === "poster"
            ? new jsPDF({ unit: "mm", format: "a3" })
            : new jsPDF({ unit: "px", format: [width, height], hotfixes: ["px_scaling"] });
        const page = pdf.internal.pageSize;
        pdf.addImage(image, "JPEG", 0, 0, page.getWidth(), page.getHeight());
        pdf.save(`${fileName}.pdf`);
        return;
      }
      const png = kind === "png";
      const type = png ? "image/png" : "image/jpeg";
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("gambar kosong"))), type, 0.93),
      );
      const file = new File([blob], `${fileName}.${png ? "png" : "jpg"}`, { type });
      if (kind === "share") {
        await navigator.share({ files: [file], title: flyer.title });
        return;
      }
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        toast.error("Flayer gagal dibuat: " + (e as Error).message);
      }
    } finally {
      setBusy(false);
    }
  };

  const badPhone = !!flyer.phone.trim() && !waNumber(flyer.phone);

  const canShare =
    typeof navigator !== "undefined" &&
    !!navigator.canShare?.({ files: [new File([], "a.jpg", { type: "image/jpeg" })] });

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-6">
      <PageHeader
        title="Buat flayer dan poster"
        description="Klik teks di desain untuk mengubahnya langsung."
      >
        {canShare && (
          <Button variant="outline" disabled={busy} onClick={() => run("share")}>
            <Share2 className="h-4 w-4" /> Bagikan
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button disabled={busy}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Unduh
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => run("png")}>PNG, paling tajam</DropdownMenuItem>
            <DropdownMenuItem onClick={() => run("jpg")}>JPG, untuk WhatsApp</DropdownMenuItem>
            <DropdownMenuItem onClick={() => run("pdf")}>PDF, untuk dicetak</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </PageHeader>

      <div className="grid items-start gap-8 lg:grid-cols-[20rem_1fr]">
        <div className="order-2 space-y-5 lg:order-1">
          <Field id="flyer-meeting" label="Ambil dari rapat">
            <Select value="" onValueChange={applyMeeting} disabled={!meetings?.length}>
              <SelectTrigger id="flyer-meeting">
                <SelectValue
                  placeholder={meetings?.length === 0 ? "Belum ada rapat" : "Pilih rapat"}
                />
              </SelectTrigger>
              <SelectContent>
                {meetings?.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.title}, {formatIdDate(m.meeting_date)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Choice
            label="Desain"
            options={FLYER_TEMPLATES}
            value={flyer.template}
            onChange={(template) => {
              // Tempat contoh ikut berganti; tempat yang sudah Anda isi tidak disentuh.
              const other = template === "online" ? "meja" : "online";
              const sample = isMeeting(template) && flyer.place === PLACES[other];
              set({ template, ...(sample ? { place: PLACES[template as "meja"] } : {}) });
            }}
          />
          <Choice
            label="Ukuran"
            options={{
              feed: FLYER_SIZES.feed.label,
              story: FLYER_SIZES.story.label,
              poster: FLYER_SIZES.poster.label,
            }}
            value={flyer.size}
            onChange={(size) => set({ size })}
          />

          {flyer.template === "foto" && (
            <div className="space-y-2">
              <Label htmlFor="flyer-photo">Foto</Label>
              <input
                id="flyer-photo"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    set({ photo: await preparePhoto(file), photoY: 50 });
                  } catch {
                    toast.error("Berkas ini tidak bisa dibaca sebagai foto");
                  }
                }}
              />
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => focusField("photo")}>
                  <ImagePlus className="h-4 w-4" /> {flyer.photo ? "Ganti foto" : "Pilih foto"}
                </Button>
                {flyer.photo && (
                  <Button variant="ghost" onClick={() => set({ photo: "" })}>
                    Hapus
                  </Button>
                )}
              </div>
              {flyer.photo && (
                <label className="block text-sm">
                  Geser foto naik atau turun
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={flyer.photoY}
                    onChange={(e) => set({ photoY: Number(e.target.value) })}
                    className="mt-1 w-full accent-primary"
                  />
                </label>
              )}
            </div>
          )}

          <Field id="flyer-title" label="Judul">
            <Input
              id="flyer-title"
              value={flyer.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          </Field>
          <Field id="flyer-category" label="Jenis acara">
            <Input
              id="flyer-category"
              value={flyer.category}
              onChange={(e) => set({ category: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="flyer-date" label="Tanggal">
              <Input
                id="flyer-date"
                type="date"
                value={flyer.date}
                onChange={(e) => e.target.value && set({ date: e.target.value })}
              />
            </Field>
            <Field id="flyer-time" label="Waktu">
              <Input
                id="flyer-time"
                value={flyer.time}
                onChange={(e) => set({ time: e.target.value })}
              />
            </Field>
          </div>
          <Field id="flyer-place" label={online ? "Platform" : "Tempat"}>
            <Input
              id="flyer-place"
              value={flyer.place}
              onChange={(e) => set({ place: e.target.value })}
            />
          </Field>
          {online && (
            <Field id="flyer-link" label="Link rapat (opsional)">
              <Input
                id="flyer-link"
                inputMode="url"
                placeholder="https://zoom.us/j/…"
                value={flyer.link}
                aria-describedby="flyer-join-help"
                onChange={(e) => set({ link: e.target.value })}
              />
              <p id="flyer-join-help" className="text-sm text-muted-foreground">
                Menjadi QR di poster. Siapa pun yang memindainya bisa membuka link ini.
              </p>
            </Field>
          )}
          {poster && (
            <>
              <Field id="flyer-theme" label="Tema">
                <Textarea
                  id="flyer-theme"
                  rows={2}
                  value={flyer.theme}
                  onChange={(e) => set({ theme: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field id="flyer-contact" label="Narahubung">
                  <Input
                    id="flyer-contact"
                    value={flyer.contact}
                    onChange={(e) => set({ contact: e.target.value })}
                  />
                </Field>
                <Field id="flyer-phone" label="Nomor WhatsApp">
                  <Input
                    id="flyer-phone"
                    inputMode="tel"
                    placeholder="0857…"
                    value={flyer.phone}
                    aria-invalid={badPhone}
                    aria-describedby="flyer-qr-help"
                    onChange={(e) => set({ phone: e.target.value })}
                  />
                </Field>
              </div>
              <Field id="flyer-link" label="Link pendaftaran (opsional)">
                <Input
                  id="flyer-link"
                  inputMode="url"
                  value={flyer.link}
                  onChange={(e) => set({ link: e.target.value })}
                />
              </Field>
              <p
                id="flyer-qr-help"
                className={`text-sm ${badPhone ? "text-destructive" : "text-muted-foreground"}`}
              >
                {badPhone
                  ? "Nomor WhatsApp belum lengkap, jadi belum tampil di poster."
                  : flyer.link.trim()
                    ? "QR di poster membuka link pendaftaran."
                    : "QR di poster membuka chat WhatsApp ke nomor ini."}
              </p>
            </>
          )}
          {isMeeting(flyer.template) && (
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium">Bilah bawah, isi yang ada saja</legend>
              {(
                [
                  ["instagram", "Instagram"],
                  ["youtube", "YouTube"],
                  ["facebook", "Facebook"],
                  ["phone", "WhatsApp"],
                ] as const
              ).map(([k, label]) => (
                <div key={k} className="grid grid-cols-[6rem_1fr] items-center gap-2">
                  <Label htmlFor={`flyer-${k}`}>{label}</Label>
                  <Input
                    id={`flyer-${k}`}
                    value={flyer[k]}
                    inputMode={k === "phone" ? "tel" : "text"}
                    aria-invalid={k === "phone" && badPhone}
                    onChange={(e) => set({ [k]: e.target.value })}
                  />
                </div>
              ))}
              {badPhone && (
                <p className="text-sm text-destructive">
                  Nomor WhatsApp belum lengkap, jadi belum tampil di poster.
                </p>
              )}
            </fieldset>
          )}
          {flyer.template === "agenda" && (
            <Field id="flyer-agenda" label="Agenda, satu butir per baris">
              <Textarea
                id="flyer-agenda"
                rows={5}
                value={flyer.agenda}
                onChange={(e) => set({ agenda: e.target.value })}
              />
            </Field>
          )}
          <Field id="flyer-note" label={isMeeting(flyer.template) ? "Ketentuan" : "Catatan"}>
            <Textarea
              id="flyer-note"
              rows={2}
              value={flyer.note}
              onChange={(e) => set({ note: e.target.value })}
            />
          </Field>
          <Button
            variant="ghost"
            className="px-0 text-muted-foreground hover:bg-transparent"
            onClick={() => {
              const before = flyer;
              setFlyer(emptyFlyer());
              toast("Flayer dikosongkan", {
                action: { label: "Urungkan", onClick: () => setFlyer(before) },
              });
            }}
          >
            Mulai dari awal
          </Button>
        </div>

        <div ref={stageRef} className="order-1 min-w-0 lg:sticky lg:top-20 lg:order-2">
          <div
            className="mx-auto overflow-hidden shadow-md ring-1 ring-black/10"
            style={{ width: width * scale, height: height * scale }}
          >
            <div style={{ width, transform: `scale(${scale})`, transformOrigin: "top left" }}>
              <FlyerCanvas flyer={flyer} onEdit={(k, v) => set({ [k]: v })} onPick={focusField} />
            </div>
          </div>
        </div>
      </div>

      {/* Salinan bersih berukuran asli, sumber gambar yang diunduh. */}
      <div ref={exportRef} aria-hidden style={{ position: "fixed", left: -20000, top: 0 }}>
        <FlyerCanvas flyer={flyer} />
      </div>
    </div>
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

function Choice<K extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<K, string>;
  value: K;
  onChange: (v: K) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(options) as K[]).map((k) => (
          <Button
            key={k}
            type="button"
            size="sm"
            variant={k === value ? "default" : "outline"}
            aria-pressed={k === value}
            onClick={() => onChange(k)}
          >
            {options[k]}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

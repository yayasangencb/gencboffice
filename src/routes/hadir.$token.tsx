import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import type { Meeting } from "@/lib/rapat.types";
import { LOGO_URL, dayName, formatIdDate } from "@/lib/brand";
import { timeRange } from "@/lib/whatsapp";
import { agendaItems } from "@/components/flyer-canvas";

export const Route = createFileRoute("/hadir/$token")({
  head: () => ({
    meta: [
      { title: "Undangan Rapat GEN-CB" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: InvitationPage,
});

type Invitation = Pick<
  Meeting,
  "title" | "meeting_date" | "start_time" | "end_time" | "location" | "agenda" | "is_closed"
> & { full_name: string; meeting_status: string; attendance: string | null };

const RECORDED: Record<string, string> = {
  HADIR: "Kehadiran Anda sudah tercatat.",
  TERLAMBAT: "Kehadiran Anda sudah tercatat (terlambat).",
  IZIN: "Anda tercatat izin.",
  ALFA: "Anda tercatat tidak hadir.",
};

/** Dibuka dari link WhatsApp, tanpa login. Token di alamat adalah isi QR milik orang itu. */
function InvitationPage() {
  const { token } = Route.useParams();
  const [qr, setQr] = useState("");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["invitation", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_invitation", { p_token: token });
      if (error) throw error;
      return data as unknown as Invitation | null;
    },
  });

  useEffect(() => {
    QRCode.toDataURL(token, { width: 640, margin: 1 }).then(setQr, () => setQr(""));
  }, [token]);

  if (!data) {
    return (
      <main className="grid min-h-screen place-items-center p-6 text-center">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat…</p>
        ) : isError ? (
          <p className="text-sm">
            Undangan gagal dimuat.{" "}
            <button className="font-medium text-primary underline" onClick={() => refetch()}>
              Coba lagi
            </button>
          </p>
        ) : (
          <div>
            <h1 className="text-xl font-bold">Undangan tidak ditemukan</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Link ini salah atau rapatnya sudah dihapus. Hubungi admin GEN-CB.
            </p>
          </div>
        )}
      </main>
    );
  }

  const cancelled = data.meeting_status === "Dibatalkan";
  const recorded = data.attendance ? RECORDED[data.attendance] : undefined;
  const notice = cancelled
    ? "Rapat ini dibatalkan."
    : (recorded ?? (data.is_closed ? "Presensi rapat ini sudah ditutup." : undefined));
  const agenda = agendaItems(data.agenda ?? "");

  return (
    <main className="min-h-screen bg-primary text-primary-foreground">
      <div className="mx-auto max-w-md px-6 pb-10 pt-8">
        <p className="text-sm">Undangan rapat untuk</p>
        <p className="text-lg font-semibold">{data.full_name}</p>
        <h1 className="mt-6 text-balance text-3xl font-bold leading-tight">{data.title}</h1>
        <p className="mt-3 font-medium">
          {dayName(data.meeting_date)}, {formatIdDate(data.meeting_date)}
          <br />
          {timeRange(data)}
          {data.location && (
            <>
              <br />
              {data.location}
            </>
          )}
        </p>

        <div className="mt-8 rounded-lg bg-white p-6 text-center text-foreground">
          {notice ? (
            <p className="py-6 font-semibold">{notice}</p>
          ) : (
            <>
              {qr && <img src={qr} alt="QR kehadiran" className="mx-auto w-full max-w-72" />}
              <p className="mt-4 text-sm">Tunjukkan QR ini kepada admin saat datang.</p>
            </>
          )}
        </div>

        {agenda.length > 0 && (
          <section className="mt-8">
            <h2 className="font-semibold">Agenda</h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              {agenda.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ol>
          </section>
        )}

        <div className="mt-10 flex items-center gap-3 text-sm">
          <img src={LOGO_URL} alt="" className="h-10 w-10 rounded bg-white object-contain p-0.5" />
          Yayasan Generasi Cerdas Beraksi
        </div>
      </div>
    </main>
  );
}

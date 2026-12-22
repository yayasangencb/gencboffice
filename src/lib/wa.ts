import { queryOptions } from "@tanstack/react-query";
import { toast } from "sonner";
import { getWaStatus, sendInvites } from "@/lib/wa.functions";

export const waStatusQuery = queryOptions({
  queryKey: ["wa_status"],
  queryFn: () => getWaStatus(),
  staleTime: 0,
  // QR berganti tiap beberapa detik selama pemasangan.
  refetchInterval: (q) => {
    const state = q.state.data?.state;
    return state === "qr" || state === "connecting" ? 3000 : 20_000;
  },
});

/** Dipanggil begitu rapat jadi. Rapat tetap tersimpan walau WhatsApp bermasalah. */
export async function autoInvite(meetingId: string) {
  try {
    const { queued } = await sendInvites({
      data: { meetingId, origin: window.location.origin },
    });
    toast.success(
      queued === null
        ? "Rapat dibuat. WhatsApp belum terhubung, jadi undangan perlu dikirim manual."
        : `Rapat dibuat. ${queued} undangan sedang dikirim lewat WhatsApp.`,
    );
  } catch (e) {
    toast.warning("Rapat dibuat, tapi undangan belum terkirim: " + (e as Error).message);
  }
}

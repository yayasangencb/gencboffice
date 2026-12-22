import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Meeting, Profile } from "@/lib/rapat.types";
import { formatIdDate } from "@/lib/brand";
import { getInviteDelivery, sendInvites, type WaDelivery } from "@/lib/wa.functions";
import { waStatusQuery } from "@/lib/wa";
import { invitationText, waLink, waNumber } from "@/lib/whatsapp";
import { QueryState } from "@/components/page";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Guest = {
  id: string;
  qr_token: string;
  invite_opened_at: string | null;
  profile: Pick<Profile, "full_name" | "whatsapp">;
};

const deliveryLabel = (d: WaDelivery) =>
  ({
    queued: "Menunggu giliran",
    sending: "Sedang dikirim",
    sent: "Terkirim",
    failed: `Gagal: ${d.error ?? "tidak diketahui"}`,
  })[d.state];

/**
 * Mengirim undangan lewat nomor yang terhubung (menu Koneksi WhatsApp). Bila belum terhubung,
 * WhatsApp dibuka satu per satu dengan pesan yang sudah terisi.
 */
export function InviteDialog({
  meeting,
  open,
  onClose,
}: {
  meeting: Meeting;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["invite_guests", meeting.id];

  const query = useQuery({
    queryKey,
    enabled: open,
    queryFn: async () => {
      const [participants, profiles] = await Promise.all([
        supabase.from("meeting_participants").select("*").eq("meeting_id", meeting.id),
        supabase.from("profiles").select("id, full_name, whatsapp"),
      ]);
      const error = participants.error ?? profiles.error;
      if (error) throw error;
      const byId = new Map(profiles.data!.map((p) => [p.id, p]));
      return participants
        .data!.flatMap((p): Guest[] => {
          const profile = byId.get(p.user_id);
          return profile ? [{ ...p, profile }] : [];
        })
        .sort((a, b) => a.profile.full_name.localeCompare(b.profile.full_name, "id"));
    },
  });

  const mark = useMutation({
    mutationFn: async ({ id, at }: { id: string; at: string }) => {
      const { error } = await supabase
        .from("meeting_participants")
        .update({ invite_opened_at: at })
        .eq("id", id);
      if (error) throw error;
    },
    onMutate: ({ id, at }) => {
      queryClient.setQueryData<Guest[]>(queryKey, (list) =>
        list?.map((g) => (g.id === id ? { ...g, invite_opened_at: at } : g)),
      );
    },
    onError: (e) => {
      toast.error("Tanda terkirim gagal disimpan: " + e.message);
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const connected = useQuery({ ...waStatusQuery, enabled: open }).data?.state === "connected";
  const ids = (query.data ?? []).map((g) => g.id);
  const delivery = useQuery({
    queryKey: ["invite_delivery", meeting.id, ids.length],
    enabled: open && connected && ids.length > 0,
    staleTime: 0,
    queryFn: () => getInviteDelivery({ data: { ids } }),
    refetchInterval: (q) =>
      Object.values(q.state.data ?? {}).some((d) => d.state === "queued" || d.state === "sending")
        ? 4000
        : false,
  });

  const queue = useMutation({
    mutationFn: (participantId?: string) =>
      sendInvites({
        data: { meetingId: meeting.id, origin: window.location.origin, participantId },
      }),
    onSuccess: ({ queued }) => {
      if (queued === null) toast.error("WhatsApp belum terhubung");
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ["invite_delivery", meeting.id] });
    },
    onError: (e) => toast.error("Undangan gagal dikirim: " + e.message),
  });

  const send = (g: Guest) => {
    if (connected) return queue.mutate(g.id);
    const number = waNumber(g.profile.whatsapp);
    if (!number) return;
    window.open(
      waLink(
        number,
        invitationText(g.profile.full_name, meeting, g.qr_token, window.location.origin),
      ),
      "_blank",
      "noopener",
    );
    mark.mutate({ id: g.id, at: new Date().toISOString() });
  };

  const guests = query.data ?? [];
  const reachable = guests.filter((g) => waNumber(g.profile.whatsapp));
  const waiting = reachable.filter((g) => !g.invite_opened_at);
  const next = waiting[0];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="flex max-h-[85vh] max-w-lg flex-col gap-4">
        <DialogHeader>
          <DialogTitle>Kirim undangan lewat WhatsApp</DialogTitle>
          <DialogDescription>
            {connected
              ? "Undangan dan QR pribadi dikirim satu per satu dari nomor yang terhubung. Jendela ini boleh ditutup."
              : "WhatsApp terbuka dengan undangan dan link QR pribadi. Tekan kirim di sana, lalu kembali ke sini untuk orang berikutnya."}
          </DialogDescription>
        </DialogHeader>

        {!query.data ? (
          <QueryState error={query.isError} retry={query.refetch} />
        ) : (
          <>
            {next && connected ? (
              <Button onClick={() => queue.mutate(undefined)} disabled={queue.isPending}>
                <MessageCircle className="h-4 w-4" /> Kirim ke {waiting.length} peserta
              </Button>
            ) : next ? (
              <Button onClick={() => send(next)}>
                <MessageCircle className="h-4 w-4" /> Kirim ke {next.profile.full_name}
              </Button>
            ) : (
              <p className="text-sm font-medium">
                {reachable.length
                  ? "Semua peserta yang punya nomor WhatsApp sudah diproses."
                  : "Belum ada peserta yang punya nomor WhatsApp."}
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              {reachable.length - waiting.length} dari {guests.length} peserta selesai.
              {guests.length > reachable.length && (
                <>
                  {" "}
                  Nomor yang kosong atau salah bisa diisi di{" "}
                  <Link
                    to="/admin"
                    hash="pengurus"
                    className="font-medium text-primary hover:underline"
                  >
                    Pengurus
                  </Link>
                  .
                </>
              )}
            </p>
            <ul className="-mx-6 min-h-0 divide-y overflow-y-auto border-t">
              {guests.map((g) => {
                const ok = waNumber(g.profile.whatsapp);
                const d = delivery.data?.[g.id];
                const failed = !ok || d?.state === "failed";
                return (
                  <li key={g.id} className="flex items-center justify-between gap-3 px-6 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{g.profile.full_name}</div>
                      <div
                        className={`text-xs ${failed ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {!ok
                          ? "Nomor WhatsApp belum benar"
                          : d
                            ? deliveryLabel(d)
                            : g.invite_opened_at
                              ? `Diproses ${formatIdDate(g.invite_opened_at)}`
                              : "Belum dikirim"}
                      </div>
                    </div>
                    {ok && d?.state !== "queued" && d?.state !== "sending" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={queue.isPending}
                        onClick={() => send(g)}
                      >
                        {g.invite_opened_at ? "Kirim lagi" : "Kirim"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

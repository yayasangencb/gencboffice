import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import type { Profile } from "@/lib/rapat.types";
import { createLoginToken } from "@/lib/login-token.functions";
import { loginTokenText } from "@/lib/login-token";
import { waStatusQuery } from "@/lib/wa";
import { getInviteDelivery, sendLoginToken } from "@/lib/wa.functions";
import { waLink, waNumber } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Membuat token login lalu mengirimnya. Token hanya ada di layar ini, tidak disimpan. */
export function TokenDialog({
  member,
  onClose,
  onCreated,
}: {
  member: Profile;
  onClose: () => void;
  onCreated: () => void;
}) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState("");
  const [messageId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const number = waNumber(member.whatsapp);

  const create = async () => {
    setBusy(true);
    try {
      setToken((await createLoginToken({ data: { id: member.id } })).token);
      onCreated();
    } catch (e) {
      toast.error("Token gagal dibuat: " + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const wa = useQuery({ ...waStatusQuery, enabled: !!number });
  const send = useMutation({
    mutationFn: () =>
      sendLoginToken({
        data: { messageId, memberId: member.id, token, origin: window.location.origin },
      }),
    onSuccess: () => queryClient.resetQueries({ queryKey: ["token_delivery", messageId] }),
    onError: (e) => toast.error("Token gagal dikirim: " + e.message),
  });
  const delivery = useQuery({
    queryKey: ["token_delivery", messageId],
    enabled: send.isSuccess,
    staleTime: 0,
    queryFn: async () =>
      (await getInviteDelivery({ data: { ids: [messageId] } }))[messageId] ?? null,
    refetchInterval: (q) =>
      q.state.data?.state === "sent" || q.state.data?.state === "failed" ? false : 2000,
  }).data;
  // Setelah masuk antrean, tombol tidak berganti walau sambungan sempat putus.
  const connected = wa.data?.state === "connected" || send.isSuccess;
  const sent = delivery?.state === "sent";
  const failed = delivery?.state === "failed" && !send.isPending;
  const sending = send.isPending || (send.isSuccess && !sent && !failed);

  const text = token ? loginTokenText(member.full_name, token, window.location.origin) : "";

  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => toast.success("Pesan berisi token disalin"),
      () => toast.error("Tidak bisa menyalin. Blok tokennya lalu salin manual."),
    );

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Token login {member.full_name}</DialogTitle>
          <DialogDescription>
            {token
              ? "Token hanya tampil sekali. Kirim sekarang."
              : "Pengurus masuk dengan token ini, tanpa email dan password. Bila sudah pernah dibuat, token yang lama berhenti berlaku."}
          </DialogDescription>
        </DialogHeader>
        {token && (
          <div className="select-all rounded-lg border bg-muted/50 p-3 text-center font-mono font-bold">
            {token}
          </div>
        )}
        {token && !number && (
          <p className="text-sm text-muted-foreground">
            Nomor WhatsApp pengurus ini belum diisi, jadi pesannya perlu disalin.
          </p>
        )}
        {token && number && (
          <p
            role="status"
            className={`text-sm ${failed ? "text-destructive" : "text-muted-foreground"}`}
          >
            {sent
              ? `Terkirim ke +${number}.`
              : failed
                ? `Gagal dikirim: ${delivery?.error ?? "coba lagi"}`
                : sending
                  ? "Pesan di antrean. Jendela ini boleh ditutup, pengiriman tetap berjalan."
                  : wa.data && wa.data.state !== "connected"
                    ? "WhatsApp GEN-CB belum terhubung, jadi pesan dibuka di WhatsApp Anda."
                    : `Dikirim dari WhatsApp GEN-CB ke +${number}.`}
          </p>
        )}
        <DialogFooter>
          {token ? (
            <>
              <Button variant={number ? "outline" : "default"} onClick={copy}>
                <Copy className="h-4 w-4" /> Salin pesan
              </Button>
              {number && (connected || wa.isPending) && (
                <Button onClick={() => send.mutate()} disabled={wa.isPending || sending || sent}>
                  {sent ? (
                    <Check className="h-4 w-4" />
                  ) : sending || wa.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MessageCircle className="h-4 w-4" />
                  )}
                  {sent ? "Terkirim" : sending ? "Mengirim" : "Kirim lewat WA"}
                </Button>
              )}
              {number && !connected && !wa.isPending && (
                <Button asChild>
                  <a href={waLink(number, text)} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="h-4 w-4" /> Kirim lewat WA
                  </a>
                </Button>
              )}
            </>
          ) : (
            <Button onClick={create} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Buat token
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

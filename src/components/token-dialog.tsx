import { useState } from "react";
import { Copy, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import type { Profile } from "@/lib/rapat.types";
import { createLoginToken } from "@/lib/login-token.functions";
import { loginTokenUrl } from "@/lib/login-token";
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
  const [token, setToken] = useState("");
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

  const text = token
    ? [
        `Halo ${member.full_name},`,
        "ini akses GEN-CB Office Anda.",
        "",
        `Buka link ini untuk langsung masuk:\n${loginTokenUrl(token)}`,
        "",
        `Atau ketik token ini di halaman login:\n${token}`,
        "",
        "Token ini sama dengan password. Jangan diteruskan ke siapa pun.",
      ].join("\n")
    : "";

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
        <DialogFooter>
          {token ? (
            <>
              <Button variant={number ? "outline" : "default"} onClick={copy}>
                <Copy className="h-4 w-4" /> Salin pesan
              </Button>
              {number && (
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

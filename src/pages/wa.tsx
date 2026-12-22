import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { connectWa, logoutWa } from "@/lib/wa.functions";
import { waStatusQuery } from "@/lib/wa";
import { PageHeader, QueryState } from "@/components/page";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function KoneksiWaPage() {
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useQuery(waStatusQuery);
  const [image, setImage] = useState("");

  const options = {
    onSuccess: (s: typeof data) => queryClient.setQueryData(waStatusQuery.queryKey, s),
    onError: (e: Error) => toast.error("Gagal: " + e.message),
  };
  const connect = useMutation({ mutationFn: () => connectWa(), ...options });
  const logout = useMutation({ mutationFn: () => logoutWa(), ...options });

  const qr = data?.qr;
  useEffect(() => {
    if (!qr) return setImage("");
    QRCode.toDataURL(qr, { width: 560, margin: 2 }).then(setImage, () => setImage(""));
  }, [qr]);

  const pairing = data?.state === "qr" || data?.state === "connecting";

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-6">
      <PageHeader
        title="Koneksi WhatsApp"
        description="Undangan rapat dikirim otomatis dari nomor yang terhubung di sini"
      />
      {!data ? (
        <QueryState error={isError} retry={refetch} />
      ) : (
        <div className="rounded-lg border bg-card p-6">
          {data.state === "connected" && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-semibold">Terhubung ke +{data.number}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {data.waiting
                    ? `${data.waiting} pesan menunggu dikirim, berjarak 8 sampai 20 detik.`
                    : "Tidak ada pesan yang menunggu."}
                </p>
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" disabled={logout.isPending}>
                    {logout.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Putuskan
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Putuskan nomor ini?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Undangan yang masih menunggu dibatalkan. Untuk memakai WhatsApp lagi, QR harus
                      dipindai ulang.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Batal</AlertDialogCancel>
                    <AlertDialogAction onClick={() => logout.mutate()}>Putuskan</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}

          {pairing && (
            <div className="grid items-center gap-8 sm:grid-cols-[17.5rem_1fr]">
              <div className="grid aspect-square place-items-center rounded-lg border bg-white">
                {image ? (
                  <img src={image} alt="QR pemasangan WhatsApp" className="w-full rounded-lg" />
                ) : (
                  <span className="text-sm text-neutral-600">Menyiapkan QR…</span>
                )}
              </div>
              <ol className="list-decimal space-y-2 pl-5 text-sm">
                <li>Buka WhatsApp di HP admin.</li>
                <li>
                  Masuk ke <strong>Perangkat tertaut</strong>, lalu{" "}
                  <strong>Tautkan perangkat</strong>.
                </li>
                <li>
                  Arahkan kamera ke QR ini. QR berganti sendiri, jadi biarkan halaman terbuka.
                </li>
              </ol>
            </div>
          )}

          {data.state === "idle" && (
            <div>
              <p className="font-semibold">Belum terhubung</p>
              {data.problem && <p className="mt-1 text-sm text-destructive">{data.problem}</p>}
              <p className="mt-1 max-w-prose text-sm text-muted-foreground">
                Pakai nomor khusus GEN-CB, bukan nomor pribadi. Cara ini tidak resmi, sehingga
                WhatsApp bisa memblokir nomornya.
              </p>
              <Button
                className="mt-4"
                onClick={() => connect.mutate()}
                disabled={connect.isPending}
              >
                {connect.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Hubungkan
                WhatsApp
              </Button>
            </div>
          )}

          {(data.state === "offline" || data.state === "unset") && (
            <div>
              <p className="font-semibold">
                {data.state === "unset" ? "Belum disiapkan" : "Server WhatsApp tidak menjawab"}
              </p>
              <p className="mt-1 max-w-prose text-sm text-muted-foreground">
                {data.state === "unset"
                  ? "WA_BRIDGE_URL dan WA_BRIDGE_TOKEN belum diisi di pengaturan server. Undangan tetap bisa dikirim manual dari halaman rapat."
                  : "Periksa apakah box di instabox menyala. Undangan tetap bisa dikirim manual dari halaman rapat."}
              </p>
              <Button className="mt-4" variant="outline" onClick={() => refetch()}>
                Periksa lagi
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

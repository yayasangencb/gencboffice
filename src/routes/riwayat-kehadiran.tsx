import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#riwayat.
export const Route = createFileRoute("/riwayat-kehadiran")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "riwayat", replace: true });
  },
});

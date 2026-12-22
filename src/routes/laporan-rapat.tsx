import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#laporan.
export const Route = createFileRoute("/laporan-rapat")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "laporan", replace: true });
  },
});

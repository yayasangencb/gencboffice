import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#qr.
export const Route = createFileRoute("/scan-qr")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "qr", replace: true });
  },
});

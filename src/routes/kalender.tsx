import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#kalender.
export const Route = createFileRoute("/kalender")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "kalender", replace: true });
  },
});

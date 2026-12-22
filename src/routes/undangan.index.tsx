import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#undangan.
export const Route = createFileRoute("/undangan/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "undangan", replace: true });
  },
});

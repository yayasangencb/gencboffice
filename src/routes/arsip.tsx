import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#arsip.
export const Route = createFileRoute("/arsip")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "arsip", replace: true });
  },
});

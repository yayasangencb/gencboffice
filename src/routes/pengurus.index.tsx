import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#pengurus.
export const Route = createFileRoute("/pengurus/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "pengurus", replace: true });
  },
});

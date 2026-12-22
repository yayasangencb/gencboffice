import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#pengaturan.
export const Route = createFileRoute("/pengaturan")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "pengaturan", replace: true });
  },
});

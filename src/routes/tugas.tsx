import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#tugas.
export const Route = createFileRoute("/tugas")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "tugas", replace: true });
  },
});

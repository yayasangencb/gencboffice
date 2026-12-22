import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#dashboard.
export const Route = createFileRoute("/dashboard")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "dashboard", replace: true });
  },
});

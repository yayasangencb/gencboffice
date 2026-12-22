import { createFileRoute, redirect } from "@tanstack/react-router";

// Alamat lama; halamannya sekarang ada di /admin#rapat.
export const Route = createFileRoute("/rapat/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin", hash: "rapat", replace: true });
  },
});

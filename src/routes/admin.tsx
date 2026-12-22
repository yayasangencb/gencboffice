import { Suspense, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/app-shell";
import { TAB_PAGES, tabInfo, useAdminTab } from "@/lib/admin-tabs";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "GEN-CB Office" }] }),
  component: AdminPage,
});

/** Satu halaman untuk semua menu; bagian yang tampil mengikuti #tab di alamat. */
function AdminPage() {
  const tab = useAdminTab();
  const Page = TAB_PAGES[tab];
  const { title, admin } = tabInfo(tab);

  useEffect(() => {
    document.title = `${title} — GEN-CB Office`;
    window.scrollTo(0, 0);
  }, [title]);

  return (
    <RequireAuth admin={admin}>
      <Suspense fallback={<p className="px-6 py-8 text-sm text-muted-foreground">Memuat…</p>}>
        <Page />
      </Suspense>
    </RequireAuth>
  );
}

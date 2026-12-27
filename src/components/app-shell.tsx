import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  LogOut,
  LayoutDashboard,
  FileText,
  Image as ImageIcon,
  Archive,
  BookOpenText,
  Settings,
  MessageCircle,
  Menu,
  CalendarDays,
  CalendarPlus,
  QrCode,
  Users,
  BarChart3,
  CheckSquare,
  History,
  KeyRound,
  ShieldCheck,
  ChevronDown,
  Bell,
  Mail,
  Calendar as CalendarIcon,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { LOGO_URL } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { ChangePasswordDialog } from "@/components/change-password-dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { preloadCommonTabs, preloadTab, useAdminTab, type AdminTab } from "@/lib/admin-tabs";

function AppShell({ children }: { children: React.ReactNode }) {
  const { logout, user, role } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const tab = useAdminTab();
  const [open, setOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  const isAdmin = role === "ADMIN";

  // Setelah halaman pertama tampil, siapkan kode tab lain saat browser senggang.
  useEffect(() => {
    const id = window.setTimeout(() => preloadCommonTabs(isAdmin), 2500);
    return () => window.clearTimeout(id);
  }, [isAdmin]);

  // Fetch Notifications
  const { data: notifications } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10);
      return data || [];
    },
    enabled: !!user?.id,
  });

  const unreadCount = (notifications || []).filter((n) => !n.is_read).length;

  const markAllRead = async () => {
    if (!user?.id) return;
    await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id);
    queryClient.invalidateQueries({ queryKey: ["notifications", user.id] });
  };

  const groups: NavGroup[] = [
    { items: [{ to: "/admin", tab: "dashboard", label: "Dashboard", icon: LayoutDashboard }] },
    {
      title: "Rapat",
      items: [
        { to: "/admin", tab: "kalender", label: "Kalender", icon: CalendarIcon },
        { to: "/admin", tab: "rapat", label: "Daftar Rapat", icon: CalendarDays },
        { to: "/admin", tab: "undangan", label: "Undangan Saya", icon: Mail },
        isAdmin
          ? { to: "/admin", tab: "qr", label: "Scan Kehadiran", icon: QrCode }
          : { to: "/rapat/pengajuan", label: "Ajukan Rapat", icon: CalendarPlus },
        { to: "/admin", tab: "tugas", label: "Tugas Saya", icon: CheckSquare },
        { to: "/admin", tab: "riwayat", label: "Riwayat Kehadiran", icon: History },
      ],
    },
    {
      title: "Dokumen",
      items: [
        { to: "/surat", label: "Buat Surat", icon: FileText },
        { to: "/proposal", label: "Buat Proposal", icon: BookOpenText },
        { to: "/flayer", label: "Flayer & Poster", icon: ImageIcon },
        { to: "/admin", tab: "arsip", label: "Arsip Surat", icon: Archive },
      ],
    },
    ...((isAdmin
      ? [
          {
            title: "Organisasi",
            items: [
              { to: "/admin", tab: "pengurus", label: "Pengurus", icon: Users },
              { to: "/admin", tab: "laporan", label: "Laporan", icon: BarChart3 },
              { to: "/admin", tab: "wa", label: "Koneksi WhatsApp", icon: MessageCircle },
              { to: "/admin", tab: "pengaturan", label: "Pengaturan", icon: Settings },
            ],
          },
        ]
      : []) satisfies NavGroup[]),
  ];

  // Menu paling spesifik yang menang, supaya /rapat/pengajuan tidak ikut menyalakan Daftar Rapat.
  const items = groups.flatMap((g) => g.items);
  const active =
    pathname === "/admin"
      ? items.find((n) => n.tab === tab)
      : items
          .filter((n) => pathname.startsWith(n.tab ? `/${n.tab}/` : n.to))
          .sort((a, b) => b.to.length - a.to.length)[0];
  const activeLabel = active?.label;

  return (
    <div className="min-h-screen bg-background">
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r bg-card lg:flex">
        <Brand />
        <NavList groups={groups} activeLabel={activeLabel} />
      </aside>

      <div className="lg:pl-60">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-4">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-9 w-9 p-0 lg:hidden"
                aria-label="Buka menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col gap-0 p-0">
              <SheetTitle className="sr-only">Menu navigasi</SheetTitle>
              <SheetDescription className="sr-only">
                Pilih halaman yang ingin dibuka
              </SheetDescription>
              <Brand />
              <NavList
                groups={groups}
                activeLabel={activeLabel}
                onNavigate={() => setOpen(false)}
              />
            </SheetContent>
          </Sheet>

          <div className="ml-auto flex items-center gap-1">
            {/* Notification Bell Dropdown */}
            <DropdownMenu onOpenChange={(open) => open && markAllRead()}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="relative h-9 w-9 p-0"
                  aria-label="Notifikasi"
                >
                  <Bell className="h-4 w-4 text-foreground/80" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-card" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 p-2">
                <DropdownMenuLabel className="font-bold text-xs uppercase tracking-wide text-muted-foreground flex justify-between items-center">
                  <span>Notifikasi Rapat</span>
                  {unreadCount > 0 && (
                    <Badge variant="destructive" className="text-[9px] px-1 py-0">
                      {unreadCount} Baru
                    </Badge>
                  )}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {!notifications || notifications.length === 0 ? (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    Belum ada notifikasi.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-2.5 rounded-lg text-xs space-y-0.5 ${n.is_read ? "bg-card" : "bg-primary/5 font-semibold"}`}
                      >
                        <div className="font-bold text-primary">{n.title}</div>
                        <div className="text-muted-foreground leading-snug">{n.message}</div>
                        <div className="text-[9px] font-mono text-muted-foreground">
                          {new Date(n.created_at).toLocaleString("id-ID")}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Akun */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-9 gap-2 px-2" aria-label="Menu akun">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {(user?.full_name || "?").charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden max-w-[160px] truncate text-sm font-medium md:block">
                    {user?.full_name || "Akun"}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuLabel className="font-semibold text-xs text-muted-foreground uppercase tracking-wide">
                  Akun Aktif saat ini
                </DropdownMenuLabel>
                <div className="p-2 bg-muted/50 rounded-md mb-2">
                  <div className="font-bold text-sm truncate">{user?.full_name}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {user?.position} · {user?.bidang}
                  </div>
                  <div className="flex items-center gap-1 mt-1 text-[11px] font-mono text-primary">
                    <ShieldCheck className="h-3 w-3" /> Role: {user?.role}
                  </div>
                </div>

                <DropdownMenuSeparator />
                <DropdownMenuItem className="cursor-pointer" onClick={() => setPasswordOpen(true)}>
                  <KeyRound className="h-4 w-4 mr-2" /> Ganti Password
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive focus:bg-destructive/10 cursor-pointer"
                  onClick={async () => {
                    await logout();
                    toast.success("Berhasil logout");
                    navigate({ to: "/login" });
                  }}
                >
                  <LogOut className="h-4 w-4 mr-2" /> Keluar / Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="pb-12">{children}</main>
        <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
      </div>
    </div>
  );
}

type NavItem = { to: string; tab?: AdminTab; label: string; icon: LucideIcon };
type NavGroup = { title?: string; items: NavItem[] };

function Brand() {
  return (
    <Link
      to="/admin"
      hash="dashboard"
      activeOptions={{ exact: true, includeHash: true }}
      className="flex h-14 shrink-0 items-center gap-2.5 border-b px-4"
    >
      <img src={LOGO_URL} alt="" className="h-8 w-8 object-contain" />
      <span className="text-sm font-bold text-primary">GEN-CB Office</span>
    </Link>
  );
}

function NavList({
  groups,
  activeLabel,
  onNavigate,
}: {
  groups: NavGroup[];
  activeLabel?: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Menu utama" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {groups.map((g, i) => (
        <div key={g.title ?? i}>
          {g.title && (
            <div className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">{g.title}</div>
          )}
          <ul className="space-y-0.5">
            {g.items.map((n) => {
              const Icon = n.icon;
              const active = n.label === activeLabel;
              return (
                <li key={n.label}>
                  <Link
                    to={n.to}
                    hash={n.tab}
                    activeOptions={{ exact: true, includeHash: true }}
                    onMouseEnter={() => n.tab && preloadTab(n.tab)}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                      active
                        ? "bg-primary/10 font-semibold text-primary"
                        : "text-foreground/80 hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Dipasang sekali di root: menunggu sesi, lalu menampilkan kerangka aplikasi. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, ready } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (ready && !isAuthenticated) navigate({ to: "/login", replace: true });
  }, [ready, isAuthenticated, navigate]);

  if (!ready || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Memuat…
      </div>
    );
  }
  return <AppShell>{children}</AppShell>;
}

/** `admin` menutup halaman bagi pengurus biasa. Pembatasan sebenarnya tetap di RLS database. */
export function RequireAuth({
  children,
  admin = false,
}: {
  children: React.ReactNode;
  admin?: boolean;
}) {
  const { role } = useAuth();
  if (admin && role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="text-xl font-bold">Khusus Admin</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Akun Anda tidak punya akses ke halaman ini.
        </p>
      </div>
    );
  }
  return children;
}

import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, ChevronRight, FileText } from "lucide-react";
import { RequireAuth } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { dayName, formatIdDate, todayISO } from "@/lib/brand";
import type { Meeting, MeetingTask } from "@/lib/rapat.types";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — GEN-CB Office" }] }),
  component: () => (
    <RequireAuth>
      <DashboardPage />
    </RequireAuth>
  ),
});

type LetterRow = {
  id: string;
  letter_number: string;
  perihal: string;
  kepada: string;
  letter_date: string;
};

const CLOSED_STATUSES = ["Selesai", "Dibatalkan", "DITOLAK", "MENUNGGU PERSETUJUAN"];

async function countRows(query: PromiseLike<{ count: number | null; error: unknown }>) {
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

function DashboardPage() {
  const { user, role } = useAuth();
  const isAdmin = role === "ADMIN";
  const userId = user?.id ?? "";
  // Akun bawaan (belum terdaftar di tabel profiles) tidak punya ID UUID, jadi pasti tanpa data rapat.
  const isRegistered = /^[0-9a-f-]{36}$/i.test(userId);
  const today = todayISO();
  const year = Number(today.slice(0, 4));

  const meetings = useQuery({
    queryKey: ["dashboard", "meetings", isAdmin ? "all" : userId, today],
    enabled: !!userId,
    queryFn: async () => {
      let ids: string[] | null = null;
      if (!isAdmin) {
        if (!isRegistered) return [];
        const { data, error } = await supabase
          .from("meeting_participants")
          .select("meeting_id")
          .eq("user_id", userId);
        if (error) throw error;
        ids = data.map((r) => r.meeting_id);
        if (ids.length === 0) return [];
      }
      let q = supabase.from("meetings").select("*").gte("meeting_date", today);
      if (ids) q = q.in("id", ids);
      const { data, error } = await q.order("meeting_date").order("start_time");
      if (error) throw error;
      return (data as Meeting[]).filter((m) => !CLOSED_STATUSES.includes(m.status));
    },
  });

  const tasks = useQuery({
    queryKey: ["dashboard", "tasks", userId],
    enabled: !!userId,
    queryFn: async () => {
      if (!isRegistered) return [];
      const { data, error } = await supabase
        .from("meeting_tasks")
        .select("*")
        .eq("user_id", userId)
        .neq("status", "Selesai")
        .order("deadline", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data as MeetingTask[];
    },
  });

  const letters = useQuery({
    queryKey: ["dashboard", "letters", year],
    queryFn: async () => {
      const { data, count, error } = await supabase
        .from("letters" as never)
        .select("id, letter_number, perihal, kepada, letter_date", { count: "exact" })
        .eq("year" as never, year as never)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return { rows: data as unknown as LetterRow[], count: count ?? 0 };
    },
  });

  const admin = useQuery({
    queryKey: ["dashboard", "admin"],
    enabled: isAdmin,
    queryFn: async () => {
      const head = { count: "exact", head: true } as const;
      const [proposals, leaves, members] = await Promise.all([
        countRows(
          supabase.from("meetings").select("id", head).eq("status", "MENUNGGU PERSETUJUAN"),
        ),
        countRows(
          supabase
            .from("leave_requests")
            .select("id", head)
            .eq("status", "IZIN MENUNGGU PERSETUJUAN"),
        ),
        countRows(supabase.from("profiles").select("id", head).eq("is_active", true)),
      ]);
      return { proposals, leaves, members };
    },
  });

  const upcoming = meetings.data ?? [];
  const openTasks = tasks.data ?? [];
  const overdue = openTasks.filter((t) => t.deadline && t.deadline < today).length;

  const stats = [
    {
      label: "Rapat mendatang",
      value: meetings.data?.length,
      to: isAdmin ? "/rapat" : "/undangan",
    },
    { label: "Tugas saya belum selesai", value: tasks.data?.length, to: "/tugas" },
    { label: `Surat tahun ${year}`, value: letters.data?.count, to: "/arsip" },
    ...(isAdmin ? [{ label: "Pengurus aktif", value: admin.data?.members, to: "/pengurus" }] : []),
  ];

  const actions = [
    {
      count: admin.data?.proposals ?? 0,
      label: "pengajuan rapat menunggu persetujuan",
      to: "/rapat",
    },
    { count: admin.data?.leaves ?? 0, label: "permohonan izin belum ditinjau", to: "/rapat" },
    { count: overdue, label: "tugas Anda melewati tenggat", to: "/tugas" },
  ].filter((a) => a.count > 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{user?.full_name}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {dayName(today)}, {formatIdDate(today)}
            {user?.position ? ` · ${user.position}` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to={isAdmin ? "/rapat/baru" : "/rapat/pengajuan"}>
              <CalendarPlus className="h-4 w-4" /> {isAdmin ? "Buat rapat" : "Ajukan rapat"}
            </Link>
          </Button>
          <Button asChild>
            <Link to="/surat">
              <FileText className="h-4 w-4" /> Buat surat
            </Link>
          </Button>
        </div>
      </div>

      <dl
        className={`grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border ${isAdmin ? "lg:grid-cols-4" : "sm:grid-cols-3"}`}
      >
        {stats.map((s) => (
          <Link
            key={s.label}
            to={s.to}
            className="flex flex-col-reverse justify-end bg-card px-4 py-3 hover:bg-muted/60"
          >
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{s.value ?? "–"}</dd>
          </Link>
        ))}
      </dl>

      {actions.length > 0 && (
        <Panel title="Perlu ditindaklanjuti">
          {actions.map((a) => (
            <Row key={a.label} to={a.to}>
              <span className="text-sm">
                <strong className="font-semibold tabular-nums">{a.count}</strong> {a.label}
              </span>
            </Row>
          ))}
        </Panel>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <Panel
          title={isAdmin ? "Rapat mendatang" : "Undangan rapat mendatang"}
          link={{ to: "/kalender", label: "Kalender" }}
          query={meetings}
          empty="Belum ada rapat yang dijadwalkan."
        >
          {upcoming.slice(0, 5).map((m) => (
            <Row key={m.id} to={isAdmin ? "/rapat/$id" : "/undangan/$id"} params={{ id: m.id }}>
              <div className="flex min-w-0 items-center gap-4">
                <div className="w-14 shrink-0 text-center">
                  <div className="text-lg font-semibold leading-tight tabular-nums">
                    {Number(m.meeting_date.slice(8, 10))}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatIdDate(m.meeting_date).split(" ")[1]?.slice(0, 3)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{m.title}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {[
                      m.meeting_date === today ? "Hari ini" : dayName(m.meeting_date),
                      m.start_time && `${m.start_time} WIB`,
                      m.location,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
              </div>
            </Row>
          ))}
        </Panel>

        <Panel
          title="Tugas saya"
          link={{ to: "/tugas", label: "Semua tugas" }}
          query={tasks}
          empty="Tidak ada tugas yang belum selesai."
        >
          {openTasks.slice(0, 5).map((t) => {
            const late = !!t.deadline && t.deadline < today;
            return (
              <Row key={t.id} to="/tugas">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{t.title}</div>
                  <div
                    className={`text-xs ${late ? "font-medium text-destructive" : "text-muted-foreground"}`}
                  >
                    {t.deadline
                      ? `${late ? "Terlambat, tenggat" : "Tenggat"} ${formatIdDate(t.deadline)}`
                      : "Tanpa tenggat"}
                  </div>
                </div>
              </Row>
            );
          })}
        </Panel>
      </div>

      <Panel
        title="Surat terbaru"
        link={{ to: "/arsip", label: "Buka arsip" }}
        query={letters}
        empty={`Belum ada surat yang diarsipkan pada ${year}.`}
      >
        {(letters.data?.rows ?? []).map((l) => (
          <Row key={l.id} to="/surat" search={{ id: l.id }}>
            <div className="grid min-w-0 flex-1 gap-x-4 md:grid-cols-[14rem_1fr_auto] md:items-center">
              <span className="truncate text-xs tabular-nums text-muted-foreground md:text-sm">
                {l.letter_number}
              </span>
              <span className="truncate text-sm font-medium">
                {l.perihal}
                {l.kepada && (
                  <span className="font-normal text-muted-foreground"> — {l.kepada}</span>
                )}
              </span>
              <span className="text-xs text-muted-foreground">{formatIdDate(l.letter_date)}</span>
            </div>
          </Row>
        ))}
      </Panel>
    </div>
  );
}

function Panel({
  title,
  link,
  query,
  empty,
  children,
}: {
  title: string;
  link?: { to: string; label: string };
  query?: { isPending: boolean; isError: boolean; refetch: () => unknown };
  empty?: string;
  children: ReactNode[];
}) {
  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {link && (
          <Link to={link.to} className="text-sm text-primary hover:underline">
            {link.label}
          </Link>
        )}
      </div>
      {query?.isError ? (
        <div className="flex items-center justify-between gap-3 px-4 py-5 text-sm">
          <span>Data gagal dimuat.</span>
          <Button size="sm" variant="outline" onClick={() => query.refetch()}>
            Coba lagi
          </Button>
        </div>
      ) : query?.isPending ? (
        <p className="px-4 py-5 text-sm text-muted-foreground">Memuat…</p>
      ) : children.length === 0 ? (
        <p className="px-4 py-5 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y">{children}</ul>
      )}
    </section>
  );
}

function Row({
  to,
  params,
  search,
  children,
}: {
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        to={to}
        params={params as never}
        search={search as never}
        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/60"
      >
        {children}
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import type { AttendanceRow, Meeting } from "@/lib/rapat.types";
import { STATUSES, isHeld, tally } from "@/lib/attendance";
import { dayName, formatIdDate, todayISO } from "@/lib/brand";
import { AttendanceBar, AttendanceLegend } from "@/components/attendance-bar";
import { PageHeader, QueryState, Section } from "@/components/page";

export default function RiwayatKehadiranPage() {
  const { user } = useAuth();
  const today = todayISO();

  const query = useQuery({
    queryKey: ["my_history", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("attendance")
        .select("*")
        .eq("user_id", user!.id);
      if (error) throw error;
      if (!rows.length) return [];
      const { data: meetings, error: meetingError } = await supabase
        .from("meetings")
        .select("*")
        .in(
          "id",
          rows.map((r) => r.meeting_id),
        )
        .order("meeting_date", { ascending: false });
      if (meetingError) throw meetingError;
      const byMeeting = new Map((rows as AttendanceRow[]).map((r) => [r.meeting_id, r]));
      return (meetings as Meeting[]).map((m) => ({ meeting: m, row: byMeeting.get(m.id)! }));
    },
  });

  const { total, years } = useMemo(() => {
    const held = (query.data ?? []).filter((h) => isHeld(h.meeting, today));
    const groups = new Map<string, typeof held>();
    for (const h of held) {
      const y = h.meeting.meeting_date.slice(0, 4);
      groups.set(y, [...(groups.get(y) ?? []), h]);
    }
    return { total: tally(held.map((h) => h.row)), years: [...groups] };
  }, [query.data, today]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-6">
      <PageHeader title="Riwayat kehadiran" />
      {!query.data ? (
        <QueryState error={query.isError} retry={query.refetch} />
      ) : total.total === 0 ? (
        <p className="rounded-lg border bg-card px-4 py-6 text-sm text-muted-foreground">
          Belum ada rapat yang Anda ikuti. Jadwal berikutnya ada di{" "}
          <Link to="/admin" hash="undangan" className="font-medium text-primary hover:underline">
            Undangan Saya
          </Link>
          .
        </p>
      ) : (
        <div className="space-y-6">
          <section className="space-y-3 rounded-lg border bg-card p-4 md:p-6">
            <p className="text-lg">
              Anda hadir di{" "}
              <strong className="font-semibold tabular-nums">
                {total.present} dari {total.total} rapat
              </strong>{" "}
              ({total.rate}%).
            </p>
            <AttendanceBar value={total} className="h-3" />
            <AttendanceLegend value={total} />
          </section>

          {years.map(([year, items]) => (
            <Section key={year} title={year}>
              <ul className="divide-y">
                {items.map(({ meeting: m, row }) => {
                  const status = STATUSES.find((s) => s.key === row.status);
                  return (
                    <li key={m.id}>
                      <Link
                        to="/undangan/$id"
                        params={{ id: m.id }}
                        className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/60"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{m.title}</div>
                          <div className="text-xs text-muted-foreground">
                            {dayName(m.meeting_date)}, {formatIdDate(m.meeting_date)}
                          </div>
                        </div>
                        <div className="shrink-0 text-right text-sm">
                          <div className="flex items-center justify-end gap-2">
                            <span className={`h-2.5 w-2.5 rounded-sm ${status?.color ?? ""}`} />
                            {status?.label ?? row.status}
                          </div>
                          {row.check_in_time && (
                            <div className="text-xs tabular-nums text-muted-foreground">
                              {new Date(row.check_in_time).toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}{" "}
                              WIB
                            </div>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Section>
          ))}
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { AttendanceRow, Meeting, Profile } from "@/lib/rapat.types";
import { isHeld, tally } from "@/lib/attendance";
import { formatIdDate, todayISO } from "@/lib/brand";
import { AttendanceBar, AttendanceLegend } from "@/components/attendance-bar";
import { PageHeader, QueryState, Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const percent = (rate: number | null) => (rate === null ? "–" : `${rate}%`);

export default function LaporanRapatPage() {
  const today = todayISO();
  const [year, setYear] = useState(today.slice(0, 4));
  const [month, setMonth] = useState("ALL");

  const query = useQuery({
    queryKey: ["laporan"],
    queryFn: async () => {
      const [m, a, p] = await Promise.all([
        supabase.from("meetings").select("*").order("meeting_date", { ascending: false }),
        supabase.from("attendance").select("meeting_id, user_id, status"),
        supabase.from("profiles").select("*").order("full_name"),
      ]);
      const error = m.error ?? a.error ?? p.error;
      if (error) throw error;
      return {
        meetings: m.data as Meeting[],
        attendance: a.data as Pick<AttendanceRow, "meeting_id" | "user_id" | "status">[],
        profiles: p.data as Profile[],
      };
    },
  });

  const report = useMemo(() => {
    if (!query.data) return null;
    const { attendance, profiles } = query.data;
    const held = query.data.meetings.filter((m) => isHeld(m, today));
    const inYear = held.filter((m) => m.meeting_date.startsWith(year));
    const chosen = inYear.filter(
      (m) => month === "ALL" || Number(m.meeting_date.slice(5, 7)) === Number(month),
    );
    const rowsOf = (list: Meeting[]) => {
      const ids = new Set(list.map((m) => m.id));
      return attendance.filter((a) => ids.has(a.meeting_id));
    };
    const rows = rowsOf(chosen);
    return {
      years: [...new Set([today.slice(0, 4), ...held.map((m) => m.meeting_date.slice(0, 4))])].sort(
        (a, b) => b.localeCompare(a),
      ),
      total: tally(rows),
      meetings: chosen.map((m) => ({
        meeting: m,
        value: tally(rows.filter((r) => r.meeting_id === m.id)),
      })),
      months: MONTHS.map((name, i) => {
        const list = inYear.filter((m) => Number(m.meeting_date.slice(5, 7)) === i + 1);
        return { name, count: list.length, value: tally(rowsOf(list)) };
      }),
      members: profiles
        .map((p) => ({ profile: p, value: tally(rows.filter((r) => r.user_id === p.id)) }))
        .filter((m) => m.value.total > 0)
        .sort((a, b) => (b.value.rate ?? 0) - (a.value.rate ?? 0) || b.value.total - a.value.total),
    };
  }, [query.data, today, year, month]);

  const period = month === "ALL" ? `Tahun ${year}` : `${MONTHS[Number(month) - 1]} ${year}`;

  const downloadCsv = () => {
    if (!report) return;
    const cell = (v: unknown) => {
      const s = String(v ?? "");
      // Teks yang diawali = + - @ bisa dijalankan Excel sebagai rumus.
      return `"${(typeof v === "string" && /^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
    };
    const lines = [
      ["Laporan kehadiran rapat GEN-CB", period],
      [],
      ["Tanggal", "Rapat", "Peserta", "Hadir", "Terlambat", "Izin", "Alfa", "Kehadiran (%)"],
      ...report.meetings.map(({ meeting: m, value: v }) => [
        m.meeting_date,
        m.title,
        v.total,
        v.HADIR,
        v.TERLAMBAT,
        v.IZIN,
        v.ALFA,
        v.rate ?? "",
      ]),
      [],
      ["Pengurus", "Jabatan", "Undangan", "Hadir", "Terlambat", "Izin", "Alfa", "Kehadiran (%)"],
      ...report.members.map(({ profile: p, value: v }) => [
        p.full_name,
        p.position ?? "",
        v.total,
        v.HADIR,
        v.TERLAMBAT,
        v.IZIN,
        v.ALFA,
        v.rate ?? "",
      ]),
    ];
    const csv = "\uFEFF" + lines.map((l) => l.map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `laporan-rapat-${period.toLowerCase().replace(/ /g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-6">
      <PageHeader
        title="Laporan kehadiran rapat"
        description={`${period}, hanya rapat yang sudah berlangsung`}
      >
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger className="w-40" aria-label="Bulan">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua bulan</SelectItem>
            {MONTHS.map((m, i) => (
              <SelectItem key={m} value={String(i + 1)}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={year} onValueChange={setYear}>
          <SelectTrigger className="w-24" aria-label="Tahun">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(report?.years ?? [year]).map((y) => (
              <SelectItem key={y} value={y}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={downloadCsv} disabled={!report?.meetings.length}>
          <Download className="h-4 w-4" /> Unduh CSV
        </Button>
      </PageHeader>

      {!report ? (
        <QueryState error={query.isError} retry={query.refetch} />
      ) : (
        <div className="space-y-6">
          <section className="grid gap-6 rounded-lg border bg-card p-4 md:grid-cols-[auto_1fr] md:items-center md:gap-10 md:p-6">
            <div>
              <div className="text-5xl font-semibold tabular-nums tracking-tight">
                {percent(report.total.rate)}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                kehadiran dari {report.meetings.length} rapat
              </p>
            </div>
            <div className="space-y-3">
              <AttendanceBar value={report.total} className="h-4" />
              <AttendanceLegend value={report.total} />
            </div>
          </section>

          <Section title={`Per bulan, ${year}`}>
            <ol className="grid grid-cols-6 gap-x-1 gap-y-4 px-2 py-4 md:grid-cols-12">
              {report.months.map((m, i) => {
                const active = month === String(i + 1);
                return (
                  <li key={m.name}>
                    <button
                      onClick={() => setMonth(active ? "ALL" : String(i + 1))}
                      aria-pressed={active}
                      aria-label={`${m.name}: ${m.count} rapat, kehadiran ${percent(m.value.rate)}`}
                      className={`w-full rounded-md px-1 py-2 text-center hover:bg-muted ${active ? "bg-muted" : ""}`}
                    >
                      <div className="mx-auto flex h-24 w-6 items-end rounded-sm bg-muted">
                        <div
                          className="w-full rounded-sm bg-primary"
                          style={{ height: `${m.value.rate ?? 0}%` }}
                        />
                      </div>
                      <div className="mt-2 text-xs font-medium tabular-nums">
                        {percent(m.value.rate)}
                      </div>
                      <div className="text-xs text-muted-foreground">{m.name.slice(0, 3)}</div>
                    </button>
                  </li>
                );
              })}
            </ol>
          </Section>

          <Section title="Per rapat">
            {report.meetings.length === 0 ? (
              <QueryState>Belum ada rapat yang berlangsung pada periode ini.</QueryState>
            ) : (
              <ul className="divide-y">
                {report.meetings.map(({ meeting: m, value }) => (
                  <li key={m.id}>
                    <Link
                      to="/rapat/$id"
                      params={{ id: m.id }}
                      className="grid gap-x-6 gap-y-2 px-4 py-3 hover:bg-muted/60 md:grid-cols-[1fr_16rem_7rem] md:items-center"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{m.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatIdDate(m.meeting_date)}
                        </div>
                      </div>
                      <AttendanceBar value={value} />
                      <div className="text-sm tabular-nums md:text-right">
                        <span className="font-semibold">{percent(value.rate)}</span>{" "}
                        <span className="text-muted-foreground">
                          {value.present}/{value.total}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Per pengurus">
            {report.members.length === 0 ? (
              <QueryState>Belum ada presensi pengurus pada periode ini.</QueryState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-sm">
                  <thead className="border-b text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Nama</th>
                      {["Undangan", "Hadir", "Terlambat", "Izin", "Alfa", "Kehadiran"].map((h) => (
                        <th key={h} className="px-4 py-2 text-right font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y tabular-nums">
                    {report.members.map(({ profile: p, value: v }) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{p.full_name}</div>
                          <div className="text-xs text-muted-foreground">{p.position}</div>
                        </td>
                        {[v.total, v.HADIR, v.TERLAMBAT, v.IZIN, v.ALFA].map((n, i) => (
                          <td
                            key={i}
                            className={`px-4 py-2.5 text-right ${n ? "" : "text-muted-foreground"}`}
                          >
                            {n}
                          </td>
                        ))}
                        <td className="px-4 py-2.5 text-right font-semibold">{percent(v.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

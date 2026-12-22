import { STATUSES, type Tally } from "@/lib/attendance";

export function AttendanceBar({ value, className = "h-2" }: { value: Tally; className?: string }) {
  const label = STATUSES.filter((s) => value[s.key])
    .map((s) => `${s.label} ${value[s.key]}`)
    .join(", ");
  return (
    <div
      role="img"
      aria-label={label || "Belum ada data"}
      title={label}
      className={`flex w-full gap-px overflow-hidden rounded-sm bg-muted ${className}`}
    >
      {STATUSES.map(
        (s) =>
          value[s.key] > 0 && (
            <div key={s.key} className={s.color} style={{ flex: value[s.key] }} />
          ),
      )}
    </div>
  );
}

export function AttendanceLegend({ value }: { value: Tally }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {STATUSES.filter((s) => s.key !== "Belum Hadir" || value[s.key] > 0).map((s) => (
        <li key={s.key} className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-sm ${s.color}`} />
          {s.label} <span className="font-semibold tabular-nums">{value[s.key]}</span>
        </li>
      ))}
    </ul>
  );
}

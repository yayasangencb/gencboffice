import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <h2 className="border-b px-4 py-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function QueryState({
  error,
  retry,
  children,
}: {
  error?: boolean;
  retry?: () => unknown;
  children?: ReactNode;
}) {
  return (
    <p className="px-4 py-6 text-sm text-muted-foreground">
      {error ? (
        <>
          Data gagal dimuat.{" "}
          <button className="font-medium text-primary hover:underline" onClick={() => retry?.()}>
            Coba lagi
          </button>
        </>
      ) : (
        (children ?? "Memuat…")
      )}
    </p>
  );
}

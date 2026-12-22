import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import type { MeetingTask } from "@/lib/rapat.types";
import { formatIdDate, todayISO } from "@/lib/brand";
import { PageHeader, QueryState, Section } from "@/components/page";
import { Checkbox } from "@/components/ui/checkbox";

export default function TugasSayaPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["my_tasks", user?.id];
  const today = todayISO();

  const query = useQuery({
    queryKey,
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("meeting_tasks")
        .select("*")
        .eq("user_id", user!.id)
        .order("deadline", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data as MeetingTask[];
    },
  });

  const toggle = useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }) => {
      const { error } = await supabase
        .from("meeting_tasks")
        .update({ status: done ? "Selesai" : "Belum Selesai" })
        .eq("id", id);
      if (error) throw error;
    },
    // Centang langsung berubah tanpa menunggu server; dikembalikan bila gagal.
    onMutate: async ({ id, done }) => {
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData<MeetingTask[]>(queryKey);
      queryClient.setQueryData<MeetingTask[]>(queryKey, (list) =>
        list?.map((t) => (t.id === id ? { ...t, status: done ? "Selesai" : "Belum Selesai" } : t)),
      );
      return { before };
    },
    onError: (e, _v, ctx) => {
      queryClient.setQueryData(queryKey, ctx?.before);
      toast.error("Tugas gagal diperbarui: " + e.message);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const open = (query.data ?? []).filter((t) => t.status !== "Selesai");
  const done = (query.data ?? []).filter((t) => t.status === "Selesai");

  const list = (tasks: MeetingTask[]) => (
    <ul className="divide-y">
      {tasks.map((t) => {
        const finished = t.status === "Selesai";
        const late = !finished && !!t.deadline && t.deadline < today;
        return (
          <li key={t.id} className="flex items-start gap-3 px-4 py-3">
            <Checkbox
              id={`tugas-${t.id}`}
              className="mt-0.5"
              checked={finished}
              onCheckedChange={(v) => toggle.mutate({ id: t.id, done: v === true })}
            />
            <div className="min-w-0 flex-1">
              <label
                htmlFor={`tugas-${t.id}`}
                className={`text-sm ${finished ? "text-muted-foreground line-through" : "font-medium"}`}
              >
                {t.title}
              </label>
              {t.deadline && (
                <div
                  className={`text-xs ${late ? "font-medium text-destructive" : "text-muted-foreground"}`}
                >
                  {late ? "Terlambat, tenggat" : "Tenggat"} {formatIdDate(t.deadline)}
                </div>
              )}
            </div>
            <Link
              to="/rapat/$id"
              params={{ id: t.meeting_id }}
              className="shrink-0 text-sm text-primary hover:underline"
            >
              Lihat rapat
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-6">
      <PageHeader
        title="Tugas saya"
        description="Tindak lanjut hasil rapat yang ditugaskan ke Anda"
      />
      {!query.data ? (
        <QueryState error={query.isError} retry={query.refetch} />
      ) : (
        <div className="space-y-6">
          <Section title={`Belum selesai (${open.length})`}>
            {open.length ? list(open) : <QueryState>Tidak ada tugas yang tersisa.</QueryState>}
          </Section>
          {done.length > 0 && <Section title={`Selesai (${done.length})`}>{list(done)}</Section>}
        </div>
      )}
    </div>
  );
}

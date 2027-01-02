import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-member";
import { loginTokenText } from "@/lib/login-token";
import { invitationText, waNumber } from "@/lib/whatsapp";
import type { Meeting } from "@/lib/rapat.types";

export type WaStatus = {
  /** unset = alamat jembatan belum diisi, offline = jembatan tidak menjawab */
  state: "unset" | "offline" | "idle" | "connecting" | "qr" | "connected";
  qr: string | null;
  number: string | null;
  problem: string | null;
  waiting: number;
};

const down = (state: "unset" | "offline"): WaStatus => ({
  state,
  qr: null,
  number: null,
  problem: null,
  waiting: 0,
});

/** Jembatan Baileys di instabox. Alamat dan tokennya hanya diketahui server. */
async function bridge<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const url = process.env.WA_BRIDGE_URL;
  const token = process.env.WA_BRIDGE_TOKEN;
  if (!url || !token) throw new Error("WA_BRIDGE_URL dan WA_BRIDGE_TOKEN belum diisi di server");
  const res = await fetch(new URL(path, url), {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    // Box yang sedang dijeda butuh beberapa detik untuk bangun.
    signal: AbortSignal.timeout(25_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(
      (data as { error?: string } | null)?.error ?? `Jembatan WA galat ${res.status}`,
    );
  }
  return data as T;
}

async function readStatus(): Promise<WaStatus> {
  if (!process.env.WA_BRIDGE_URL || !process.env.WA_BRIDGE_TOKEN) return down("unset");
  return bridge<WaStatus>("GET", "/status").catch((e) => {
    console.error("Jembatan WA tidak menjawab:", (e as Error).message);
    return down("offline");
  });
}

export const getWaStatus = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(() => readStatus());

export const connectWa = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .handler(() => bridge<WaStatus>("POST", "/connect"));

export const logoutWa = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .handler(() => bridge<WaStatus>("POST", "/logout"));

const SendInput = z.object({
  meetingId: z.string().uuid(),
  origin: z.string().url(),
  /** Kosong = semua peserta yang belum pernah dikirimi. */
  participantId: z.string().uuid().optional(),
});

/** Memasukkan undangan ke antrean WhatsApp. `queued: null` berarti WA belum terhubung. */
export const sendInvites = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((data: unknown) => SendInput.parse(data))
  .handler(async ({ data, context }): Promise<{ queued: number | null; skipped: number }> => {
    if ((await readStatus()).state !== "connected") return { queued: null, skipped: 0 };

    let guests = context.supabase
      .from("meeting_participants")
      .select("id, user_id, qr_token")
      .eq("meeting_id", data.meetingId);
    guests = data.participantId
      ? guests.eq("id", data.participantId)
      : guests.is("invite_opened_at", null);
    const [meeting, participants, profiles] = await Promise.all([
      context.supabase.from("meetings").select("*").eq("id", data.meetingId).single(),
      guests,
      context.supabase.from("profiles").select("id, full_name, whatsapp").eq("is_active", true),
    ]);
    const error = meeting.error ?? participants.error ?? profiles.error;
    if (error) throw new Error(error.message);

    const byId = new Map(profiles.data!.map((p) => [p.id, p]));
    const messages = participants.data!.flatMap((g) => {
      const profile = byId.get(g.user_id);
      const to = waNumber(profile?.whatsapp);
      if (!profile || !to) return [];
      const text = invitationText(
        profile.full_name,
        meeting.data as Meeting,
        g.qr_token,
        data.origin,
      );
      return [{ id: g.id, to, text, qr: g.qr_token }];
    });
    const skipped = participants.data!.length - messages.length;
    if (!messages.length) return { queued: 0, skipped };

    const { added } = await bridge<{ added: number }>("POST", "/send", { messages });
    const { error: markError } = await context.supabase
      .from("meeting_participants")
      .update({ invite_opened_at: new Date().toISOString() })
      .in(
        "id",
        messages.map((m) => m.id),
      );
    if (markError) console.error("Tanda undangan gagal disimpan:", markError.message);
    return { queued: added, skipped };
  });

const SendTokenInput = z.object({
  /** Satu id per token, supaya klik ulang tidak menggandakan pesan yang masih antre. */
  messageId: z.string().uuid(),
  memberId: z.string().uuid(),
  token: z.string().regex(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/),
  origin: z.string().url(),
});

/** Mengirim token login ke nomor pengurus yang tersimpan di database. */
export const sendLoginToken = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((data: unknown) => SendTokenInput.parse(data))
  .handler(async ({ data, context }) => {
    const { data: member, error } = await context.supabase
      .from("profiles")
      .select("full_name, whatsapp")
      .eq("id", data.memberId)
      .eq("is_active", true)
      .single();
    if (error) throw new Error(error.message);
    const to = waNumber(member.whatsapp);
    if (!to) throw new Error("Nomor WhatsApp pengurus ini belum benar");
    const text = loginTokenText(member.full_name, data.token, data.origin);
    await bridge("POST", "/send", { messages: [{ id: data.messageId, to, text }] });
  });

export type WaDelivery = { state: "queued" | "sending" | "sent" | "failed"; error?: string };

export const getInviteDelivery = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((data: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).max(300) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { messages } = await bridge<{ messages: Record<string, WaDelivery> }>(
      "POST",
      "/messages",
      data,
    );
    return messages;
  });

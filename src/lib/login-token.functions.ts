import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-member";
import { normalizeToken } from "@/lib/login-token";

// Tanpa I, L, O, U supaya tidak tertukar saat diketik ulang.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** 16 karakter dari 32 pilihan = 80 bit, tidak praktis ditebak. */
const newToken = () =>
  [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => ALPHABET[b % 32])
    .join("")
    .replace(/(.{4})(?=.)/g, "$1-");

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Membuat token login baru untuk seorang pengurus; token lamanya langsung mati. */
export const createLoginToken = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: member, error } = await context.supabase
      .from("profiles")
      .select("email, role, is_active, auth_user_id")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    if (member.role === "ADMIN") throw new Error("Admin masuk dengan email dan password");
    if (!member.is_active) throw new Error("Aktifkan akun pengurus ini dulu");

    if (!member.auth_user_id) {
      // Tanpa password: akun ini hanya bisa dibuka lewat token sampai admin membuat password.
      const { data: auth, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: member.email,
        email_confirm: true,
      });
      if (authError) throw new Error(authError.message);
      const { error: linkError } = await context.supabase
        .from("profiles")
        .update({ auth_user_id: auth.user.id })
        .eq("id", data.id);
      if (linkError) {
        await supabaseAdmin.auth.admin.deleteUser(auth.user.id);
        throw new Error(linkError.message);
      }
    }

    const token = newToken();
    const { error: saveError } = await supabaseAdmin.from("login_tokens").upsert({
      profile_id: data.id,
      token_hash: await sha256(normalizeToken(token)),
      created_at: new Date().toISOString(),
      last_used_at: null,
    });
    if (saveError) throw new Error(saveError.message);
    return { token };
  });

/** Menukar token dengan kode sekali pakai Supabase, yang lalu dijadikan sesi oleh browser. */
export const exchangeLoginToken = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => z.object({ token: z.string().max(100) }).parse(data))
  .handler(async ({ data }): Promise<{ tokenHash: string | null }> => {
    const token = normalizeToken(data.token);
    if (token.length !== 16) return { tokenHash: null };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("login_tokens")
      .select("profile_id")
      .eq("token_hash", await sha256(token))
      .maybeSingle();
    if (error) throw new Error("Token tidak bisa diperiksa");
    if (!row) return { tokenHash: null };

    const { data: member } = await supabaseAdmin
      .from("profiles")
      .select("role, is_active, auth_user_id")
      .eq("id", row.profile_id)
      .maybeSingle();
    if (!member?.is_active || member.role === "ADMIN" || !member.auth_user_id) {
      return { tokenHash: null };
    }

    // Email diambil dari akunnya sendiri: generateLink membuat akun baru bila email tidak dikenal.
    const { data: account } = await supabaseAdmin.auth.admin.getUserById(member.auth_user_id);
    if (!account.user?.email) return { tokenHash: null };
    const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: account.user.email,
    });
    if (linkError) throw new Error("Sesi tidak bisa dibuat");
    await supabaseAdmin
      .from("login_tokens")
      .update({ last_used_at: new Date().toISOString() })
      .eq("profile_id", row.profile_id);
    return { tokenHash: link.properties.hashed_token };
  });

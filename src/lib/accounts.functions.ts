import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-member";

const text = z.string().trim().max(200);
const MemberInput = z.object({
  id: z.string().uuid().optional(),
  full_name: text.min(1, "Nama wajib diisi"),
  email: z.string().trim().toLowerCase().email("Email tidak valid"),
  whatsapp: text,
  role: z.enum(["ADMIN", "PENGURUS"]),
  position: text,
  bidang: text,
  divisi: text,
});
const IdInput = z.object({ id: z.string().uuid() });

/** Password sementara acak, hanya dikembalikan sekali ke admin dan tidak disimpan. */
function temporaryPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  while (out.length < 14) {
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      // Buang nilai di ujung agar semua karakter berpeluang sama.
      if (b < 256 - (256 % chars.length) && out.length < 14) out += chars[b % chars.length];
    }
  }
  return `${out}-9a`;
}

const authErrorMessage = (e: { code?: string; message: string }) =>
  e.code === "email_exists"
    ? "Email ini sudah punya akun login yang tidak terhubung. Hapus dulu akunnya di menu Users Supabase/Lovable Cloud."
    : e.message;

/** Menambah pengurus beserta akun loginnya, atau mengubah data pengurus yang ada. */
export const saveMember = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((data: unknown) => MemberInput.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { id, ...fields } = data;

    if (id) {
      if (id === context.profile.id && fields.role !== "ADMIN") {
        throw new Error("Anda tidak bisa mencabut peran Admin dari akun sendiri");
      }
      const { data: before, error: readError } = await context.supabase
        .from("profiles")
        .select("email, auth_user_id")
        .eq("id", id)
        .single();
      if (readError) throw new Error(readError.message);

      const { error } = await context.supabase.from("profiles").update(fields).eq("id", id);
      if (error) {
        throw new Error(
          error.code === "23505" ? "Email sudah dipakai pengurus lain" : error.message,
        );
      }
      if (before.auth_user_id && before.email.toLowerCase() !== fields.email) {
        const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(
          before.auth_user_id,
          { email: fields.email, email_confirm: true },
        );
        if (authError) {
          await context.supabase.from("profiles").update({ email: before.email }).eq("id", id);
          throw new Error(authErrorMessage(authError));
        }
      }
      return { password: null };
    }

    const { data: created, error } = await context.supabase
      .from("profiles")
      .insert({ ...fields, is_active: true })
      .select("id")
      .single();
    if (error) {
      throw new Error(error.code === "23505" ? "Email sudah dipakai pengurus lain" : error.message);
    }

    const password = temporaryPassword();
    try {
      const { data: auth, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: fields.email,
        password,
        email_confirm: true,
      });
      if (authError) throw new Error(authErrorMessage(authError));
      const { error: linkError } = await context.supabase
        .from("profiles")
        .update({ auth_user_id: auth.user.id })
        .eq("id", created.id);
      if (linkError) {
        await supabaseAdmin.auth.admin.deleteUser(auth.user.id);
        throw new Error(linkError.message);
      }
    } catch (e) {
      await context.supabase.from("profiles").delete().eq("id", created.id);
      throw e;
    }
    return { password };
  });

/** Membuat password sementara baru; akun login dibuat bila pengurus belum punya. */
export const resetMemberPassword = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((data: unknown) => IdInput.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: member, error } = await context.supabase
      .from("profiles")
      .select("email, auth_user_id")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);

    const password = temporaryPassword();
    if (member.auth_user_id) {
      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(
        member.auth_user_id,
        { password },
      );
      if (authError) throw new Error(authErrorMessage(authError));
      return { password };
    }

    const { data: auth, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: member.email,
      password,
      email_confirm: true,
    });
    if (authError) throw new Error(authErrorMessage(authError));
    const { error: linkError } = await context.supabase
      .from("profiles")
      .update({ auth_user_id: auth.user.id })
      .eq("id", data.id);
    if (linkError) {
      await supabaseAdmin.auth.admin.deleteUser(auth.user.id);
      throw new Error(linkError.message);
    }
    return { password };
  });

/** Menghapus akun login dulu, baru profil beserta riwayatnya. */
export const deleteMember = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((data: unknown) => IdInput.parse(data))
  .handler(async ({ data, context }) => {
    if (data.id === context.profile.id) throw new Error("Anda tidak bisa menghapus akun sendiri");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: member, error } = await context.supabase
      .from("profiles")
      .select("auth_user_id")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    if (member.auth_user_id) {
      const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(member.auth_user_id);
      if (authError && authError.code !== "user_not_found") throw new Error(authError.message);
    }
    const { error: deleteError } = await context.supabase
      .from("profiles")
      .delete()
      .eq("id", data.id);
    if (deleteError) throw new Error(deleteError.message);
  });

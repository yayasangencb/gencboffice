import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Server function hanya untuk pengurus aktif. Punya akun login saja belum cukup. */
export const requireMember = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { data: profile, error } = await context.supabase
      .from("profiles")
      .select("id, role")
      .eq("auth_user_id", context.userId)
      .eq("is_active", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!profile) throw new Error("Akses ditolak: akun bukan pengurus aktif");
    return next({ context: { profile } });
  });

export const requireAdmin = createMiddleware({ type: "function" })
  .middleware([requireMember])
  .server(async ({ next, context }) => {
    if (context.profile.role !== "ADMIN") throw new Error("Akses ditolak: khusus Admin");
    return next();
  });

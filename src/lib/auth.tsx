import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Profile, UserRole } from "@/lib/rapat.types";
import { supabase } from "@/integrations/supabase/client";
import { exchangeLoginToken } from "@/lib/login-token.functions";

type LoginResult = { ok: boolean; error?: string };

type AuthState = {
  isAuthenticated: boolean;
  ready: boolean;
  user: Profile | null;
  role: UserRole;
  allProfiles: Profile[];
  login: (email: string, password: string) => Promise<LoginResult>;
  loginWithToken: (token: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  refreshProfiles: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

/** Profil pengurus yang terhubung ke akun login. Peran selalu dibaca dari database. */
async function fetchOwnProfile(authUserId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("auth_user_id", authUserId)
    .maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [authUserId, setAuthUserId] = useState<string | null | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const lastUserId = useRef<string | null>(null);

  useEffect(() => {
    // Sisa sesi versi lama yang tidak lagi berarti apa-apa.
    try {
      window.localStorage.removeItem("gencb.session");
      window.localStorage.removeItem("gencb.active_user_id");
    } catch {
      // Penyimpanan diblokir browser: tidak ada yang perlu dibersihkan.
    }

    // Jangan memanggil Supabase di dalam callback ini: bisa saling mengunci.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refreshProfiles = useCallback(async () => {
    const { data, error } = await supabase.from("profiles").select("*").order("full_name");
    if (error || !data) return;
    setProfiles(data as Profile[]);
    const own = data.find((p) => p.auth_user_id === lastUserId.current);
    if (own) setUser(own as Profile);
  }, []);

  useEffect(() => {
    if (authUserId === undefined) return;
    if (lastUserId.current !== authUserId) {
      // Data akun sebelumnya tidak boleh terlihat oleh akun berikutnya.
      if (lastUserId.current) queryClient.clear();
      lastUserId.current = authUserId;
    }
    if (!authUserId) {
      setUser(null);
      setProfiles([]);
      setReady(true);
      return;
    }

    let cancelled = false;
    fetchOwnProfile(authUserId)
      .catch((e) => {
        console.error("Gagal memuat profil", e);
        return null;
      })
      .then((profile) => {
        if (cancelled) return;
        const active = profile?.is_active ? profile : null;
        setUser(active);
        setReady(true);
        if (active) void refreshProfiles();
      });
    return () => {
      cancelled = true;
    };
  }, [authUserId, queryClient, refreshProfiles]);

  const login: AuthState["login"] = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) {
      return {
        ok: false,
        error:
          error.code === "invalid_credentials"
            ? "Email atau password salah."
            : error.code === "over_request_rate_limit"
              ? "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi."
              : "Gagal masuk: " + error.message,
      };
    }

    return finishLogin(data.user.id);
  };

  /** Sesi sudah ada; yang boleh masuk hanya pemilik profil pengurus aktif. */
  const finishLogin = async (authId: string): Promise<LoginResult> => {
    let profile: Profile | null;
    try {
      profile = await fetchOwnProfile(authId);
    } catch {
      await supabase.auth.signOut({ scope: "local" });
      return { ok: false, error: "Gagal memuat profil. Coba lagi." };
    }
    if (!profile?.is_active) {
      await supabase.auth.signOut({ scope: "local" });
      return {
        ok: false,
        error: profile
          ? "Akun Anda dinonaktifkan. Hubungi Admin GEN-CB."
          : "Akun ini belum terdaftar sebagai pengurus. Hubungi Admin GEN-CB.",
      };
    }
    setUser(profile);
    return { ok: true };
  };

  const loginWithToken: AuthState["loginWithToken"] = async (token) => {
    try {
      const { tokenHash } = await exchangeLoginToken({ data: { token } });
      if (!tokenHash) {
        return { ok: false, error: "Token salah atau sudah diganti. Minta token baru ke admin." };
      }
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "email",
      });
      if (error || !data.user) throw error ?? new Error("sesi kosong");
      return await finishLogin(data.user.id);
    } catch {
      return { ok: false, error: "Gagal masuk dengan token. Coba lagi sebentar lagi." };
    }
  };

  const logout = async () => {
    await supabase.auth.signOut({ scope: "local" });
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: !!user,
        ready,
        user,
        role: user?.role === "ADMIN" ? "ADMIN" : "PENGURUS",
        allProfiles: profiles,
        login,
        loginWithToken,
        logout,
        refreshProfiles,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

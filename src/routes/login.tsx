import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { LOGO_URL } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2 } from "lucide-react";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Masuk — GEN-CB Office" }] }),
  component: LoginPage,
});

function LoginPage() {
  const { login, loginWithToken, isAuthenticated, ready } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [useToken, setUseToken] = useState(false);
  const [token, setToken] = useState("");

  const enterWithToken = async (value: string) => {
    setLoading(true);
    const res = await loginWithToken(value);
    setLoading(false);
    if (!res.ok) toast.error(res.error ?? "Login gagal");
  };

  // Link dari admin: /login#token=... Tokennya langsung dihapus dari alamat dan riwayat.
  const hash = useRouterState({ select: (s) => s.location.hash });
  useEffect(() => {
    const value = new URLSearchParams(hash).get("token");
    if (!value || !ready) return;
    navigate({ to: "/login", hash: "", replace: true });
    // Yang sudah masuk tidak dipindah diam-diam ke akun lain.
    if (isAuthenticated) return;
    setUseToken(true);
    setToken(value);
    void enterWithToken(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, ready, isAuthenticated]);

  useEffect(() => {
    if (ready && isAuthenticated) navigate({ to: "/admin", hash: "dashboard", replace: true });
  }, [ready, isAuthenticated, navigate]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (useToken) return enterWithToken(token);
    setLoading(true);
    const res = await login(email, password);
    setLoading(false);
    if (res.ok) {
      toast.success("Selamat datang di GEN-CB Office");
      navigate({ to: "/admin", hash: "dashboard", replace: true });
    } else {
      toast.error(res.error ?? "Login gagal");
    }
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      {/* Left brand panel */}
      <div
        className="hidden md:flex flex-col justify-between p-10 text-primary-foreground relative overflow-hidden"
        style={{ background: "var(--gradient-brand)" }}
      >
        <div className="flex items-center gap-3">
          <img src={LOGO_URL} alt="GEN-CB" className="h-12 w-12 object-contain drop-shadow-lg" />
          <div>
            <div className="text-xs uppercase tracking-widest opacity-80">Yayasan</div>
            <div className="font-black text-lg">Generasi Cerdas Beraksi</div>
          </div>
        </div>
        <div>
          <h1 className="text-5xl font-black leading-tight">
            GEN-CB
            <br />
            <span style={{ color: "var(--brand-orange)" }}>Office.</span>
          </h1>
          <p className="mt-4 text-primary-foreground/80 max-w-md">
            Sistem internal untuk membuat surat resmi dan flayer rapat GEN-CB dengan cepat, rapi,
            dan konsisten.
          </p>
        </div>
        <div className="text-sm opacity-70">
          Bersama merencanakan kegiatan, bersama mewujudkan prestasi.
        </div>
        <div
          className="absolute -right-32 -bottom-32 h-96 w-96 rounded-full opacity-30 blur-3xl"
          style={{ background: "var(--brand-orange)" }}
        />
      </div>

      {/* Right form */}
      <div className="flex items-center justify-center p-6 bg-background">
        <div className="w-full max-w-md">
          <div className="md:hidden mb-6 flex items-center gap-3">
            <img src={LOGO_URL} alt="GEN-CB" className="h-12 w-12 object-contain" />
            <div>
              <div className="text-xs text-muted-foreground">GEN-CB</div>
              <div className="text-lg font-black text-primary">OFFICE</div>
            </div>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Masuk</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {useToken
              ? "Tempel token login yang dikirim admin."
              : "Gunakan akun resmi Yayasan GEN-CB."}
          </p>
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            {useToken ? (
              <div className="space-y-2">
                <Label htmlFor="token">Token login</Label>
                <Input
                  id="token"
                  required
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  className="font-mono"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="nama@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={show ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShow((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                      aria-label="Tampilkan password"
                    >
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}
            <Button
              type="submit"
              disabled={loading}
              className="w-full"
              style={{ background: "var(--gradient-brand)" }}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Masuk"}
            </Button>
          </form>
          <Button
            type="button"
            variant="link"
            className="mt-3 w-full"
            onClick={() => setUseToken((v) => !v)}
          >
            {useToken ? "Masuk dengan email dan password" : "Masuk dengan token"}
          </Button>
          <p className="mt-6 text-xs text-muted-foreground text-center">
            © {new Date().getFullYear()} Yayasan Generasi Cerdas Beraksi
          </p>
        </div>
      </div>
    </div>
  );
}

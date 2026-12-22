import { Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import type { Profile } from "@/lib/rapat.types";
import { TokenDialog } from "@/components/token-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteMember, resetMemberPassword, saveMember } from "@/lib/accounts.functions";
import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Users,
  UserPlus,
  Search,
  Loader2,
  Edit,
  Shield,
  Phone,
  Mail,
  BarChart2,
  CheckCircle2,
  XCircle,
  Clock,
  FileCheck2,
  Calendar,
  Key,
  Copy,
  Trash2,
  MoreHorizontal,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";


export default function ManajemenPengurusPage() {
  const queryClient = useQueryClient();
  const { refreshProfiles, user } = useAuth();

  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [statsUser, setStatsUser] = useState<Profile | null>(null);

  // Form State for Add/Edit
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [userRole, setUserRole] = useState<"ADMIN" | "PENGURUS">("PENGURUS");
  const [position, setPosition] = useState("Anggota");
  const [bidang, setBidang] = useState("Bidang Pemuda & Olahraga");
  const [divisi, setDivisi] = useState("Divisi Acara");
  const [saving, setSaving] = useState(false);

  // Password sementara hanya ada di layar ini, tidak disimpan di mana pun.
  const [issued, setIssued] = useState<{ name: string; email: string; password: string } | null>(null);
  const [resettingUser, setResettingUser] = useState<Profile | null>(null);
  const [resetting, setResetting] = useState(false);
  const [tokenUser, setTokenUser] = useState<Profile | null>(null);

  // Delete User State
  const [deletingUser, setDeletingUser] = useState<{ id: string; name: string } | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  const handleConfirmDeleteUser = async () => {
    if (!deletingUser) return;
    setIsDeletingUser(true);
    try {
      await deleteMember({ data: { id: deletingUser.id } });

      toast.success(`Akun pengurus "${deletingUser.name}" berhasil dihapus.`);
      setDeletingUser(null);
      queryClient.invalidateQueries({ queryKey: ["all_profiles_manage"] });
      queryClient.invalidateQueries({ queryKey: ["all_attendance_stats"] });
      refreshProfiles();
    } catch (e) {
      toast.error("Gagal menghapus pengurus: " + (e as Error).message);
    } finally {
      setIsDeletingUser(false);
    }
  };

  // Fetch Profiles
  const { data: profiles, isLoading } = useQuery({
    queryKey: ["all_profiles_manage"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .order("full_name");
      if (error) throw error;
      return data as Profile[];
    },
  });

  // Fetch All Attendance Records for % Calculations
  const { data: allAttendance } = useQuery({
    queryKey: ["all_attendance_stats"],
    queryFn: async () => {
      const { data } = await supabase.from("attendance").select("user_id, status");
      return data || [];
    },
  });

  // Calculate stats map per user
  const userStatsMap = useMemo(() => {
    const map: Record<string, { total: number; hadir: number; terlambat: number; izin: number; alfa: number; percent: number }> = {};
    (allAttendance || []).forEach((a) => {
      if (!map[a.user_id]) {
        map[a.user_id] = { total: 0, hadir: 0, terlambat: 0, izin: 0, alfa: 0, percent: 0 };
      }
      const st = map[a.user_id];
      st.total += 1;
      if (a.status === "HADIR") st.hadir += 1;
      else if (a.status === "TERLAMBAT") st.terlambat += 1;
      else if (a.status === "IZIN") st.izin += 1;
      else if (a.status === "ALFA") st.alfa += 1;
    });

    Object.keys(map).forEach((uId) => {
      const st = map[uId];
      if (st.total > 0) {
        st.percent = Math.round(((st.hadir + st.terlambat) / st.total) * 100);
      }
    });

    return map;
  }, [allAttendance]);

  const filtered = useMemo(() => {
    const list = profiles || [];
    return list.filter((p) => {
      if (roleFilter !== "ALL" && p.role !== roleFilter) return false;
      if (q) {
        const s = q.toLowerCase();
        return (
          p.full_name.toLowerCase().includes(s) ||
          p.email.toLowerCase().includes(s) ||
          (p.position || "").toLowerCase().includes(s) ||
          (p.bidang || "").toLowerCase().includes(s)
        );
      }
      return true;
    });
  }, [profiles, q, roleFilter]);

  const handleOpenAdd = () => {
    setEditingId(null);
    setFullName("");
    setEmail("");
    setWhatsapp("");
    setUserRole("PENGURUS");
    setPosition("Anggota");
    setBidang("Bidang Pemuda & Olahraga");
    setDivisi("Divisi Acara");
    setFormOpen(true);
  };

  const handleOpenEdit = (p: Profile) => {
    setEditingId(p.id);
    setFullName(p.full_name);
    setEmail(p.email);
    setWhatsapp(p.whatsapp || "");
    setUserRole(p.role);
    setPosition(p.position || "Anggota");
    setBidang(p.bidang || "");
    setDivisi(p.divisi || "");
    setFormOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return toast.error("Nama dan Email wajib diisi");

    setSaving(true);
    try {
      const { password } = await saveMember({
        data: {
          id: editingId ?? undefined,
          full_name: fullName,
          email,
          whatsapp,
          role: userRole,
          position,
          bidang,
          divisi,
        },
      });
      if (password) setIssued({ name: fullName, email: email.trim().toLowerCase(), password });
      else toast.success(`Data ${fullName} berhasil diperbarui`);

      setFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ["all_profiles_manage"] });
      refreshProfiles();
    } catch (err) {
      toast.error("Gagal menyimpan data pengurus: " + (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resettingUser) return;
    setResetting(true);
    try {
      const { password } = await resetMemberPassword({ data: { id: resettingUser.id } });
      setIssued({ name: resettingUser.full_name, email: resettingUser.email, password });
      setResettingUser(null);
      queryClient.invalidateQueries({ queryKey: ["all_profiles_manage"] });
    } catch (e) {
      toast.error("Gagal membuat password: " + (e as Error).message);
    } finally {
      setResetting(false);
    }
  };

  const copyIssued = async () => {
    if (!issued) return;
    await navigator.clipboard.writeText(
      `Halo ${issued.name},\nBerikut akses GEN-CB Office Anda:\n\nEmail: ${issued.email}\nPassword sementara: ${issued.password}\nLink Login: ${window.location.origin}/login\n\nSetelah masuk, ganti password lewat menu akun di kanan atas.`,
    );
    toast.success("Akses login disalin");
  };

  const handleToggleActive = async (p: Profile) => {
    try {
      const nextActive = !p.is_active;
      const { error } = await supabase
        .from("profiles")
        .update({ is_active: nextActive })
        .eq("id", p.id);
      if (error) throw error;
      toast.success(`Status ${p.full_name} diubah menjadi ${nextActive ? "Aktif" : "Nonaktif"}`);
      queryClient.invalidateQueries({ queryKey: ["all_profiles_manage"] });
      refreshProfiles();
    } catch (e) {
      toast.error("Gagal mengubah status pengurus");
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pengurus</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Akun login, jabatan, dan kehadiran pengurus</p>
        </div>
        <Button onClick={handleOpenAdd}>
          <UserPlus className="h-4 w-4 mr-1.5" /> Tambah pengurus
        </Button>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="p-4 grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama, email, jabatan, bidang..."
              className="pl-9"
            />
          </div>
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger><SelectValue placeholder="Role Pengurus" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Role</SelectItem>
              <SelectItem value="ADMIN">ADMIN</SelectItem>
              <SelectItem value="PENGURUS">PENGURUS</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Table Profiles */}
      {isLoading ? (
        <div className="p-16 flex justify-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
      ) : (
        <div className="border rounded-xl bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted text-muted-foreground uppercase font-bold text-[10px]">
                <tr>
                  <th className="p-3">Nama Pengurus & Login</th>
                  <th className="p-3">Jabatan / Divisi</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Kehadiran Rapat</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((p) => {
                  const uStat = userStatsMap[p.id] || { total: 0, hadir: 0, terlambat: 0, percent: 0 };
                  return (
                    <tr key={p.id} className="hover:bg-muted/40 transition">
                      <td className="p-3">
                        <div className="font-bold text-sm text-foreground">{p.full_name}</div>
                        <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="flex items-center gap-1 font-semibold text-primary"><Mail className="h-3 w-3" /> {p.email}</span>
                          {!p.auth_user_id && (
                            <Badge variant="outline" className="text-[10px]">Belum punya login</Badge>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold">{p.position || "Anggota"}</div>
                        <div className="text-[11px] text-muted-foreground">{p.bidang} · {p.divisi}</div>
                      </td>
                      <td className="p-3">
                        <Badge variant={p.role === "ADMIN" ? "default" : "outline"} className="text-[10px] font-bold">
                          {p.role}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-primary">{uStat.total ? `${uStat.percent}%` : "–"}</span>
                          <div className="w-20 bg-muted h-2 rounded-full overflow-hidden">
                            <div className="bg-primary h-full rounded-full" style={{ width: `${uStat.percent}%` }} />
                          </div>
                          <span className="text-[10px] text-muted-foreground">({uStat.hadir + uStat.terlambat}/{uStat.total})</span>
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge variant={p.is_active ? "secondary" : "destructive"} className="text-[10px]">
                          {p.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </td>
                      <td className="p-3 text-right space-x-1">
                        <div className="flex items-center justify-end gap-1">
                          {p.role !== "ADMIN" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!p.is_active}
                              onClick={() => setTokenUser(p)}
                            >
                              <Key className="h-4 w-4" /> Token login
                            </Button>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="sm" variant="ghost" aria-label={`Menu ${p.full_name}`}>
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => handleOpenEdit(p)}>
                                Ubah data
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setStatsUser(p)}>
                                Lihat kehadiran
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setResettingUser(p)}>
                                {p.auth_user_id ? "Reset password" : "Buat password"}
                              </DropdownMenuItem>
                              {p.id !== user?.id && (
                                <DropdownMenuItem onSelect={() => handleToggleActive(p)}>
                                  {p.is_active ? "Nonaktifkan" : "Aktifkan"}
                                </DropdownMenuItem>
                              )}
                              {p.role !== "ADMIN" && (
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onSelect={() => setDeletingUser({ id: p.id, name: p.full_name })}
                                >
                                  Hapus permanen
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Form Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Data Pengurus" : "Buat Akun Pengurus Baru"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveUser} className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label>Nama Lengkap Pengurus <span className="text-destructive">*</span></Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Contoh: Rizki Ramadhan" required />
            </div>

            <div className="space-y-1">
              <Label>Email Resmi Login <span className="text-destructive">*</span></Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" required />
            </div>

            <div className="space-y-1">
              <Label>Nomor WhatsApp</Label>
              <Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="0857..." />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Role Akses Sistem</Label>
                <Select value={userRole} onValueChange={(v) => setUserRole(v as "ADMIN" | "PENGURUS")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PENGURUS">PENGURUS</SelectItem>
                    <SelectItem value="ADMIN">ADMIN</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Jabatan</Label>
                <Input value={position} onChange={(e) => setPosition(e.target.value)} placeholder="Contoh: Koordinator" />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Bidang Organisasi</Label>
              <Input value={bidang} onChange={(e) => setBidang(e.target.value)} placeholder="Contoh: Bidang Pemuda & Olahraga" />
            </div>

            <div className="space-y-1">
              <Label>Divisi</Label>
              <Input value={divisi} onChange={(e) => setDivisi(e.target.value)} placeholder="Contoh: Divisi Acara" />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Batal</Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : editingId ? "Simpan" : "Simpan & Buat Akun"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Individual Attendance Stats Modal */}
      {statsUser && (
        <Dialog open={!!statsUser} onOpenChange={() => setStatsUser(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Rekap Kehadiran — {statsUser.full_name}</DialogTitle>
            </DialogHeader>
            {(() => {
              const st = userStatsMap[statsUser.id] || { total: 0, hadir: 0, terlambat: 0, izin: 0, alfa: 0, percent: 0 };
              return (
                <div className="space-y-4 py-2">
                  <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-between">
                    <div>
                      <div className="text-xs text-muted-foreground">Persentase Kehadiran Rapat</div>
                      <div className="text-2xl font-bold text-primary">{st.total ? `${st.percent}%` : "–"}</div>
                    </div>
                    <div className="text-right text-xs text-muted-foreground">
                      <div>{statsUser.position}</div>
                      <div className="font-bold text-foreground">{statsUser.bidang}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="p-2 border rounded-md bg-emerald-50 text-emerald-700 font-bold">
                      Hadir: {st.hadir}
                    </div>
                    <div className="p-2 border rounded-md bg-amber-50 text-amber-700 font-bold">
                      Terlambat: {st.terlambat}
                    </div>
                    <div className="p-2 border rounded-md bg-blue-50 text-blue-700 font-bold">
                      Izin: {st.izin}
                    </div>
                    <div className="p-2 border rounded-md bg-rose-50 text-rose-700 font-bold">
                      Alfa: {st.alfa}
                    </div>
                  </div>
                </div>
              );
            })()}
            <DialogFooter>
              <Button variant="outline" onClick={() => setStatsUser(null)}>Tutup</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog open={!!resettingUser} onOpenChange={() => setResettingUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Buat password sementara?</AlertDialogTitle>
            <AlertDialogDescription>
              {resettingUser?.auth_user_id
                ? `Password lama ${resettingUser.full_name} tidak akan berlaku lagi.`
                : `Akun login akan dibuat untuk ${resettingUser?.full_name}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resetting}>Batal</AlertDialogCancel>
            <Button onClick={handleResetPassword} disabled={resetting}>
              {resetting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Buat password"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!issued} onOpenChange={(open) => !open && setIssued(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Akses login {issued?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-1 rounded-lg border bg-muted/50 p-3 text-sm">
            <div>{issued?.email}</div>
            <div className="font-mono font-bold">{issued?.password}</div>
          </div>
          <p className="text-xs text-muted-foreground">
            Password ini hanya tampil sekali. Salin sekarang dan kirim langsung ke orangnya.
          </p>
          <DialogFooter>
            <Button onClick={copyIssued}>
              <Copy className="h-4 w-4 mr-1.5" /> Salin akses
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {tokenUser && (
        <TokenDialog
          key={tokenUser.id}
          member={tokenUser}
          onClose={() => setTokenUser(null)}
          onCreated={() => queryClient.invalidateQueries({ queryKey: ["all_profiles_manage"] })}
        />
      )}

      {/* Delete User Confirmation Dialog */}
      <AlertDialog open={!!deletingUser} onOpenChange={() => setDeletingUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="h-5 w-5" /> Hapus Akun Pengurus Permanen?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus akun pengurus <strong className="text-foreground">"{deletingUser?.name}"</strong>?
              <br /><br />
              <strong>Dampak Penghapusan:</strong> Akun pengurus dan seluruh riwayat presensinya akan terhapus permanen. Persentase statistik kehadiran organisasi akan otomatis dikalkulasi ulang!
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingUser}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeleteUser}
              disabled={isDeletingUser}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingUser ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : "Ya, Hapus Pengurus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

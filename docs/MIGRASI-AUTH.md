# Pindah ke Supabase Auth dan menutup RLS

Urutan ini penting. Tahap A aman untuk aplikasi lama; tahap B membuat aplikasi lama berhenti bekerja.

## Sebelum mulai

- Cadangkan database: ekspor tabel `letters`, `organization`, `letter_counter`, dan `letter_activities`.
- Password admin lama pernah tertulis di repo yang pernah publik, dan tetap ada di riwayat git. Anggap sudah bocor:
  jangan dipakai lagi, dan ganti juga di layanan lain (Gmail, GitHub, Lovable) bila sama.
- Pastikan server aplikasi punya `SUPABASE_SERVICE_ROLE_KEY`. Lovable Cloud biasanya menyediakannya. Kunci ini
  dipakai untuk membuat akun pengurus dan tidak boleh ditaruh di variabel berawalan `VITE_` atau di repo.

## Langkah

1. **Tahap A.** Jalankan `supabase/migrations/20261222100000_auth_persiapan.sql`.
   Menambah kolom penghubung akun, fungsi peran, `get_public_letter`, dan mengunci tabel `profiles`.
   Lalu jalankan `supabase/migrations/20261222120000_token_login_undangan.sql` (token login dan undangan WhatsApp).
   Berkas ini hanya menambah, dan harus sudah jalan sebelum kode baru tayang.
2. **Buat akun admin** di menu Users (Supabase/Lovable Cloud) dengan password baru dan email terkonfirmasi.
   Di pengaturan Auth, matikan pendaftaran mandiri (*Allow new users to sign up*).
3. **Hubungkan admin** di SQL editor. Ganti dua nilai contoh, jangan simpan hasilnya di repo:

   ```sql
   INSERT INTO public.profiles (full_name, email, role, position, auth_user_id)
   SELECT 'NAMA ADMIN', email, 'ADMIN', 'Admin', id
   FROM auth.users WHERE email = 'EMAIL_ADMIN'
   ON CONFLICT (email) DO UPDATE
     SET role = 'ADMIN', is_active = true, auth_user_id = EXCLUDED.auth_user_id
   RETURNING id, role, auth_user_id;
   ```

   Harus kembali tepat satu baris. Nol baris berarti emailnya tidak cocok dengan akun di langkah 2.
4. **Tayangkan kode baru**, lalu coba: login admin, buka Arsip, buka satu tautan `/verify/...` di jendela penyamaran.
5. **Tahap B.** Jalankan `supabase/migrations/20261222110000_kunci_rls.sql`.
   Skrip menolak jalan bila langkah 3 belum selesai.
6. **Periksa.** Ulangi langkah 4, simpan ulang satu surat, lalu jalankan ulang pemindaian Lovable. Query ini harus kosong:

   ```sql
   SELECT tablename, policyname FROM pg_policies
   WHERE schemaname = 'public'
     AND (qual = 'true' OR with_check = 'true' OR 'anon' = ANY(roles) OR 'public' = ANY(roles));
   ```
7. **Tambah pengurus** lewat menu Pengurus, lengkap dengan nomor WhatsApp. Tekan **Token login** untuk membuat dan
   mengirim token. Password sementara tetap tersedia bagi yang lebih suka masuk dengan email.

## Hak akses setelah tahap B

| Data | Anonim | Pengurus aktif | Admin |
| --- | --- | --- | --- |
| `organization` | - | baca | kelola |
| `letters`, `letter_activities`, `flyers` | - | kelola | kelola |
| `letter_counter` | - | - | - (hanya server) |
| `profiles` | - | baca | kelola |
| `meetings` | - | baca, ajukan | kelola |
| `meeting_participants` (token QR) | - | milik sendiri | kelola |
| `attendance`, `meeting_decisions`, `meeting_files` | - | baca | kelola |
| `attendance_logs` | - | - | baca, tambah |
| `leave_requests` | - | milik sendiri: baca, ajukan | kelola |
| `meeting_minutes`, `meeting_tasks` | - | baca, isi, ubah | kelola |
| `login_tokens` (hanya sidik SHA-256) | - | - | - (hanya server) |
| `notifications` | - | milik sendiri; kirim ke admin | milik sendiri; kirim ke siapa pun |

Halaman `/verify/:id` memanggil `get_public_letter(id)`, yang hanya mengembalikan satu surat untuk id yang tepat.
Halaman `/hadir/:token` memanggil `get_invitation(token)`: satu undangan untuk token QR yang tepat, tanpa login.

Token login setara password dan tidak kedaluwarsa. Membuat token baru mematikan token lama untuk login berikutnya;
untuk memutus akses seketika, nonaktifkan pengurusnya. Admin tidak bisa memakai token.

Akun login tanpa profil aktif tidak bisa membaca data apa pun.

## Cara kembali

- **Masalah sebelum tahap B:** kembalikan kodenya dengan `git revert`. Aplikasi lama tetap jalan dengan tahap A.
- **Masalah setelah tahap B:** perbaiki kode atau policy lebih dulu bila bisa. Jalan darurat:
  `supabase/rollback/20261222110000_kunci_rls_rollback.sql`, lalu `git revert` kodenya. Ini **membuka lagi** semua
  tabel untuk publik, jadi jalankan ulang tahap B secepatnya.
- Tidak ada langkah yang menghapus surat. `profiles.login_password`, bila ada, dihapus permanen di tahap A dengan sengaja.
- **Lupa password admin:** ganti lewat menu Users (Supabase/Lovable Cloud).

-- Tahap A: persiapan Supabase Auth. Aman dijalankan saat aplikasi lama masih dipakai.
-- Tabel selain profiles belum berubah. Lihat docs/MIGRASI-AUTH.md untuk urutannya.

-- Penghubung akun login (auth.users) dengan profil pengurus.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

-- Password tidak pernah boleh disimpan sebagai teks biasa.
ALTER TABLE public.profiles DROP COLUMN IF EXISTS login_password;

-- Fungsi pemeriksa peran. Skema private tidak diekspos oleh API.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.current_profile_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT id FROM public.profiles WHERE auth_user_id = (SELECT auth.uid()) AND is_active $$;

CREATE OR REPLACE FUNCTION private.is_member()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT private.current_profile_id() IS NOT NULL $$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = (SELECT auth.uid()) AND is_active AND role = 'ADMIN'
  )
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO authenticated, service_role;

-- profiles dikunci sekarang juga: bila tetap terbuka, siapa pun bisa mendaftarkan
-- dirinya sebagai ADMIN sebelum tahap B dijalankan.
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' LOOP
    EXECUTE format('DROP POLICY %I ON public.profiles', p.policyname);
  END LOOP;
END $$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

-- Pemilik akun nonaktif masih bisa membaca profilnya sendiri agar aplikasi bisa memberi tahu alasannya.
CREATE POLICY "profiles read" ON public.profiles FOR SELECT TO authenticated
  USING ((SELECT private.is_member()) OR auth_user_id = (SELECT auth.uid()));
CREATE POLICY "profiles admin insert" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "profiles admin update" ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "profiles admin delete" ON public.profiles FOR DELETE TO authenticated
  USING ((SELECT private.is_admin()));

-- Halaman publik /verify/:id: satu surat per id, tanpa akses ke tabelnya.
CREATE OR REPLACE FUNCTION public.get_public_letter(p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'letter_number', l.letter_number,
    'perihal', l.perihal,
    'payload', l.payload,
    'logo_url', (SELECT o.logo_url FROM public.organization o ORDER BY o.created_at LIMIT 1)
  )
  FROM public.letters l
  WHERE l.id = p_id
$$;

REVOKE ALL ON FUNCTION public.get_public_letter(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_letter(uuid) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

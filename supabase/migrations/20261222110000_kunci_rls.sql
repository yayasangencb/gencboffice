-- Tahap B: tutup akses anonim ke semua tabel. Jalankan SETELAH admin pertama terhubung
-- dan aplikasi versi Supabase Auth sudah tayang. Lihat docs/MIGRASI-AUTH.md.

-- Pengaman: jangan sampai semua orang terkunci di luar.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.letters) AND NOT EXISTS (
    SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id = p.auth_user_id
    WHERE p.role = 'ADMIN' AND p.is_active
  ) THEN
    RAISE EXCEPTION 'Belum ada ADMIN aktif yang terhubung ke Supabase Auth. Selesaikan langkah 3 di docs/MIGRASI-AUTH.md dulu.';
  END IF;
END $$;

-- Buang semua policy lama apa pun namanya, lalu cabut hak anon.
DO $$
DECLARE t text; p record;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'organization','letter_counter','letters','letter_activities','flyers','meetings',
    'meeting_participants','attendance','attendance_logs','leave_requests','meeting_minutes',
    'meeting_decisions','meeting_tasks','meeting_files','notifications'
  ] LOOP
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    IF t <> 'letter_counter' THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    END IF;
  END LOOP;
END $$;

-- letter_counter dan fungsinya tidak lagi dipakai aplikasi: hanya service_role.
REVOKE ALL ON FUNCTION public.next_letter_number(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_letter_number(int) TO service_role;

-- Organisasi: dibaca pengurus aktif, diubah admin.
CREATE POLICY "organization read" ON public.organization FOR SELECT TO authenticated
  USING ((SELECT private.is_member()));
CREATE POLICY "organization admin" ON public.organization FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

-- Dokumen: dikelola semua pengurus aktif, sama seperti menu Dokumen selama ini.
CREATE POLICY "letters member" ON public.letters FOR ALL TO authenticated
  USING ((SELECT private.is_member())) WITH CHECK ((SELECT private.is_member()));
CREATE POLICY "letter_activities member" ON public.letter_activities FOR ALL TO authenticated
  USING ((SELECT private.is_member())) WITH CHECK ((SELECT private.is_member()));
CREATE POLICY "flyers member" ON public.flyers FOR ALL TO authenticated
  USING ((SELECT private.is_member())) WITH CHECK ((SELECT private.is_member()));

-- Rapat: dibaca pengurus, dikelola admin. Pengurus hanya boleh mengajukan.
CREATE POLICY "meetings read" ON public.meetings FOR SELECT TO authenticated
  USING ((SELECT private.is_member()));
CREATE POLICY "meetings propose" ON public.meetings FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_member()) AND status = 'MENUNGGU PERSETUJUAN');
CREATE POLICY "meetings admin" ON public.meetings FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

-- Token QR presensi: hanya milik sendiri.
CREATE POLICY "participants read own" ON public.meeting_participants FOR SELECT TO authenticated
  USING (user_id = (SELECT private.current_profile_id()));
CREATE POLICY "participants admin" ON public.meeting_participants FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "attendance read" ON public.attendance FOR SELECT TO authenticated
  USING ((SELECT private.is_member()));
CREATE POLICY "attendance admin" ON public.attendance FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

-- Log audit: tanpa policy UPDATE/DELETE, jadi tidak bisa diubah lewat aplikasi.
CREATE POLICY "attendance_logs admin read" ON public.attendance_logs FOR SELECT TO authenticated
  USING ((SELECT private.is_admin()));
CREATE POLICY "attendance_logs admin insert" ON public.attendance_logs FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

-- Izin: pengurus mengajukan untuk dirinya sendiri, admin memutuskan.
CREATE POLICY "leave read own" ON public.leave_requests FOR SELECT TO authenticated
  USING (user_id = (SELECT private.current_profile_id()));
CREATE POLICY "leave request own" ON public.leave_requests FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT private.current_profile_id())
    AND status = 'IZIN MENUNGGU PERSETUJUAN'
    AND coalesce(reviewed_by, '') = '' AND reviewed_at IS NULL
  );
CREATE POLICY "leave admin" ON public.leave_requests FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

-- Notulen dan tugas: bisa diisi pengurus (seperti halaman rapat sekarang), dihapus admin.
CREATE POLICY "minutes read" ON public.meeting_minutes FOR SELECT TO authenticated
  USING ((SELECT private.is_member()));
CREATE POLICY "minutes insert" ON public.meeting_minutes FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_member()));
CREATE POLICY "minutes update" ON public.meeting_minutes FOR UPDATE TO authenticated
  USING ((SELECT private.is_member())) WITH CHECK ((SELECT private.is_member()));
CREATE POLICY "minutes admin delete" ON public.meeting_minutes FOR DELETE TO authenticated
  USING ((SELECT private.is_admin()));

CREATE POLICY "tasks read" ON public.meeting_tasks FOR SELECT TO authenticated
  USING ((SELECT private.is_member()));
CREATE POLICY "tasks insert" ON public.meeting_tasks FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_member()));
CREATE POLICY "tasks update" ON public.meeting_tasks FOR UPDATE TO authenticated
  USING ((SELECT private.is_member())) WITH CHECK ((SELECT private.is_member()));
CREATE POLICY "tasks admin delete" ON public.meeting_tasks FOR DELETE TO authenticated
  USING ((SELECT private.is_admin()));

CREATE POLICY "decisions read" ON public.meeting_decisions FOR SELECT TO authenticated
  USING ((SELECT private.is_member()));
CREATE POLICY "decisions admin" ON public.meeting_decisions FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "files read" ON public.meeting_files FOR SELECT TO authenticated
  USING ((SELECT private.is_member()));
CREATE POLICY "files admin" ON public.meeting_files FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

-- Notifikasi: milik sendiri. Pengurus hanya bisa mengirim ke admin (pengajuan rapat).
CREATE POLICY "notifications read own" ON public.notifications FOR SELECT TO authenticated
  USING (user_id = (SELECT private.current_profile_id()));
CREATE POLICY "notifications update own" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = (SELECT private.current_profile_id()))
  WITH CHECK (user_id = (SELECT private.current_profile_id()));
CREATE POLICY "notifications send" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_admin())
    OR ((SELECT private.is_member()) AND EXISTS (
      SELECT 1 FROM public.profiles a WHERE a.id = notifications.user_id AND a.role = 'ADMIN'
    ))
  );

NOTIFY pgrst, 'reload schema';

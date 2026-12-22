-- DARURAT: membatalkan tahap B sehingga 15 tabel TERBUKA LAGI untuk siapa pun.
-- Pakai hanya bila aplikasi lama harus dihidupkan kembali, dan jalankan ulang tahap B secepatnya.
-- Tidak menghapus data. Tabel profiles tetap terkunci (aplikasi lama tetap jalan tanpanya).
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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO anon, authenticated', t);
    EXECUTE format('CREATE POLICY "darurat terbuka" ON public.%I FOR ALL USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.next_letter_number(int) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';

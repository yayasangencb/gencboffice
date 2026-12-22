-- Daftar kegiatan/instansi untuk kode nomor surat (016/MTQ/GEN-CB/VI/2026).
CREATE TABLE IF NOT EXISTS public.letter_activities (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z0-9-]{2,15}$'),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.letter_activities TO anon, authenticated;
ALTER TABLE public.letter_activities ENABLE ROW LEVEL SECURITY;

-- Sama seperti tabel lain saat ini: aplikasi belum memakai Supabase Auth, jadi akses masih terbuka.
-- Perketat bersama tabel lainnya setelah login asli tersedia.
DROP POLICY IF EXISTS "letter_activities all" ON public.letter_activities;
CREATE POLICY "letter_activities all" ON public.letter_activities
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

INSERT INTO public.letter_activities (code, name) VALUES
  ('EXT', 'Umum'),
  ('MTQ', 'MTQ Desa Sasak Panjang 2026')
ON CONFLICT (code) DO NOTHING;

NOTIFY pgrst, 'reload schema';

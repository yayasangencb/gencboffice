-- Token login pengurus dan undangan rapat lewat WhatsApp.
-- Hanya menambah; aman dijalankan tepat setelah tahap A, sebelum kode baru tayang.

-- Token setara password, jadi yang disimpan hanya sidik SHA-256-nya.
-- Sengaja tanpa policy: hanya server (service_role) yang boleh menyentuh tabel ini.
CREATE TABLE IF NOT EXISTS public.login_tokens (
  profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
ALTER TABLE public.login_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.login_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.login_tokens TO service_role;

-- Kapan admin membuka WhatsApp untuk mengirim undangan peserta ini.
ALTER TABLE public.meeting_participants ADD COLUMN IF NOT EXISTS invite_opened_at timestamptz;

-- Halaman publik /hadir/:token: satu undangan untuk token yang tepat, tanpa akses ke tabelnya.
CREATE OR REPLACE FUNCTION public.get_invitation(p_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'full_name', u.full_name,
    'title', m.title,
    'meeting_date', m.meeting_date,
    'start_time', m.start_time,
    'end_time', m.end_time,
    'location', m.location,
    'agenda', m.agenda,
    'meeting_status', m.status,
    'is_closed', m.is_closed,
    'attendance', (
      SELECT a.status FROM public.attendance a
      WHERE a.meeting_id = p.meeting_id AND a.user_id = p.user_id
    )
  )
  FROM public.meeting_participants p
  JOIN public.meetings m ON m.id = p.meeting_id
  JOIN public.profiles u ON u.id = p.user_id
  WHERE p.qr_token = p_token AND u.is_active
$$;
REVOKE ALL ON FUNCTION public.get_invitation(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invitation(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

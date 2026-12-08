-- Jadwal akhir acara, status pembatalan, ucapan otomatis, dan riwayat pengiriman.
-- Aman dijalankan ulang. Cron tetap memakai lelang-reminders yang sudah ada.

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS end_date date,
  ADD COLUMN IF NOT EXISTS auto_thanks boolean NOT NULL DEFAULT true;

-- Perluas check status lama tanpa mengubah status arsip (arsip tetap feed saja).
DO $$
DECLARE
  status_check record;
BEGIN
  FOR status_check IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.events'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.events DROP CONSTRAINT %I', status_check.conname);
  END LOOP;
END $$;

ALTER TABLE public.events
  ADD CONSTRAINT events_status_check
  CHECK (status IN ('draft','active','completed','archived','cancelled'));

CREATE TABLE IF NOT EXISTS public.event_thank_jobs (
  event_id bigint PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  scheduled_for timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','disabled')),
  attempts integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  last_attempt_at timestamptz,
  completed_at timestamptz,
  last_error text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_thank_deliveries (
  event_id bigint NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','gone')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_attempt_at timestamptz,
  lease_until timestamptz,
  sent_at timestamptz,
  last_error text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_event_thank_deliveries_retry
  ON public.event_thank_deliveries (event_id, status, next_attempt_at);

ALTER TABLE public.event_thank_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_thank_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.event_thank_jobs, public.event_thank_deliveries FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_thank_jobs, public.event_thank_deliveries TO service_role;

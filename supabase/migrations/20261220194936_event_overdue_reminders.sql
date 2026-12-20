-- Pengingat harian untuk kegiatan aktif yang tanggal akhir rencananya telah lewat.
-- `reminder_date` adalah tanggal WIB dan bagian dari kunci unik, sehingga cron
-- berulang hanya dapat mengklaim satu pengiriman per kegiatan/perangkat/hari.

CREATE TABLE IF NOT EXISTS public.event_overdue_reminders (
  event_id bigint NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  reminder_date date NOT NULL,
  status text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending','sent','failed','gone')),
  attempted_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  last_error text NOT NULL DEFAULT '',
  PRIMARY KEY (event_id, endpoint, reminder_date)
);

COMMENT ON COLUMN public.event_overdue_reminders.reminder_date IS
  'Tanggal kalender WIB yang menjadi kunci deduplikasi pengingat harian.';

CREATE INDEX IF NOT EXISTS idx_event_overdue_reminders_date
  ON public.event_overdue_reminders (reminder_date);

ALTER TABLE public.event_overdue_reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.event_overdue_reminders FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_overdue_reminders TO service_role;

NOTIFY pgrst, 'reload schema';

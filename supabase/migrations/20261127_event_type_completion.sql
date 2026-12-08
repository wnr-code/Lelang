-- Klasifikasi kegiatan dan konfirmasi selesai untuk proyek pembangunan.
-- Kegiatan lama masuk kategori netral "lainnya".
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS event_type text NOT NULL DEFAULT 'lainnya'
  CHECK (event_type IN ('pengajian','sosial','pembangunan','gotong_royong','lainnya'));

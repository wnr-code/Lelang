-- Notifikasi aktivitas lelang: peran perangkat + riwayat pengiriman.
--
-- Dispatcher (src/lib/notify.ts) menentukan sasaran berdasarkan peran perangkat:
--   Anggota ikut lelang  -> panitia + anggota
--   Pengajuan item baru  -> panitia saja
--   Item disetujui       -> panitia + anggota
--   Item terpenuhi       -> panitia + anggota
--
-- Tidak mengubah data yang ada: hanya menambah kolom berperan bawaan 'anggota'
-- dan satu tabel riwayat. Langganan lama tetap jalan sebagai anggota.

-- 1) Peran perangkat. Diisi SERVER dari sesi panitia saat berlangganan,
--    bukan dari klaim browser.
alter table public.push_subscriptions
  add column if not exists role text not null default 'anggota';

alter table public.push_subscriptions drop constraint if exists push_subscriptions_role_check;
alter table public.push_subscriptions add constraint push_subscriptions_role_check
  check (role in ('anggota', 'panitia'));

create index if not exists idx_push_subscriptions_role on public.push_subscriptions (role);

-- 2) Riwayat pengiriman: bukti notifikasi terkirim, dibaca panitia.
create table if not exists public.notify_log (
  id bigint generated always as identity primary key,
  kind text not null,
  tag text not null default '',
  title text not null default '',
  body text not null default '',
  panitia integer not null default 0,
  anggota integer not null default 0,
  sent integer not null default 0,
  failed integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_notify_log_created on public.notify_log (id desc);
-- Penanda kabar yang sudah terkirim, agar tidak dikirim dua kali.
create index if not exists idx_notify_log_tag on public.notify_log (tag) where sent > 0;

-- Hanya server (service_role) yang boleh membaca/menulis: riwayat memuat nama
-- anggota dan judul notifikasi internal panitia.
alter table public.notify_log enable row level security;
revoke all on public.notify_log from public, anon, authenticated;
grant select, insert on public.notify_log to service_role;

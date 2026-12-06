-- ============================================================
-- Lelang Kebaikan Cigatas — Skema Supabase (PostgreSQL)
-- Jalankan via Supabase SQL Editor atau connector migration.
-- Aplikasi memakai service-role key di server (bypass RLS).
-- ============================================================

create table if not exists public.events (
  id bigint generated always as identity primary key,
  slug text not null unique,
  title text not null,
  description text not null default '',
  event_date date,
  event_time text,
  location text not null default '',
  status text not null default 'draft' check (status in ('draft','active','completed','archived')),
  cover_image text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.items (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events(id) on delete cascade,
  kind text not null default 'barang' check (kind in ('barang','tenaga')),
  category text not null default 'barang' check (category in ('sembako','barang','tenaga','lainnya')),
  name text not null,
  target_qty double precision,
  target_label text not null,
  unit text not null default '',
  note text not null default '',
  sort_order integer not null default 0,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events(id) on delete cascade,
  item_id bigint not null references public.items(id) on delete cascade,
  nickname text not null,
  qty double precision,
  qty_label text not null default '',
  unit text not null default '',
  availability text not null default '',
  message text not null default '',
  contact text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','needs_confirmation','rejected','done')),
  track_code text not null unique,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decision_note text not null default ''
);

create table if not exists public.fulfillments (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.items(id) on delete cascade,
  submission_id bigint references public.submissions(id) on delete set null,
  person_name text not null,
  qty double precision,
  qty_label text not null default '',
  is_pic boolean not null default false,
  received boolean not null default false,
  received_at timestamptz,
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.surplus (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events(id) on delete cascade,
  item_id bigint references public.items(id) on delete set null,
  item_name text not null,
  qty double precision,
  qty_label text not null default '',
  condition text not null default 'sisa' check (condition in ('sisa','berlebih')),
  decision text not null default 'disimpan' check (decision in ('disimpan','kegiatan_berikutnya','ditukar','dijual','disalurkan','didonasikan','lainnya')),
  decision_note text not null default '',
  pic_name text not null default '',
  outcome text not null default '',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.photos (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events(id) on delete cascade,
  file_path text not null,
  caption text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_items_event on public.items(event_id);
create index if not exists idx_submissions_event on public.submissions(event_id);
create index if not exists idx_submissions_item on public.submissions(item_id);
create index if not exists idx_fulfillments_item on public.fulfillments(item_id);
create index if not exists idx_surplus_event on public.surplus(event_id);
create index if not exists idx_photos_event on public.photos(event_id);

-- ------------------------------------------------------------
-- Row Level Security: aplikasi mengakses via service-role key
-- di server (bypass RLS). Kebijakan baca publik disiapkan untuk
-- data yang memang ditampilkan ke anggota (tanpa login).
-- ------------------------------------------------------------
alter table public.events enable row level security;
alter table public.items enable row level security;
alter table public.submissions enable row level security;
alter table public.fulfillments enable row level security;
alter table public.surplus enable row level security;
alter table public.photos enable row level security;

-- Baca publik untuk data papan kegiatan (anon key bila dipakai di klien).
drop policy if exists "public read active events" on public.events;
create policy "public read active events" on public.events
  for select using (status in ('active','completed','archived'));

drop policy if exists "public read items" on public.items;
create policy "public read items" on public.items for select using (true);

drop policy if exists "public read photos" on public.photos;
create policy "public read photos" on public.photos for select using (true);

drop policy if exists "public read surplus" on public.surplus;
create policy "public read surplus" on public.surplus for select using (true);

-- submissions & fulfillments memuat data pribadi (kontak) → hanya service-role.
-- (Tidak ada policy select untuk anon; service-role melewati RLS.)

-- ------------------------------------------------------------
-- Fase 3: push notification, RSVP Hadir/Tidak, pengingat, pengaturan.
-- Hanya service-role (server) yang boleh akses; RLS aktif tanpa policy anon.
-- ------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  nickname text not null default '',
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create table if not exists public.event_rsvps (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events(id) on delete cascade,
  endpoint text not null default '',
  nickname text not null default '',
  answer text not null check (answer in ('hadir','tidak')),
  created_at timestamptz not null default now(),
  unique (event_id, endpoint)
);
create table if not exists public.push_reminders (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events(id) on delete cascade,
  endpoint text not null,
  sent_at timestamptz not null default now(),
  unique (event_id, endpoint)
);
create table if not exists public.app_settings (
  key text primary key,
  value text not null
);
-- Informasi/pengumuman publik (dikelola di halaman khusus /panitia/informasi,
-- terpisah dari CRUD lelang). Tampil di beranda & halaman Informasi publik.
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  title text not null default '',
  body text not null,
  image_path text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.event_rsvps enable row level security;
alter table public.push_reminders enable row level security;
alter table public.app_settings enable row level security;

-- ------------------------------------------------------------
-- Fase 4: usulan item baru, riwayat status, proteksi spam (rate limit).
-- Terpisah dari submissions (pengajuan infaq) & fulfillments (penerimaan).
-- ------------------------------------------------------------
create table if not exists public.item_proposals (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events(id) on delete cascade,
  name text not null,
  qty double precision,
  qty_label text not null default '',
  unit text not null default '',
  category text not null default 'barang' check (category in ('sembako','barang','tenaga','lainnya')),
  nickname text not null,
  contact text not null default '',
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  track_code text not null unique,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decision_note text not null default '',
  approved_item_id bigint references public.items(id) on delete set null
);
create table if not exists public.status_logs (
  id bigint generated always as identity primary key,
  entity_type text not null check (entity_type in ('submission','proposal')),
  entity_id bigint not null,
  status text not null,
  note text not null default '',
  actor text not null default 'sistem' check (actor in ('anggota','panitia','sistem')),
  created_at timestamptz not null default now()
);
create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count integer not null default 0
);
alter table public.item_proposals enable row level security;
alter table public.status_logs enable row level security;
alter table public.rate_limits enable row level security;

-- ------------------------------------------------------------
-- Infaq Dana manual (2026-12-06) — terpisah dari lelang barang/tenaga.
-- Nominal & nama pengirim hanya untuk panitia; publik lewat server hanya
-- membaca nama tampilan tanpa amount.
-- ------------------------------------------------------------
create table if not exists public.cash_donations (
  id bigint generated always as identity primary key,
  event_id bigint references public.events(id) on delete set null,
  donor_name text not null,
  public_name text not null default '',
  show_public boolean not null default true,
  amount bigint not null check (amount > 0),
  donated_on date not null,
  bank text not null default 'BCA',
  reference text not null default '',
  purpose text not null default '',
  note text not null default '',
  status text not null default 'verified' check (status in ('verified', 'void')),
  void_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_cash_donations_event on public.cash_donations (event_id);
create index if not exists idx_cash_donations_public
  on public.cash_donations (status, show_public, donated_on desc);
alter table public.cash_donations enable row level security;
revoke all on public.cash_donations from public, anon, authenticated;
grant select, insert, update on public.cash_donations to service_role;

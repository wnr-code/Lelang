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
  event_type text not null default 'lainnya' check (event_type in ('pengajian','sosial','pembangunan','gotong_royong','lainnya')),
  event_date date,
  event_time text,
  end_date date,
  auto_thanks boolean not null default true,
  location text not null default '',
  status text not null default 'draft' check (status in ('draft','active','completed','archived','cancelled')),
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
  public_name text not null default '',
  show_public boolean not null default true,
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
  public_name text not null default '',
  show_public boolean not null default true,
  cash_allocation_id bigint,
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
create table if not exists public.event_overdue_reminders (
  event_id bigint not null references public.events(id) on delete cascade,
  endpoint text not null,
  reminder_date date not null,
  status text not null default 'sending' check (status in ('sending','sent','failed','gone')),
  attempted_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text not null default '',
  primary key (event_id, endpoint, reminder_date)
);
comment on column public.event_overdue_reminders.reminder_date is 'Tanggal kalender WIB yang menjadi kunci deduplikasi pengingat harian.';
create index if not exists idx_event_overdue_reminders_date
  on public.event_overdue_reminders (reminder_date);
create table if not exists public.event_thank_jobs (
  event_id bigint primary key references public.events(id) on delete cascade,
  scheduled_for timestamptz,
  status text not null default 'pending' check (status in ('pending','sent','disabled')),
  attempts integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  last_attempt_at timestamptz,
  completed_at timestamptz,
  last_error text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.event_thank_deliveries (
  event_id bigint not null references public.events(id) on delete cascade,
  endpoint text not null,
  status text not null default 'pending' check (status in ('pending','sending','sent','gone')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_attempt_at timestamptz,
  lease_until timestamptz,
  sent_at timestamptz,
  last_error text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, endpoint)
);
create index if not exists idx_event_thank_deliveries_retry
  on public.event_thank_deliveries (event_id, status, next_attempt_at);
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
alter table public.event_overdue_reminders enable row level security;
alter table public.event_thank_jobs enable row level security;
alter table public.event_thank_deliveries enable row level security;
revoke all on table public.event_overdue_reminders, public.event_thank_jobs, public.event_thank_deliveries from public, anon, authenticated;
grant select, insert, update, delete on table public.event_overdue_reminders, public.event_thank_jobs, public.event_thank_deliveries to service_role;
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
create table if not exists public.online_visitors (
  visitor_id uuid primary key,
  last_seen timestamptz not null default now()
);
create index if not exists idx_online_visitors_last_seen on public.online_visitors (last_seen);
alter table public.online_visitors enable row level security;
revoke all on public.online_visitors from public, anon, authenticated;
grant select, insert, update, delete on public.online_visitors to service_role;
create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_ms bigint
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_allowed boolean;
begin
  if p_key is null or btrim(p_key) = '' or p_limit is null or p_limit < 1
     or p_window_ms is null or p_window_ms < 1 then
    return false;
  end if;

  insert into public.rate_limits as rl (key, window_start, count)
  values (p_key, v_now, 1)
  on conflict (key) do update
  set window_start = case
        when rl.window_start < v_now - (p_window_ms * interval '1 millisecond') then v_now
        else rl.window_start
      end,
      count = case
        when rl.window_start < v_now - (p_window_ms * interval '1 millisecond') then 1
        else rl.count + 1
      end
  where rl.window_start < v_now - (p_window_ms * interval '1 millisecond')
     or rl.count < p_limit
  returning true into v_allowed;

  return coalesce(v_allowed, false);
end;
$$;
revoke all on function public.consume_rate_limit(text, integer, bigint) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, bigint) to service_role;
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
  event_id bigint references public.events(id) on delete restrict,
  donor_name text not null,
  public_name text not null default '',
  show_public boolean not null default true,
  amount bigint not null check (amount > 0),
  donated_on date not null,
  payment_method text not null default 'transfer' check (payment_method in ('cash', 'transfer')),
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

-- Penggunaan/alokasi dana (uang keluar) — terpisah dari penerimaan.
create table if not exists public.cash_allocations (
  id bigint generated always as identity primary key,
  event_id bigint references public.events(id) on delete restrict,
  amount bigint not null check (amount > 0),
  allocated_on date not null,
  spent_on date,
  purpose text not null default '',
  recipient text not null default '',
  note text not null default '',
  status text not null default 'allocated' check (status in ('allocated','spent','void')),
  void_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_cash_allocations_event on public.cash_allocations(event_id);
create index if not exists idx_cash_allocations_status
  on public.cash_allocations(status, allocated_on desc);
create index if not exists idx_fulfillments_cash_allocation
  on public.fulfillments(cash_allocation_id);
alter table public.cash_allocations enable row level security;
revoke all on public.cash_allocations from public, anon, authenticated;
grant select, insert, update on public.cash_allocations to service_role;

-- Tautan penerimaan barang hasil pembelian ke buku penggunaan dana.
alter table public.fulfillments
  drop constraint if exists fulfillments_cash_allocation_id_fkey;
alter table public.fulfillments
  add constraint fulfillments_cash_allocation_id_fkey
  foreign key (cash_allocation_id) references public.cash_allocations(id) on delete set null;

-- Penjaga silang-tabel: alokasi dan barang harus berada pada kegiatan yang sama.
create or replace function public.fulfillments_check_cash_allocation() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_alloc_event bigint;
  v_alloc_status text;
  v_item_event bigint;
begin
  if new.cash_allocation_id is null then
    return new;
  end if;
  select a.event_id, a.status into v_alloc_event, v_alloc_status
  from public.cash_allocations a where a.id = new.cash_allocation_id;
  if not found then
    raise exception 'Alokasi dana tidak ditemukan.';
  end if;
  select i.event_id into v_item_event from public.items i where i.id = new.item_id;
  if v_item_event is distinct from v_alloc_event or v_alloc_status <> 'spent' then
    raise exception 'Alokasi harus sudah digunakan dan berasal dari kegiatan yang sama.';
  end if;
  return new;
end $$;

drop trigger if exists trg_fulfillments_check_cash_allocation on public.fulfillments;
create trigger trg_fulfillments_check_cash_allocation
  before insert or update of item_id, cash_allocation_id on public.fulfillments
  for each row execute function public.fulfillments_check_cash_allocation();

create or replace function public.fulfillments_guard_linked_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.cash_allocation_id is not null then
    raise exception 'Penerimaan barang tertaut ke Infaq Dana; lepas tautan dengan alasan sebelum menghapus catatan atau kebutuhan.';
  end if;
  return old;
end $$;

drop trigger if exists trg_fulfillments_linked_no_delete on public.fulfillments;
create trigger trg_fulfillments_linked_no_delete
  before delete on public.fulfillments
  for each row execute function public.fulfillments_guard_linked_delete();

create or replace function public.cash_allocations_lock_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.event_id is distinct from old.event_id then
    raise exception 'Cakupan penggunaan tidak dipindah manual. Batalkan lalu buat catatan baru; infaq umum ke acara melalui realokasi resmi.';
  end if;
  return new;
end $$;

drop trigger if exists trg_cash_allocations_lock_event on public.cash_allocations;
create trigger trg_cash_allocations_lock_event
  before update of event_id on public.cash_allocations
  for each row execute function public.cash_allocations_lock_event();

create or replace function public.cash_allocations_lock_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'spent'
     and exists (select 1 from public.fulfillments f where f.cash_allocation_id = old.id) then
    raise exception 'Alokasi bertautan penerimaan barang harus tetap sudah digunakan. Lepas tautan lebih dulu.';
  end if;
  return new;
end $$;

drop trigger if exists trg_cash_allocations_lock_status on public.cash_allocations;
create trigger trg_cash_allocations_lock_status
  before update of status on public.cash_allocations
  for each row execute function public.cash_allocations_lock_status();

create or replace function public.cash_donations_lock_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.event_id is distinct from old.event_id then
    raise exception 'Cakupan donasi tidak dipindah manual. Batalkan lalu buat catatan baru; gunakan realokasi untuk infaq umum.';
  end if;
  return new;
end $$;

drop trigger if exists trg_cash_donations_lock_event on public.cash_donations;
create trigger trg_cash_donations_lock_event
  before update of event_id on public.cash_donations
  for each row execute function public.cash_donations_lock_event();

create or replace function public.cash_donations_prevent_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Catatan infaq tidak dihapus. Batalkan dengan alasan agar jejak tetap ada.';
end $$;

drop trigger if exists trg_cash_donations_prevent_delete on public.cash_donations;
create trigger trg_cash_donations_prevent_delete
  before delete on public.cash_donations
  for each row execute function public.cash_donations_prevent_delete();

create or replace function public.cash_allocations_prevent_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Catatan penggunaan tidak dihapus. Batalkan dengan alasan agar jejak tetap ada.';
end $$;

drop trigger if exists trg_cash_allocations_prevent_delete on public.cash_allocations;
create trigger trg_cash_allocations_prevent_delete
  before delete on public.cash_allocations
  for each row execute function public.cash_allocations_prevent_delete();

-- ------------------------------------------------------------
-- Realokasi resmi Infaq umum <-> satu acara (2026-12-06).
-- Bukan donasi baru dan bukan pengeluaran; hanya perpindahan daya guna.
-- ------------------------------------------------------------
create table if not exists public.cash_reallocations (
  id bigint generated always as identity primary key,
  from_event_id bigint references public.events(id) on delete restrict,
  to_event_id bigint references public.events(id) on delete restrict,
  amount bigint not null check (amount > 0),
  reallocated_on date not null,
  reason text not null default '',
  recorded_by text not null default '',
  approved_by text not null default '',
  status text not null default 'posted' check (status in ('posted', 'void')),
  void_reason text not null default '',
  voided_by text not null default '',
  voided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cash_reallocations_scope_check check (
    (from_event_id is null and to_event_id is not null)
    or (from_event_id is not null and to_event_id is null)
  )
);
create index if not exists idx_cash_reallocations_from
  on public.cash_reallocations(from_event_id, reallocated_on desc);
create index if not exists idx_cash_reallocations_to
  on public.cash_reallocations(to_event_id, reallocated_on desc);
create index if not exists idx_cash_reallocations_status
  on public.cash_reallocations(status, reallocated_on desc);
alter table public.cash_reallocations enable row level security;
revoke all on public.cash_reallocations from public, anon, authenticated;
grant select, insert, update on public.cash_reallocations to service_role;

create or replace function public.cash_reallocations_prevent_edit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Realokasi tidak diedit. Batalkan lalu buat catatan baru.';
end $$;
drop trigger if exists trg_cash_reallocations_prevent_edit on public.cash_reallocations;
create trigger trg_cash_reallocations_prevent_edit
  before update of from_event_id, to_event_id, amount, reallocated_on, reason, recorded_by, approved_by
  on public.cash_reallocations
  for each row execute function public.cash_reallocations_prevent_edit();

create or replace function public.cash_reallocations_prevent_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Realokasi tidak dihapus. Batalkan dengan alasan agar jejak tetap ada.';
end $$;
drop trigger if exists trg_cash_reallocations_prevent_delete on public.cash_reallocations;
create trigger trg_cash_reallocations_prevent_delete
  before delete on public.cash_reallocations
  for each row execute function public.cash_reallocations_prevent_delete();

-- Batas pengembalian bantuan umum dan jejak audit pembatalan.
create or replace function public.cash_reallocations_guard_balance() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_income bigint := 0;
  v_usage bigint := 0;
  v_net_support bigint := 0;
begin
  if new.status <> 'posted' then
    return new;
  end if;
  perform pg_advisory_xact_lock(918273645);
  if new.from_event_id is null then
    select coalesce(sum(amount), 0) into v_income
    from public.cash_donations
    where event_id is null and status = 'verified';
    select coalesce(sum(case when to_event_id is null then amount else -amount end), 0)
    into v_net_support
    from public.cash_reallocations
    where status = 'posted' and (from_event_id is null or to_event_id is null);
    select coalesce(sum(amount), 0) into v_usage
    from public.cash_allocations
    where event_id is null and status in ('allocated', 'spent');
    if new.amount > v_income + v_net_support - v_usage then
      raise exception 'Dana Infaq umum yang belum dialokasikan tidak cukup untuk realokasi ini.';
    end if;
  elsif new.to_event_id is null then
    select coalesce(sum(case when from_event_id is null then amount else -amount end), 0)
    into v_net_support
    from public.cash_reallocations
    where status = 'posted'
      and (from_event_id = new.from_event_id or to_event_id = new.from_event_id);
    select coalesce(sum(amount), 0) into v_usage
    from public.cash_allocations
    where event_id = new.from_event_id and status in ('allocated', 'spent');
    if new.amount > greatest(0, v_net_support - v_usage) then
      raise exception 'Hanya bantuan Infaq umum yang belum terpakai yang dapat dikembalikan; donasi khusus acara tidak ikut pindah.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_cash_reallocations_guard_balance on public.cash_reallocations;
create trigger trg_cash_reallocations_guard_balance
  before insert on public.cash_reallocations
  for each row execute function public.cash_reallocations_guard_balance();

create or replace function public.cash_reallocations_prevent_repost() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Realokasi yang dibatalkan tidak diaktifkan kembali. Buat catatan baru.';
end $$;
drop trigger if exists trg_cash_reallocations_prevent_repost on public.cash_reallocations;
create trigger trg_cash_reallocations_prevent_repost
  before update of status on public.cash_reallocations
  for each row when (old.status = 'void' and new.status = 'posted')
  execute function public.cash_reallocations_prevent_repost();

comment on column public.cash_donations.void_reason is
  'Riwayat alasan pembatalan; tetap dipertahankan saat catatan diaktifkan kembali.';
comment on column public.cash_allocations.void_reason is
  'Riwayat alasan pembatalan; tetap dipertahankan saat catatan diaktifkan kembali.';

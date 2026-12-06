-- Rekap Bendahara + penguatan multi-acara + pilihan nama publik.
--
-- Tiga hal dipisah tegas:
--   * cash_donations   = uang masuk (transfer yang sudah cocok di rekening)
--   * cash_allocations = uang disisihkan / digunakan (bukan penerimaan baru)
--   * fulfillments     = barang/tenaga yang benar-benar diterima
--
-- Barang hasil pembelian Infaq Dana hanya ditautkan lewat cash_allocation_id.
-- Nominal tidak pernah disalin ke fulfillments dan tidak mengubah progres
-- kebutuhan kecuali panitia memang menandai barangnya sudah diterima.

-- 1) Pilihan nama publik untuk pengajuan & catatan pemenuhan.
alter table public.submissions
  add column if not exists public_name text not null default '',
  add column if not exists show_public boolean not null default true;

alter table public.fulfillments
  add column if not exists public_name text not null default '',
  add column if not exists show_public boolean not null default true;

update public.submissions
set public_name = nickname
where show_public = true and public_name = '';

update public.fulfillments
set public_name = person_name
where show_public = true and public_name = '';

-- 2) Buku penggunaan/alokasi uang. Tidak ada relasi ke submissions.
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

-- 3) Tautan penerimaan barang ke alokasi (metadata saja, tanpa nominal).
alter table public.fulfillments
  add column if not exists cash_allocation_id bigint
    references public.cash_allocations(id) on delete set null;

create index if not exists idx_fulfillments_cash_allocation
  on public.fulfillments(cash_allocation_id);

-- 4) Salinan pilihan nama dari pengajuan ke pemenuhan. RPC lama tetap aman
-- karena trigger mengisi kolom baru saat baris dibuat.
create or replace function public.fulfillments_copy_public_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.submission_id is not null then
    select s.public_name, s.show_public into new.public_name, new.show_public
    from public.submissions s where s.id = new.submission_id;
    if not found then
      new.public_name := coalesce(new.public_name, '');
      new.show_public := coalesce(new.show_public, true);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_fulfillments_copy_public_name on public.fulfillments;
create trigger trg_fulfillments_copy_public_name
  before insert on public.fulfillments
  for each row execute function public.fulfillments_copy_public_name();

create or replace function public.submissions_sync_public_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.fulfillments
  set public_name = new.public_name, show_public = new.show_public
  where submission_id = new.id;
  return new;
end $$;

drop trigger if exists trg_submissions_sync_public_name on public.submissions;
create trigger trg_submissions_sync_public_name
  after update of public_name, show_public on public.submissions
  for each row execute function public.submissions_sync_public_name();

-- 5) Catatan uang tidak boleh berpindah diam-diam menjadi infaq umum ketika
-- kegiatan dihapus. Arsipkan kegiatan; koreksi isi dengan pembatalan beralasan.
alter table public.cash_donations
  drop constraint if exists cash_donations_event_id_fkey;
alter table public.cash_donations
  add constraint cash_donations_event_id_fkey
  foreign key (event_id) references public.events(id) on delete restrict;

alter table public.cash_allocations
  drop constraint if exists cash_allocations_event_id_fkey;
alter table public.cash_allocations
  add constraint cash_allocations_event_id_fkey
  foreign key (event_id) references public.events(id) on delete restrict;

-- 6) RLS: semua buku uang hanya untuk service role (server panitia).
alter table public.cash_allocations enable row level security;
revoke all on public.cash_allocations from public, anon, authenticated;
grant select, insert, update on public.cash_allocations to service_role;

notify pgrst, 'reload schema';

-- 7) Penjaga silang-tabel: barang hasil pembelian hanya boleh ditautkan ke
-- alokasi yang sudah digunakan pada kegiatan yang sama. Mencegah satu acara
-- memakai uang acara lain walau ada penulisan langsung ke database.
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

-- Cakupan donasi dan buku uang tidak dihapus/dipindah tanpa jejak.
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

notify pgrst, 'reload schema';

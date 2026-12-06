-- Penguat akhir pembukuan Infaq Dana multi-acara.
--
-- 1) Realokasi resmi wajib punya pencatat dan penyetuju.
-- 2) Cakupan donasi/penggunaan tidak dipindah dengan mengubah event_id.
-- 3) Penerimaan barang hanya boleh bertaut ke alokasi `spent`.
-- 4) Catatan uang tidak dihapus; koreksi memakai `void` + alasan.
--
-- Migrasi ini idempoten dan melengkapi dua migrasi Infaq Dana sebelumnya.

alter table public.cash_reallocations
  add column if not exists approved_by text not null default '';

-- Cakupan tidak boleh berpindah tanpa jejak. Kesalahan cakupan dibatalkan
-- lalu dicatat ulang; infaq umum ke acara memakai realokasi resmi.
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

-- Kolom penyetuju ikut terkunci seperti isi realokasi lainnya.
drop trigger if exists trg_cash_reallocations_prevent_edit on public.cash_reallocations;
create trigger trg_cash_reallocations_prevent_edit
  before update of from_event_id, to_event_id, amount, reallocated_on, reason, recorded_by, approved_by
  on public.cash_reallocations
  for each row execute function public.cash_reallocations_prevent_edit();

notify pgrst, 'reload schema';

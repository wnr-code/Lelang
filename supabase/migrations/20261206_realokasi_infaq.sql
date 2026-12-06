-- Realokasi resmi Infaq umum <-> satu acara.
--
-- Realokasi BUKAN donasi baru dan BUKAN pengeluaran. Ia hanya memindahkan
-- daya guna saldo agar penggunaan infaq umum untuk acara tetap punya jejak.
-- Acara ke acara sengaja tidak diizinkan: salah satu sisi wajib infaq umum.
-- Baris tidak diedit/dihapus; koreksi memakai status void + alasan + pelaku.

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

notify pgrst, 'reload schema';

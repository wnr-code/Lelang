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
    where status = 'posted'
      and (from_event_id is null or to_event_id is null);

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

notify pgrst, 'reload schema';
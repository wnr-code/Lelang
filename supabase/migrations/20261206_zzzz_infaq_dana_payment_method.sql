-- Pisahkan penerimaan tunai langsung dan transfer pada buku Infaq Dana.
-- Baris lama tetap dianggap transfer karena sebelum kolom ini seluruh form
-- hanya mencatat transfer yang dicocokkan dengan mutasi rekening.
alter table public.cash_donations
  add column if not exists payment_method text not null default 'transfer';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'cash_donations_payment_method_check'
      and conrelid = 'public.cash_donations'::regclass
  ) then
    alter table public.cash_donations
      add constraint cash_donations_payment_method_check
      check (payment_method in ('cash', 'transfer'));
  end if;
end;
$$;

comment on column public.cash_donations.payment_method is
  'Cara penerimaan Infaq Dana: cash (tunai langsung) atau transfer bank.';

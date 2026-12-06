-- Infaq Dana manual — jalur penerimaan uang yang TERPISAH dari lelang
-- barang/tenaga. Tidak mengubah submissions, fulfillments, progres, maupun
-- statistik publik yang sudah ada.
--
-- Nominal dan nama pengirim hanya untuk panitia (service_role). Halaman publik
-- membaca nama tampilan yang diizinkan melalui server, tanpa kolom amount.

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

-- RLS tanpa policy anon: aplikasi publik pun membaca lewat server service-role
-- dengan kolom aman saja. Jadi nominal tidak pernah terbuka ke anon key.
alter table public.cash_donations enable row level security;
revoke all on public.cash_donations from public, anon, authenticated;
grant select, insert, update on public.cash_donations to service_role;

notify pgrst, 'reload schema';
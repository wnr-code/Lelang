-- Notifikasi aktivitas lelang: peran perangkat + riwayat pengiriman.
alter table public.push_subscriptions
  add column if not exists role text not null default 'anggota';

alter table public.push_subscriptions drop constraint if exists push_subscriptions_role_check;
alter table public.push_subscriptions add constraint push_subscriptions_role_check
  check (role in ('anggota', 'panitia'));

create index if not exists idx_push_subscriptions_role on public.push_subscriptions (role);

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
create index if not exists idx_notify_log_tag on public.notify_log (tag) where sent > 0;

alter table public.notify_log enable row level security;
revoke all on public.notify_log from public, anon, authenticated;
grant select, insert on public.notify_log to service_role;

notify pgrst, 'reload schema';
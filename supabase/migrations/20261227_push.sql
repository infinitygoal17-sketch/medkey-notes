-- MedKey: browser notifications (web push).
-- Additive only: two new tables, nothing existing is touched. Safe to run twice.
-- Server-only like the exam tables: RLS on with no policies and no grants to anon or
-- authenticated. /api/push reads and writes them with the service role.
-- Rollback: drop table public.push_log; drop table public.push_subs;

create table if not exists public.push_subs (
  endpoint   text primary key,               -- the browser's push address, unique per device
  p256dh     text not null,
  auth       text not null,
  lang       text not null default 'ar' check (lang in ('ar', 'en')),
  year       smallint check (year between 1 and 5),   -- null: every year
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.push_log (
  id         bigint generated always as identity primary key,
  kind       text not null,                  -- open | soon | manual
  ref        text,                           -- exam slug for open/soon
  ref_at     timestamptz,                    -- that exam's opens_at, so a moved exam can be announced again
  title      text not null,
  sent       integer not null default 0,
  failed     integer not null default 0,
  created_at timestamptz not null default now()
);
-- An exam's automatic "starts soon" and "open now" go out once per opening time.
create unique index if not exists push_log_once on public.push_log (kind, ref, ref_at) where kind in ('open', 'soon');

alter table public.push_subs enable row level security;
alter table public.push_log enable row level security;
revoke all on public.push_subs, public.push_log from anon, authenticated;
grant select, insert, update, delete on public.push_subs, public.push_log to service_role;

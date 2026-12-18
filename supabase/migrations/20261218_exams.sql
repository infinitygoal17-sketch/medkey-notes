-- MedKey: online exams.
-- Additive only: two new tables, nothing existing is touched. Safe to run twice.
-- Both tables are server-only: RLS on with no policies, and no grants to anon or
-- authenticated, so the public key cannot read questions, answers or attempts.
-- /api/exam reads and writes them with the service role.

create table if not exists public.exams (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  title        text not null,
  subtitle     text not null default '',
  duration_min integer not null default 120 check (duration_min between 5 and 600),
  opens_at     timestamptz,             -- null: open as soon as published
  closes_at    timestamptz,             -- null: no shared closing time (each student still gets duration_min)
  published    boolean not null default false,
  settings     jsonb not null default '{}'::jsonb,   -- { "pick": { "mcq": 20 }, "hide_score": false }
  questions    jsonb not null default '[]'::jsonb,   -- answer key included; never sent to students
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.exam_attempts (
  id           uuid primary key default gen_random_uuid(),
  exam_id      uuid not null references public.exams(id) on delete cascade,
  user_id      uuid not null,
  email        text not null,
  name         text not null,
  page_key     text not null,
  status       text not null default 'active' check (status in ('active', 'submitted')),
  started_at   timestamptz not null default now(),
  deadline     timestamptz not null,
  saved_at     timestamptz,
  submitted_at timestamptz,
  end_reason   text,                    -- submit | left | timeout | reload | fullscreen | screenshot
  qids         jsonb not null default '[]'::jsonb,
  answers      jsonb not null default '{}'::jsonb,
  overrides    jsonb not null default '{}'::jsonb,
  score        numeric,
  max_score    numeric,
  detail       jsonb,
  ua           text,
  unique (exam_id, user_id)
);
create index if not exists exam_attempts_exam_idx on public.exam_attempts (exam_id, started_at);

alter table public.exams enable row level security;
alter table public.exam_attempts enable row level security;
revoke all on public.exams, public.exam_attempts from anon, authenticated;
grant select, insert, update, delete on public.exams, public.exam_attempts to service_role;

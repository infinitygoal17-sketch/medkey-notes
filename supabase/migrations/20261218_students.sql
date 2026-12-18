-- Student profiles for the exam block, and a year on each exam.
create table if not exists public.students (
  user_id    uuid primary key,
  email      text not null,
  name       text not null,
  year       int check (year between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.students enable row level security;
revoke all on public.students from anon, authenticated;
grant select, insert, update, delete on public.students to service_role;

alter table public.exams add column if not exists year int check (year between 1 and 5);
alter table public.students add column if not exists college text;

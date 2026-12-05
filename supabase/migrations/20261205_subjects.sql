-- MedKey: subjects inside modules, each subject with its own additions.
-- Additive only. Nothing existing is altered, dropped or rewritten. Safe to run twice.
-- Policies copy the existing pattern: modules (public read, is_owner() writes) and additions (is_owner() writes).

create table if not exists public.subjects (
  id          uuid primary key default gen_random_uuid(),
  year        integer not null check (year >= 1 and year <= 5),
  module      text    not null,      -- modules.slug, same convention as files.module and additions.module
  name        text    not null,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (year, module, name)
);
create index if not exists subjects_year_module_idx on public.subjects (year, module, position);

-- New nullable column. Existing additions keep subject_id = null and show as "General additions".
alter table public.additions
  add column if not exists subject_id uuid references public.subjects(id) on delete restrict;
create index if not exists additions_subject_idx on public.additions (subject_id);

alter table public.subjects enable row level security;

drop policy if exists sub_read on public.subjects;
create policy sub_read on public.subjects for select to anon, authenticated using (true);
drop policy if exists sub_ins on public.subjects;
create policy sub_ins on public.subjects for insert to authenticated with check (is_owner());
drop policy if exists sub_upd on public.subjects;
create policy sub_upd on public.subjects for update to authenticated using (is_owner()) with check (is_owner());
drop policy if exists sub_del on public.subjects;
create policy sub_del on public.subjects for delete to authenticated using (is_owner());

grant select on public.subjects to anon, authenticated;
grant insert, update, delete on public.subjects to authenticated;

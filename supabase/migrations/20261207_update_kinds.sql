-- MedKey: an addition now says WHAT it is, not just that it exists.
-- Four kinds: questions (تعديل أسئلة), correction (تصحيح جزء), removed (جزء ملغي), new (إضافات مش موجودة).
-- Additive only. Existing rows keep their meaning: they were extra material, so they land on 'new'.
-- Safe to run twice.

alter table public.additions
  add column if not exists kind   text  not null default 'new',
  add column if not exists reason text  not null default '',
  add column if not exists items  jsonb not null default '[]'::jsonb;

-- items: [{ "q": "س 12", "t": "the correction", "r": "why it was corrected" }]
-- A question correction carries its own reason, so the reason travels with the question.

alter table public.additions drop constraint if exists additions_kind_chk;
alter table public.additions
  add constraint additions_kind_chk check (kind in ('questions', 'correction', 'removed', 'new'));

create index if not exists additions_kind_idx on public.additions (year, module, kind, position);

comment on column public.additions.kind   is 'questions | correction | removed | new';
comment on column public.additions.reason is 'Why this update exists; shown to students.';
comment on column public.additions.items  is 'Per-question corrections: [{q, t, r}].';

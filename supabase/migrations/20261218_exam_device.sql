-- One account per device for exams: the browser's random id and the request IP.
alter table public.exam_attempts add column if not exists device_id text, add column if not exists ip text;
create index if not exists exam_attempts_exam_device on public.exam_attempts (exam_id, device_id);
alter table public.exam_attempts add column if not exists leaves jsonb not null default '[]'::jsonb;

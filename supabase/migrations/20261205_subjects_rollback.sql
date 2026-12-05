-- Undo for 20261205_subjects.sql. Only run if you want to remove subjects again.
-- Additions that were filed under a subject lose that link (they are not deleted).
alter table public.additions drop column if exists subject_id;
drop table if exists public.subjects;

-- "Ask HR to decide" (the panel, 3 Dec 2026): a leave waiting for HR blocks scheduling that person; the Coordinator can
-- ask HR to decide first. HR's bell and Leaves page put these first; the Coordinator's bell says when HR decided.
-- Written only by the server action (service role), so no new write rules.
alter table public.leaves
  add column coordinator_asked_at timestamptz,
  add column coordinator_asked_by uuid references public.profiles(id) on delete set null,
  add column coordinator_asked_for date; -- the job's first day the Coordinator is trying to fill

-- One-off (applied 3 Dec 2026, Andrew asked): demo jobs from 16–28 Nov were never marked done, so they filled
-- "Needs you → Past days" (and kept the Scheduling dot on). Marks them done with a "finished" history entry by the
-- Coordinator, the same as the new "Mark done" button. 26 jobs.
with closed as (
  update public.jobs set status = 'done', updated_at = now()
  where status in ('planned', 'ongoing') and end_date < public.manila_today() and end_date >= public.manila_today() - 30
  returning id
)
insert into public.job_events (job_id, kind, by_id, reason)
select id, 'finished', (select id from public.profiles where role = 'coordinator' limit 1), 'Demo data clean-up: old job never marked done'
from closed;

-- Check for the night shift rules (migration 20261203003818_night_shift): a day job and a night shift on the same day,
-- each timed in and out. The day job counts for today; the night shift (9 h or more past midnight) counts for
-- TOMORROW, ends tomorrow morning, and booking tomorrow only warns. Changes nothing: it all rolls back.
-- Run the whole file in the Supabase SQL editor (or the SQL tool). It fails with a message naming the broken step.
-- Uses demo technician Juan Dela Cruz and his registered phone. The jobs are made around now: run it any time except
-- 10:30 PM – 1:10 AM (the test jobs' own times would wrap past midnight).
begin;

do $$
declare
  v_juan uuid := (select id from public.profiles where full_name = 'Juan Dela Cruz');
  v_dev text;
  t date := public.manila_today();
  v_now time := (now() at time zone 'Asia/Manila')::time;
  d uuid; n uuid; r jsonb; w public.work_days%rowtype;
begin
  select device_id into v_dev from public.registered_devices where profile_id = v_juan limit 1;
  assert v_dev is not null, '0. Juan has no registered phone';
  perform set_config('request.jwt.claims', json_build_object('sub', v_juan, 'role', 'authenticated')::text, true);
  -- No other jobs or time-ins of Juan's get in the way
  delete from public.job_members where person_id = v_juan and removed_at is null; -- rolled back at the end
  delete from public.work_days where person_id = v_juan and work_date >= t - 1;

  -- 1. The shift helpers
  assert public.shift_is_night('17:00', '02:00'), '1. 5 PM – 2 AM should be a night shift';
  assert not public.shift_is_night('20:00', '01:00'), '1. 8 PM – 1 AM is overtime, not a night shift';
  assert (select duty_date from public.job_shifts(t, t, '17:00', '02:00')) = t + 1, '1. night shift should count for tomorrow';
  assert (select ends from public.job_shifts(t, t, '17:00', '02:00')) = public.manila_at(t + 1, '02:00'), '1. night shift should end tomorrow 2 AM';

  -- A day job that started 30 min ago, and a night shift starting 10 min from now that ends 23 h later (tomorrow)
  insert into public.jobs (client_name, address, site_lat, site_lon, site_radius_m, start_date, end_date, start_time, end_time, work_type, report_to, status)
  values ('TEST day', 'Test street', 14.34, 121.06, 200, t, t, v_now - interval '30 minutes', v_now + interval '3 hours', 'on_site', 'site', 'planned') returning id into d;
  insert into public.jobs (client_name, address, site_lat, site_lon, site_radius_m, start_date, end_date, start_time, end_time, work_type, report_to, status)
  values ('TEST night', 'Test street', 14.34, 121.06, 200, t, t, v_now + interval '10 minutes', v_now + interval '10 minutes' - interval '1 hour', 'on_site', 'site', 'planned') returning id into n;
  insert into public.job_members (job_id, person_id, role) values (d, v_juan, 'lead'), (n, v_juan, 'lead');
  assert public.shift_is_night((select start_time from public.jobs where id = n), (select end_time from public.jobs where id = n)), '2. test night job should be a night shift';

  -- 2. First time-in is the day job, dated today
  r := public.time_in(14.34, 121.06, 5, false, v_dev);
  assert r->>'status' = 'timed_in' and r->>'place_name' = 'TEST day', format('2. first time-in answered %s', r);
  assert (select work_date from public.work_days where id = (r->>'work_day_id')::uuid) = t, '2. day job not dated today';

  -- 3. Time out (dated a minute ahead, since now() doesn't move inside one transaction)
  r := public.time_out(14.34, 121.06, v_dev, now() + interval '1 minute', null, true);
  assert r->>'status' = 'timed_out', format('3. time-out answered %s', r);

  -- 4. Second time-in is the night shift, dated TOMORROW
  r := public.time_in(14.34, 121.06, 5, false, v_dev);
  assert r->>'status' = 'timed_in' and r->>'place_name' = 'TEST night', format('4. night time-in answered %s', r);
  select * into w from public.work_days where id = (r->>'work_day_id')::uuid;
  assert w.work_date = t + 1, '4. night shift not dated tomorrow';

  -- 5. A third time-in has nothing left
  r := public.time_in(14.34, 121.06, 5, false, v_dev);
  assert r->>'status' = 'already', format('5. third time-in answered %s', r);

  -- 6. The night shift ends tomorrow morning, so leaving now is early (goes to HR)
  assert (select ends from public.work_day_shift(w.work_date, n)) > now() + interval '9 hours', '6. night shift should end hours from now';
  r := public.time_out(14.34, 121.06, v_dev, now() + interval '2 minutes', null, null);
  assert r->>'status' = 'timed_out' and (r->>'minutes_early')::int > 500, format('6. night time-out answered %s', r);

  -- 7. Booking Juan tomorrow after the night shift ends only warns (rest day); booking him tonight is blocked (same time)
  assert exists (select 1 from public.job_save_checks(array[v_juan], t + 1, t + 1, v_now, v_now + interval '1 hour', null, null) c where c.kind = 'night_rest' and not c.blocking),
    '7. no rest-day warning for tomorrow';
  assert exists (select 1 from public.job_save_checks(array[v_juan], t, t, v_now + interval '1 hour', v_now + interval '2 hours', null, null) c where c.kind = 'other_job' and c.blocking),
    '7. overlapping the night shift should block';
end $$;

select 'night_shift check passed' as result;
rollback;

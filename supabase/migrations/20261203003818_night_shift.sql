-- Night shift (client rule, 3 Dec 2026): a job may end after midnight (end time at or before its start time = ends the
-- next morning). A full 9-hour duty that crosses midnight (like 5 PM – 2 AM) is a NIGHT SHIFT and counts as the NEXT
-- day's duty: its work day is dated the next day, so that day isn't absent and Sunday/holiday rules apply to it.
-- Shorter evening work past midnight stays overtime on the day it started.

alter table public.jobs drop constraint jobs_times_in_order;
alter table public.jobs add constraint jobs_times_differ check (end_time <> start_time);

-- 9 hours = a normal 8 AM – 5 PM duty with its 1-hour break
create or replace function public.shift_is_night(s time, e time) returns boolean
language sql immutable set search_path = '' as $$
  select e <= s and (e - s) + interval '24 hours' >= interval '9 hours'
$$;

-- One shift per day of a job: when it starts and ends (the next morning if it crosses midnight) and the duty day it counts for
create or replace function public.job_shifts(sd date, ed date, s time, e time)
returns table (shift_date date, duty_date date, starts timestamptz, ends timestamptz)
language sql immutable set search_path = '' as $$
  select d::date,
         d::date + case when public.shift_is_night(s, e) then 1 else 0 end,
         public.manila_at(d::date, s),
         public.manila_at(d::date + case when e <= s then 1 else 0 end, e)
  from generate_series(sd, ed, interval '1 day') d
$$;

-- The shift a work day is counted against: its job's shift for that duty day, else the job's times (or the office
-- day) on that date, as before
create or replace function public.work_day_shift(p_work_date date, p_job_id uuid, out starts timestamptz, out ends timestamptz)
language sql stable set search_path = '' as $$
  select coalesce(sh.starts, public.manila_at(p_work_date, coalesce(j.start_time, public.office_day_start()))),
         coalesce(sh.ends, public.manila_at(p_work_date, coalesce(j.end_time, public.office_day_end())))
  from (select 1) x
  left join public.jobs j on j.id = p_job_id
  left join lateral (
    select js.starts, js.ends from public.job_shifts(j.start_date, j.end_date, j.start_time, j.end_time) js
    where js.duty_date = p_work_date limit 1
  ) sh on true
$$;

create or replace function public.work_hours(p_work_day_id uuid, p_out timestamp with time zone)
 returns numeric language plpgsql stable security definer set search_path to ''
as $function$
declare
  w public.work_days%rowtype;
  v_end timestamptz;
  v_ot numeric;
  v_to timestamptz;
  v_h numeric;
begin
  select * into w from public.work_days where id = p_work_day_id;
  select ends into v_end from public.work_day_shift(w.work_date, w.job_id);
  select coalesce(sum(requested_hours), 0) into v_ot from public.overtime_requests
  where work_day_id = w.id and status = 'approved';
  v_to := least(p_out, v_end + make_interval(mins => (v_ot * 60)::int));
  v_h := greatest(0, extract(epoch from (v_to - w.counted_from)) / 3600);
  if v_h > 5 then v_h := v_h - 1; end if;
  return round(v_h, 1);
end;
$function$;

create or replace function public.time_in(p_lat double precision, p_lon double precision, p_accuracy_m double precision, p_mocked boolean, p_device_id text, p_selfie_path text default null::text, p_reason text default null::text, p_office_duty boolean default false, p_queued_at timestamp with time zone default null::timestamp with time zone)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_today date := public.manila_today();
  v_now timestamptz := now();
  v_at timestamptz;
  v_job public.jobs%rowtype;
  v_job_id uuid;
  v_work_date date;
  v_has_job boolean := false;
  v_start timestamptz;
  v_place text; v_place_name text; v_lat double precision; v_lon double precision; v_radius integer;
  v_dist integer;
  v_inside boolean;
  v_offline_unsure boolean;
  v_received text := '; received ' || to_char(now() at time zone 'Asia/Manila', 'Mon DD, HH12:MI AM');
  v_check text; v_status text; v_reason text;
  v_open public.work_days%rowtype;
  v_id uuid;
  v_late integer;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if public.my_role() not in ('technician', 'helper') then return jsonb_build_object('status', 'not_field_staff'); end if;
  if not public.is_my_phone(p_device_id) then return jsonb_build_object('status', 'other_phone'); end if;

  -- A time-in saved on the phone without signal keeps its own time (within the last 12 hours)
  v_at := v_now;
  if p_queued_at is not null then
    if p_queued_at > v_now + interval '2 minutes' or p_queued_at < v_now - interval '12 hours' then
      return jsonb_build_object('status', 'queued_too_old');
    end if;
    v_at := p_queued_at;
    v_today := (p_queued_at at time zone 'Asia/Manila')::date;
  end if;

  -- The shift to time in for: today's, or a night shift that started yesterday and is still running; the earliest one
  -- whose duty day has no time-in yet. A night shift's duty day is tomorrow, so it can follow today's day job.
  select j.id, sh.duty_date, sh.starts into v_job_id, v_work_date, v_start
  from public.jobs j
  cross join lateral public.job_shifts(j.start_date, j.end_date, j.start_time, j.end_time) sh
  where j.status in ('planned', 'ongoing')
    and exists (select 1 from public.job_members m where m.job_id = j.id and m.person_id = v_uid and m.removed_at is null)
    and (sh.shift_date = v_today or (sh.shift_date = v_today - 1 and sh.ends > v_at))
    and not exists (select 1 from public.work_days w where w.person_id = v_uid and w.work_date = sh.duty_date)
  order by sh.starts limit 1;
  v_has_job := found;

  if not v_has_job then
    select * into v_open from public.work_days where person_id = v_uid and work_date in (v_today, v_today + 1)
    order by work_date desc limit 1;
    if found then return jsonb_build_object('status', 'already', 'work_day_id', v_open.id, 'time_in', v_open.time_in); end if;
    select * into v_open from public.work_days
    where person_id = v_uid and time_out is null and work_date < v_today order by work_date desc limit 1;
    if found then
      return jsonb_build_object('status', 'forgot_time_out', 'work_day_id', v_open.id, 'time_in', v_open.time_in, 'work_date', v_open.work_date);
    end if;
    return jsonb_build_object('status', 'no_job'); -- no office duty (27 Nov)
  end if;
  select * into v_job from public.jobs where id = v_job_id;

  select * into v_open from public.work_days
  where person_id = v_uid and time_out is null and work_date < v_work_date order by work_date desc limit 1;
  if found then
    return jsonb_build_object('status', 'forgot_time_out', 'work_day_id', v_open.id, 'time_in', v_open.time_in, 'work_date', v_open.work_date);
  end if;

  if v_job.work_type = 'in_house' then
    return jsonb_build_object('status', 'in_house', 'message', 'In-house work: no time-in on the app.');
  end if;

  if v_at < v_start - interval '60 minutes' then
    return jsonb_build_object('status', 'too_early', 'opens_at', v_start - interval '60 minutes');
  end if;

  -- Where to time in: the job site, or the office (HQ jobs)
  if v_job.report_to = 'site' then
    v_place := 'site'; v_place_name := v_job.client_name; v_lat := v_job.site_lat; v_lon := v_job.site_lon; v_radius := v_job.site_radius_m;
  else
    select 'hq', o.name, o.latitude, o.longitude, o.radius_meters into v_place, v_place_name, v_lat, v_lon, v_radius
    from public.office_locations o
    where o.is_active and o.id = v_job.hq_office_id
    order by case when p_lat is null then 0 else public.meters_between(p_lat, p_lon, o.latitude, o.longitude) end
    limit 1;
    if v_place is null then return jsonb_build_object('status', 'no_place'); end if;
  end if;

  v_dist := case when p_lat is null then null else public.meters_between(p_lat, p_lon, v_lat, v_lon) end;
  v_inside := v_dist is not null and v_dist <= v_radius and not coalesce(p_mocked, false);
  -- Sent later from the phone and the place couldn't be confirmed: no selfie possible offline, so HR checks it
  v_offline_unsure := not v_inside and p_selfie_path is null and p_queued_at is not null;

  if not v_inside and p_selfie_path is null and not v_offline_unsure then
    return jsonb_build_object(
      'status', case when p_lat is null then 'need_selfie' when coalesce(p_mocked, false) then 'fake_gps' else 'outside' end,
      'distance_m', v_dist, 'place_name', v_place_name, 'place_lat', v_lat, 'place_lon', v_lon, 'radius_m', v_radius);
  end if;
  if not v_inside and not v_offline_unsure then
    if length(trim(coalesce(p_reason, ''))) < 3 then return jsonb_build_object('status', 'need_reason'); end if;
    if p_selfie_path not like v_uid::text || '%' then return jsonb_build_object('status', 'bad_selfie'); end if;
  end if;

  v_check := case when not v_inside and not v_offline_unsure then 'selfie' when p_queued_at is not null then 'queued' else 'inside' end;
  v_status := case when v_check = 'selfie' or v_offline_unsure then 'needs_review' else 'working' end;
  v_reason := case
    when v_offline_unsure and p_lat is null then 'Saved on the phone with no signal and no GPS; place not confirmed' || v_received
    when v_offline_unsure then 'Saved on the phone with no signal, ' || v_dist || ' m from ' || v_place_name || v_received
    when not v_inside then trim(p_reason) end;
  v_late := greatest(0, floor(extract(epoch from (v_at - v_start)) / 60))::int;

  insert into public.work_days (person_id, work_date, job_id, place, place_name, time_in, counted_from, late_minutes,
    in_lat, in_lon, in_accuracy_m, in_distance_m, in_check, in_reason, selfie_path, is_mocked, device_id, status)
  values (v_uid, v_work_date, v_job.id, v_place, v_place_name, v_at, greatest(v_at, v_start),
    case when v_late > 0 then v_late else 0 end,
    p_lat, p_lon, p_accuracy_m, v_dist, v_check, v_reason,
    case when v_inside then null else p_selfie_path end, coalesce(p_mocked, false), p_device_id, v_status)
  returning id into v_id;

  if v_check = 'selfie' or v_offline_unsure then
    insert into public.reviews (work_day_id, kind, note)
    values (v_id, case when coalesce(p_mocked, false) then 'fake_gps' when v_offline_unsure then 'offline_time_in' else 'selfie_time_in' end, v_reason);
  end if;
  if v_job.status = 'planned' then
    update public.jobs set status = 'ongoing', updated_at = now() where id = v_job.id;
  end if;

  return jsonb_build_object('status', 'timed_in', 'work_day_id', v_id, 'check', v_check,
    'late_minutes', case when v_late > 0 then v_late else 0 end, 'place_name', v_place_name, 'counted_from', greatest(v_at, v_start));
end;
$function$;

create or replace function public.time_out(p_lat double precision, p_lon double precision, p_device_id text, p_queued_at timestamp with time zone default null::timestamp with time zone, p_reason text default null::text, p_job_finished boolean default false)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  w public.work_days%rowtype;
  v_job public.jobs%rowtype;
  v_out timestamptz := coalesce(p_queued_at, now());
  v_vehicle_office public.office_locations%rowtype;
  v_dist integer;
  v_check text;
  v_hours numeric;
  v_end timestamptz;
  v_early integer;
  v_driver_away boolean := false;
  v_received text := '; received ' || to_char(now() at time zone 'Asia/Manila', 'Mon DD, HH12:MI AM');
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if not public.is_my_phone(p_device_id) then return jsonb_build_object('status', 'other_phone'); end if;
  if p_queued_at is not null and (p_queued_at > now() + interval '2 minutes' or p_queued_at < now() - interval '24 hours') then
    return jsonb_build_object('status', 'queued_too_old');
  end if;

  select * into w from public.work_days where person_id = v_uid and time_out is null order by work_date desc limit 1;
  if not found then return jsonb_build_object('status', 'not_timed_in'); end if;
  -- The shift's end (the next morning for one that crosses midnight): a time-out on a later day than that is forgotten
  select ends into v_end from public.work_day_shift(w.work_date, w.job_id);
  if (v_out at time zone 'Asia/Manila')::date > greatest(w.work_date, (v_end at time zone 'Asia/Manila')::date) then
    return jsonb_build_object('status', 'forgot_time_out', 'work_day_id', w.id, 'time_in', w.time_in, 'work_date', w.work_date);
  end if;
  select * into v_job from public.jobs where id = w.job_id;

  -- A driver brings the vehicle back to its home office first (sent later from the phone: saved, HR checks it)
  select o.* into v_vehicle_office
  from public.job_members m join public.vehicles v on v.id = m.vehicle_id join public.office_locations o on o.id = v.home_office_id
  where m.job_id = w.job_id and m.person_id = v_uid and m.removed_at is null and m.vehicle_id is not null;
  if found then
    v_dist := case when p_lat is null then null else public.meters_between(p_lat, p_lon, v_vehicle_office.latitude, v_vehicle_office.longitude) end;
    v_driver_away := v_dist is null or v_dist > v_vehicle_office.radius_meters;
    if v_driver_away and p_queued_at is null then
      return jsonb_build_object('status', 'bring_vehicle_back', 'office_name', v_vehicle_office.name, 'distance_m', v_dist);
    end if;
    v_check := case when v_driver_away then 'away' else 'at_hq' end;
  else
    v_dist := case when p_lat is null or w.in_lat is null then null else
      public.meters_between(p_lat, p_lon,
        coalesce((select site_lat from public.jobs where id = w.job_id and w.place = 'site'), w.in_lat),
        coalesce((select site_lon from public.jobs where id = w.job_id and w.place = 'site'), w.in_lon)) end;
    v_check := case when v_dist is not null and v_dist <= 500 then case when w.place = 'hq' then 'at_hq' else 'at_site' end else 'away' end;
  end if;

  if v_out <= w.time_in then return jsonb_build_object('status', 'too_soon'); end if;

  -- The job's last day and nobody has finished it yet: ask first (not for a time-out sent later)
  if v_job.id is not null and v_job.status in ('planned', 'ongoing') and w.work_date >= v_job.end_date
     and p_job_finished is null and p_queued_at is null then
    return jsonb_build_object('status', 'ask_finished', 'client_name', v_job.client_name);
  end if;
  if p_job_finished and v_job.id is not null and v_job.status in ('planned', 'ongoing') then
    update public.jobs set status = 'done', updated_at = now() where id = v_job.id and status in ('planned', 'ongoing');
    if found then insert into public.job_events (job_id, kind, person_id, work_day_id, by_id, lat, lon)
    values (v_job.id, 'finished', v_uid, w.id, v_uid, p_lat, p_lon); end if;
    v_job.status := 'done';
  end if;

  -- Early: more than 15 minutes before the end and the job isn't finished (old "Job done" taps still count that day)
  v_early := greatest(0, floor(extract(epoch from (v_end - v_out)) / 60))::int;
  if v_early <= 15 or v_job.status = 'done'
     or exists (select 1 from public.job_events e where e.job_id = w.job_id and e.kind = 'done'
                and (e.at at time zone 'Asia/Manila')::date = w.work_date) then
    v_early := 0;
  elsif p_queued_at is null and length(trim(coalesce(p_reason, ''))) < 3 then
    return jsonb_build_object('status', 'early', 'ends_at', v_end, 'minutes_early', v_early);
  end if;

  v_hours := public.work_hours(w.id, v_out);
  update public.work_days
  set time_out = v_out, out_lat = p_lat, out_lon = p_lon, out_check = v_check, hours = v_hours,
      status = case when status = 'needs_review' or v_early > 0 or v_driver_away then 'needs_review' else 'done' end, updated_at = now()
  where id = w.id;
  if v_early > 0 then
    insert into public.reviews (work_day_id, kind, note)
    values (w.id, 'early_time_out', coalesce(nullif(trim(p_reason), ''), 'Sent later from the phone, no reason given'));
  end if;
  if v_driver_away then
    insert into public.reviews (work_day_id, kind, note)
    values (w.id, 'driver_away', 'Saved on the phone with no signal; not confirmed at ' || v_vehicle_office.name
      || case when v_dist is null then ' (no GPS)' else ' (' || v_dist || ' m away)' end || v_received);
  end if;
  return jsonb_build_object('status', 'timed_out', 'work_day_id', w.id, 'time_out', v_out, 'hours', v_hours, 'check', v_check,
    'minutes_early', v_early, 'job_finished', coalesce(v_job.status = 'done', false));
end;
$function$;

-- Save checks: shifts compared as real times (a night shift runs into the next morning), leave checked on the duty
-- days, leave waiting for HR now blocks too (the panel, 3 Dec: ask HR first), and a warning for the rest day after a night shift.
create or replace function public.job_save_checks(p_person_ids uuid[], p_start_date date, p_end_date date, p_start_time time without time zone, p_end_time time without time zone, p_vehicle_id uuid default null::uuid, p_exclude_job_id uuid default null::uuid)
 returns table(person_id uuid, vehicle_id uuid, kind text, blocking boolean, detail text)
 language sql stable security definer set search_path to ''
as $function$
  with people as (select unnest(coalesce(p_person_ids, '{}'::uuid[])) as id),
  mine as (select * from public.job_shifts(p_start_date, p_end_date, p_start_time, p_end_time)),
  others as (
    select m.person_id, m.vehicle_id, j.id, j.client_name, j.start_date, j.start_time, j.end_time, o.duty_date, o.starts, o.ends
    from public.job_members m join public.jobs j on j.id = m.job_id
    cross join lateral public.job_shifts(j.start_date, j.end_date, j.start_time, j.end_time) o
    where m.removed_at is null and j.status in ('planned', 'ongoing')
      and (p_exclude_job_id is null or j.id <> p_exclude_job_id)
      and j.start_date <= p_end_date + 1 and j.end_date >= p_start_date - 1
  )
  -- Approved or waiting leave on any of the job's duty days: both block
  select l.technician_id, null::uuid,
         case when l.status = 'approved' then 'on_leave' else 'pending_leave' end,
         true,
         p.full_name || case when l.status = 'approved' then ' is on ' else ' asked for ' end || l.leave_type || ' leave ' || to_char(l.start_date, 'Mon DD') ||
           case when l.end_date <> l.start_date then '–' || to_char(l.end_date, 'Mon DD') else '' end ||
           case when l.status = 'approved' then '.' else ' (waiting for HR).' end
  from public.leaves l join people pp on pp.id = l.technician_id join public.profiles p on p.id = l.technician_id
  where l.status in ('approved', 'pending') and exists (select 1 from mine where mine.duty_date between l.start_date and l.end_date)
  union all
  -- Already on another job at the same time
  select distinct on (o.person_id, o.id) o.person_id, null::uuid, 'other_job', true,
         p.full_name || ' is already on ' || o.client_name || ' (' || to_char(o.starts at time zone 'Asia/Manila', 'Mon DD') || ', ' ||
           to_char(o.start_time, 'HH12:MI AM') || '–' || to_char(o.end_time, 'HH12:MI AM') || ').'
  from others o join people pp on pp.id = o.person_id join public.profiles p on p.id = o.person_id
  where exists (select 1 from mine where tstzrange(mine.starts, mine.ends) && tstzrange(o.starts, o.ends))
  union all
  -- The rest day after a night shift: allowed, with a warning
  select distinct on (o.person_id, o.id) o.person_id, null::uuid, 'night_rest', false,
         p.full_name || ' has a night shift (' || o.client_name || ') that counts as their ' || to_char(o.duty_date, 'Mon DD') ||
           ' duty: that day is their rest day.'
  from others o join people pp on pp.id = o.person_id join public.profiles p on p.id = o.person_id
  where exists (select 1 from mine where mine.duty_date = o.duty_date and not (tstzrange(mine.starts, mine.ends) && tstzrange(o.starts, o.ends))
                  and (public.shift_is_night(p_start_time, p_end_time) or public.shift_is_night(o.start_time, o.end_time)))
  union all
  -- Not working here any more
  select p.id, null::uuid, 'inactive', true, p.full_name || ' is not active (' || coalesce(p.lifecycle_status, 'unknown') || ').'
  from public.profiles p join people pp on pp.id = p.id
  where coalesce(p.lifecycle_status, 'active') not in ('active', 'on_leave')
  union all
  -- No registered work phone yet
  select p.id, null::uuid, 'no_phone', false, p.full_name || ' can''t time in until they set up the app on their work phone.'
  from public.profiles p join people pp on pp.id = p.id
  where not exists (select 1 from public.registered_devices d where d.profile_id = p.id)
  union all
  -- The vehicle is out on another job at that time, or not usable
  select distinct on (o.id) null::uuid, v.id, 'vehicle_busy', true,
         v.name || ' (' || v.plate || ') is already on ' || o.client_name || ' (' || to_char(o.starts at time zone 'Asia/Manila', 'Mon DD') || ').'
  from public.vehicles v join others o on o.vehicle_id = v.id
  where v.id = p_vehicle_id and exists (select 1 from mine where tstzrange(mine.starts, mine.ends) && tstzrange(o.starts, o.ends))
  union all
  select null::uuid, v.id, 'vehicle_unavailable', true, v.name || ' (' || v.plate || ') is ' || replace(v.status, '_', ' ') || '.'
  from public.vehicles v where v.id = p_vehicle_id and v.status <> 'active';
$function$;

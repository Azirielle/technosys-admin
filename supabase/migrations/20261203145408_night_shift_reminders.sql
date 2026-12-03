-- Reminder pushes follow shifts (review of the night shift change, 3 Dec 2026): "time in" for the next shift whose
-- duty day has no time-in yet (so a night shift after a day job gets its own reminder), recorded under that duty day;
-- "Still working?" from the shift's real end (the next morning for one past midnight). Same messages as before.
create or replace function public.send_attendance_reminders()
 returns integer language plpgsql security definer set search_path to ''
as $function$
declare
  v_now timestamptz := now();
  v_today date := public.manila_today();
  r record;
  v_msgs jsonb := '[]'::jsonb;
  v_sent integer := 0;
  clock constant text := 'FMHH12:MI AM';
begin
  for r in
    with first_shift as (
      select distinct on (m.person_id) m.person_id, j.client_name, sh.starts, sh.duty_date
      from public.jobs j
      cross join lateral public.job_shifts(j.start_date, j.end_date, j.start_time, j.end_time) sh
      join public.job_members m on m.job_id = j.id and m.removed_at is null and m.person_id is not null
      join public.profiles p on p.id = m.person_id and p.role in ('technician', 'helper') and p.lifecycle_status = 'active'
      where j.status in ('planned', 'ongoing') and sh.shift_date = v_today and j.work_type <> 'in_house'
        and not exists (select 1 from public.work_days w where w.person_id = m.person_id and w.work_date = sh.duty_date)
      order by m.person_id, sh.starts
    )
    select f.person_id, f.duty_date as work_date,
      case when v_now < f.starts then 'in_soon' else 'in_now' end as kind,
      case when v_now < f.starts then 'Job starting soon' else 'Time in now' end as title,
      case when v_now < f.starts
        then format('Your job at %s starts at %s. Time in when you arrive.', f.client_name, to_char(f.starts at time zone 'Asia/Manila', clock))
        else format('You''ll be marked late at %s.', to_char((f.starts + interval '15 minutes') at time zone 'Asia/Manila', clock)) end as body,
      'time_in' as button
    from first_shift f
    where v_now between f.starts - interval '10 minutes' and f.starts + interval '14 minutes'
      and not exists (select 1 from public.leaves l where l.technician_id = f.person_id and l.status = 'approved' and f.duty_date between l.start_date and l.end_date)
    union all
    select w.person_id, w.work_date, 'out_late', 'Still working?',
      format('Time out when you leave %s.', coalesce(j.client_name, 'the office')), 'time_out'
    from public.work_days w
    left join public.jobs j on j.id = w.job_id
    where w.work_date in (v_today, v_today + 1) and w.time_out is null -- +1: a night shift is dated the next day
      and v_now >= (select s.ends from public.work_day_shift(w.work_date, w.job_id) s) + interval '30 minutes'
      and not exists (select 1 from public.overtime_requests o where o.work_day_id = w.id and o.status in ('pending', 'approved'))
  loop
    insert into public.attendance_reminders (person_id, work_date, kind) values (r.person_id, r.work_date, r.kind)
    on conflict do nothing;
    if not found then continue; end if; -- already reminded for that duty day
    v_sent := v_sent + 1;
    select v_msgs || coalesce(jsonb_agg(jsonb_build_object(
      'to', t.token, 'title', r.title, 'body', r.body, 'sound', 'default', 'priority', 'high',
      'categoryId', r.button, 'data', jsonb_build_object('kind', r.button || '_reminder'))), '[]'::jsonb)
    into v_msgs
    from public.push_tokens t where t.user_id = r.person_id and t.token like 'ExponentPushToken[%';
  end loop;

  if jsonb_array_length(v_msgs) > 0 then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := v_msgs,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  end if;
  return v_sent;
end;
$function$;

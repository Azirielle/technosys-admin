-- HR manual leave credit adjustments (F3 / HR ID-299)
create table public.leave_credit_adjustments (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references public.profiles(id) on delete cascade,
  year int not null default (extract(year from now() at time zone 'Asia/Manila')::int),
  credit_type text not null check (credit_type in ('sick', 'vacation')),
  delta int not null check (delta <> 0 and delta between -30 and 30),
  reason text not null check (length(trim(reason)) >= 10),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index leave_credit_adjustments_person_year_idx
  on public.leave_credit_adjustments (technician_id, year, created_at desc);

alter table public.leave_credit_adjustments enable row level security;

create policy "own or office read leave credit adjustments"
  on public.leave_credit_adjustments
  for select to authenticated
  using (technician_id = (select auth.uid()) or (select public.is_office_staff()));

create or replace function public.leave_credits(
  p_person uuid,
  p_year integer default null::integer,
  p_add_type text default null::text,
  p_add_start date default null::date,
  p_add_end date default null::date
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  y int := coalesce(p_year, extract(year from now() at time zone 'Asia/Manila')::int);
  sick int; vac int; unpaid int; over int; need int; moved int;
  sick_adj int; vac_adj int; sick_cap int; vac_cap int;
begin
  if p_person is distinct from auth.uid() and coalesce(public.my_role(), '') not in ('hr', 'ceo') then
    raise exception 'Not allowed';
  end if;

  select
    coalesce(sum(delta) filter (where credit_type = 'sick'), 0),
    coalesce(sum(delta) filter (where credit_type = 'vacation'), 0)
  into sick_adj, vac_adj
  from public.leave_credit_adjustments
  where technician_id = p_person and year = y;

  sick_cap := greatest(0, 5 + sick_adj);
  vac_cap := greatest(0, 5 + vac_adj);

  with days as (
    select l.leave_type as t, d::date as day
    from public.leaves l, generate_series(greatest(l.start_date, make_date(y, 1, 1)), least(l.end_date, make_date(y, 12, 31)), interval '1 day') d
    where l.technician_id = p_person and l.status = 'approved'
    union all
    select p_add_type, d::date from generate_series(greatest(p_add_start, make_date(y, 1, 1)), least(p_add_end, make_date(y, 12, 31)), interval '1 day') d
    where p_add_type is not null
  )
  select count(*) filter (where t = 'sick'), count(*) filter (where t in ('vacation', 'emergency')), count(*) filter (where t = 'unpaid')
  into sick, vac, unpaid
  from days where extract(isodow from day) <> 7;

  -- Vacation days HR charged to sick credits
  select coalesce(sum(l.sick_days), 0) into moved from public.leaves l
  where l.technician_id = p_person and l.status = 'approved' and extract(year from l.start_date) = y;
  sick := sick + moved;
  vac := vac - moved;

  over := greatest(sick - sick_cap, 0);
  need := vac + over;
  return jsonb_build_object(
    'year', y,
    'sick_total', sick_cap,
    'vacation_total', vac_cap,
    'sick_left', sick_cap - least(sick, sick_cap),
    'vacation_left', vac_cap - least(need, vac_cap),
    'without_credits', greatest(need - vac_cap, 0) + unpaid
  );
end $function$;

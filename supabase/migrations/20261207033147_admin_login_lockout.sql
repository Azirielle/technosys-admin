-- Admin sign-in lockout (F1 / CEO ID-018): 5 wrong passwords for one username lock it for 15 minutes.
-- No client policies: only the server (service_role) reads or updates this table through the functions below.
create table public.admin_login_attempts (
  username text primary key,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.admin_login_attempts enable row level security;

create or replace function public.check_admin_login_lock(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_login_attempts
    where username = lower(trim(coalesce(p_username, '')))
      and locked_until is not null
      and locked_until > now()
  );
$$;

revoke execute on function public.check_admin_login_lock(text) from public, anon, authenticated;
grant execute on function public.check_admin_login_lock(text) to service_role;

create or replace function public.record_admin_login_failure(p_username text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := lower(trim(coalesce(p_username, '')));
  v_row public.admin_login_attempts%rowtype;
  v_tries int;
begin
  if v_user = '' then
    return jsonb_build_object('locked', false, 'tries_left', 5);
  end if;

  insert into public.admin_login_attempts (username)
  values (v_user)
  on conflict (username) do nothing;

  select * into v_row from public.admin_login_attempts where username = v_user for update;

  if v_row.locked_until is not null and v_row.locked_until > now() then
    return jsonb_build_object('locked', true, 'tries_left', 0);
  end if;

  v_tries := case
    when v_row.locked_until is not null then 1
    else v_row.failed_attempts + 1
  end;

  if v_tries >= 5 then
    update public.admin_login_attempts
    set failed_attempts = 0, locked_until = now() + interval '15 minutes', updated_at = now()
    where username = v_user;
    return jsonb_build_object('locked', true, 'tries_left', 0);
  end if;

  update public.admin_login_attempts
  set failed_attempts = v_tries, locked_until = null, updated_at = now()
  where username = v_user;

  return jsonb_build_object('locked', false, 'tries_left', 5 - v_tries);
end;
$$;

revoke execute on function public.record_admin_login_failure(text) from public, anon, authenticated;
grant execute on function public.record_admin_login_failure(text) to service_role;

create or replace function public.clear_admin_login_attempts(p_username text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.admin_login_attempts
  where username = lower(trim(coalesce(p_username, '')));
$$;

revoke execute on function public.clear_admin_login_attempts(text) from public, anon, authenticated;
grant execute on function public.clear_admin_login_attempts(text) to service_role;

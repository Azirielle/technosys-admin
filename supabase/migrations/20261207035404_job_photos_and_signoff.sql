-- Job before/after photos and client sign-off (F4 / Mobile ID-219, 220 & Coordinator ID-281)
insert into storage.buckets (id, name, public)
values ('job-photos', 'job-photos', false)
on conflict (id) do update set public = false;

create table public.job_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  taken_by uuid references public.profiles(id) on delete set null default auth.uid(),
  kind text not null check (kind in ('before', 'after')),
  storage_path text not null,
  taken_at timestamptz not null default now()
);

create index job_photos_job_taken_idx on public.job_photos (job_id, taken_at);
alter table public.job_photos enable row level security;

create policy "office or crew read job photos"
  on public.job_photos
  for select to authenticated
  using ((select public.is_office_staff()) or (select public.is_on_job(job_id)));

create policy "crew add job photos"
  on public.job_photos
  for insert to authenticated
  with check (
    (select public.is_on_job(job_id))
    and taken_by = (select auth.uid())
    and exists (
      select 1 from public.jobs j
      where j.id = job_id and j.status in ('planned', 'ongoing', 'done')
    )
  );

create table public.job_signoffs (
  job_id uuid primary key references public.jobs(id) on delete cascade,
  client_name text not null check (length(trim(client_name)) >= 2),
  signature_path text not null,
  signed_by uuid references public.profiles(id) on delete set null default auth.uid(),
  signed_at timestamptz not null default now()
);

alter table public.job_signoffs enable row level security;

create policy "office or crew read job signoffs"
  on public.job_signoffs
  for select to authenticated
  using ((select public.is_office_staff()) or (select public.is_on_job(job_id)));

create policy "crew add job signoff after done"
  on public.job_signoffs
  for insert to authenticated
  with check (
    (select public.is_on_job(job_id))
    and signed_by = (select auth.uid())
    and exists (
      select 1 from public.jobs j
      where j.id = job_id and j.status = 'done'
    )
  );

create policy "crew upload job media"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'job-photos'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and (select public.is_on_job(((storage.foldername(name))[1])::uuid))
  );

create policy "office or crew view job media"
  on storage.objects
  for select to authenticated
  using (
    bucket_id = 'job-photos'
    and (
      (select public.is_office_staff())
      or (
        (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and (select public.is_on_job(((storage.foldername(name))[1])::uuid))
      )
    )
  );

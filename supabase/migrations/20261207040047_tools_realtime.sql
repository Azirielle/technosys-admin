-- Include public.tools in Supabase Realtime so low-stock updates refresh the Coordinator notification bell live.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tools'
  ) then
    alter publication supabase_realtime add table public.tools;
  end if;
end $$;

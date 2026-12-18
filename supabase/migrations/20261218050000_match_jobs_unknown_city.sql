-- Job matching: keep jobs whose city is unknown when filtering by the person's cities
-- (careers pages often don't say where a job is; the person can check the posting).
create or replace function public.match_jobs(
  query_embedding extensions.vector(1536),
  match_count integer default 50,
  filter_cities text[] default null,
  filter_include_remote boolean default true
)
returns table (job_id uuid, similarity real)
language sql stable set search_path = public, extensions as $$
  select j.id, (1 - (j.embedding <=> query_embedding))::real as similarity
  from public.jobs j
  where j.is_active and not j.is_hidden and j.embedding is not null
    and (
      filter_cities is null
      or j.cities && filter_cities
      or j.cities = '{}'
      or (filter_include_remote and j.work_mode = 'remote')
    )
  order by j.embedding <=> query_embedding
  limit match_count;
$$;

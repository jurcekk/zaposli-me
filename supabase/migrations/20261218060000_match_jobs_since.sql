-- Job matching: filter by when a job was first seen inside the vector search (the email digest wants only
-- new jobs, which may not be among the most similar jobs overall), and let the HNSW index keep scanning
-- until enough rows pass the filters (pgvector 0.8 iterative scans; without it a filtered query can
-- return fewer rows than asked for).
drop function if exists public.match_jobs(extensions.vector, integer, text[], boolean);

create function public.match_jobs(
  query_embedding extensions.vector(1536),
  match_count integer default 50,
  filter_cities text[] default null,
  filter_include_remote boolean default true,
  filter_since timestamptz default null
)
returns table (job_id uuid, similarity real)
language plpgsql
set search_path = public, extensions
as $$
begin
  -- Set at run time: a SET clause on the function needs superuser for an extension's parameter
  perform set_config('hnsw.iterative_scan', 'relaxed_order', true);
  return query
    -- relaxed_order can return rows slightly out of order: sort the found rows again
    with found as materialized (
      select j.id, j.embedding <=> query_embedding as distance
      from public.jobs j
      where j.is_active and not j.is_hidden and j.embedding is not null
        and (filter_since is null or j.first_seen_at >= filter_since)
        and (
          filter_cities is null
          or j.cities && filter_cities
          or j.cities = '{}'
          or (filter_include_remote and j.work_mode = 'remote')
        )
      order by j.embedding <=> query_embedding
      limit match_count
    )
    select f.id, (1 - f.distance)::real from found f order by f.distance;
end;
$$;

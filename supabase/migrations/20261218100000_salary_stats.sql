-- Salary insights as aggregate-only functions. The old view ran with the caller's rights, so RLS hid
-- expired jobs (useful salary data), and it grouped by four columns at once, so almost no group reached
-- the minimum sample. These return only percentiles for groups of at least 5 postings from the last year.
drop view if exists public.salary_insights;

-- Monthly amount in EUR, roughly (fixed rates; only for showing ranges)
create function public.salary_eur_month(j public.jobs)
returns numeric language sql immutable set search_path = public as $$
  select (case j.salary_currency when 'RSD' then 1.0 / 117 when 'USD' then 0.92 else 1 end)
    * (case j.salary_period when 'year' then 1.0 / 12 when 'hour' then 168 else 1 end)
    * coalesce((j.salary_min + j.salary_max) / 2.0, j.salary_min, j.salary_max);
$$;

-- Ranges for one filter combination, per salary type (net, gross, unknown)
create function public.salary_stats(
  p_category public.job_category default null,
  p_seniority public.seniority default null,
  p_city text default null
)
returns table (salary_type text, sample_size bigint, p25 integer, median integer, p75 integer)
language sql stable security definer set search_path = public as $$
  select coalesce(j.salary_type, 'unknown'), count(*),
    round(percentile_cont(0.25) within group (order by public.salary_eur_month(j)))::integer,
    round(percentile_cont(0.5) within group (order by public.salary_eur_month(j)))::integer,
    round(percentile_cont(0.75) within group (order by public.salary_eur_month(j)))::integer
  from public.jobs j
  where not j.is_hidden
    and (j.salary_min is not null or j.salary_max is not null)
    and j.first_seen_at > now() - interval '365 days'
    and (p_category is null or j.category = p_category)
    and (p_seniority is null or j.seniority = p_seniority)
    and (p_city is null or p_city = any (j.cities) or (p_city = 'Remote' and j.work_mode = 'remote'))
  group by 1
  having count(*) >= 5;
$$;

-- Medians by field and level, for the overview table
create function public.salary_overview()
returns table (category public.job_category, seniority public.seniority, salary_type text, sample_size bigint, median integer)
language sql stable security definer set search_path = public as $$
  select j.category, j.seniority, coalesce(j.salary_type, 'unknown'), count(*),
    round(percentile_cont(0.5) within group (order by public.salary_eur_month(j)))::integer
  from public.jobs j
  where not j.is_hidden
    and (j.salary_min is not null or j.salary_max is not null)
    and j.first_seen_at > now() - interval '365 days'
  group by 1, 2, 3
  having count(*) >= 5;
$$;

-- How many postings with a salary the insights are built from (shown while data is thin)
create function public.salary_sample_count()
returns bigint language sql stable security definer set search_path = public as $$
  select count(*) from public.jobs j
  where not j.is_hidden and (j.salary_min is not null or j.salary_max is not null)
    and j.first_seen_at > now() - interval '365 days';
$$;

revoke execute on function public.salary_stats, public.salary_overview, public.salary_sample_count from public;
grant execute on function public.salary_stats, public.salary_overview, public.salary_sample_count to anon, authenticated;

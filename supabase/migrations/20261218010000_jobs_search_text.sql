-- Job search ignoring case and diacritics: title, company, technologies, summary.

create or replace function public.immutable_unaccent_lower(value text)
returns text language sql immutable parallel safe set search_path = public, extensions as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, value));
$$;

create or replace function public.job_search_text(
  title text, company_name text, technologies text[], summary text
)
returns text language sql immutable parallel safe set search_path = public, extensions as $$
  select public.immutable_unaccent_lower(
    coalesce(title, '') || ' ' || coalesce(company_name, '') || ' ' ||
    coalesce(array_to_string(technologies, ' '), '') || ' ' || coalesce(summary, '')
  );
$$;

alter table public.jobs
  add column search_text text generated always as (
    public.job_search_text(title, company_name, technologies, summary)
  ) stored;

create index jobs_search_text_trgm_idx on public.jobs using gin (search_text extensions.gin_trgm_ops);

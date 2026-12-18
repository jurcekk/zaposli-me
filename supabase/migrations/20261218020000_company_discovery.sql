-- Company discovery bookkeeping: where a company's website and careers page came from,
-- and when we last tried to find them (so failed lookups are not retried every day).
alter table public.companies
  add column profile_checked_at timestamptz,   -- job-site profile fetched to read the website
  add column careers_searched_at timestamptz,  -- last attempt to find the careers page
  add column careers_url_source text;          -- heuristic | ai | followed | manual

create index job_links_source_idx on public.job_links (source);

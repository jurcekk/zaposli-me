-- Job pages show the posting as it was published (headings, lists), not an AI summary.

alter table public.raw_postings add column content_markdown text;
comment on column public.raw_postings.content_text is
  'Cleaned posting text: read by the AI, and shown when there is no Markdown version';
comment on column public.raw_postings.content_markdown is
  'The posting as published, in Markdown; empty string when the source has no formatted version';

-- The full posting behind a job: the formatted version if any source has one, else the newest text
create or replace function public.job_posting(p_job_id uuid)
returns table (source text, url text, content text, is_markdown boolean, fetched_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.source,
         r.url,
         coalesce(nullif(r.content_markdown, ''), r.content_text),
         coalesce(r.content_markdown, '') <> '',
         r.fetched_at
  from public.raw_postings r
  join public.jobs j on j.id = r.job_id
  where r.job_id = p_job_id
    and not j.is_hidden
    and coalesce(nullif(r.content_markdown, ''), r.content_text) is not null
  order by coalesce(r.content_markdown, '') <> '' desc, r.fetched_at desc
  limit 1
$$;

revoke all on function public.job_posting(uuid) from public, anon;
grant execute on function public.job_posting(uuid) to authenticated;

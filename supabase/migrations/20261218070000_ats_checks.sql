-- ATS check: how well a CV covers the keywords of any job posting (pasted text or a link), with
-- the CV's format checks. Kept so the person can come back to a result.
create table public.ats_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid references public.resumes (id) on delete set null,
  source_url text,                     -- the link the posting came from, if any
  job_title text,
  company_name text,
  job_text text not null,              -- posting text the check used (trimmed)
  score integer not null check (score between 0 and 100),
  result jsonb not null,               -- {keywords:[{keyword,importance,found,where}], tips:[], format:[...]}
  created_at timestamptz not null default now()
);
create index ats_checks_user_idx on public.ats_checks (user_id, created_at desc);

alter table public.ats_checks enable row level security;
create policy "Own rows" on public.ats_checks
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

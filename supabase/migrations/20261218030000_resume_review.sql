-- CV review: what parsing infers about a CV, and review details.

-- The UI shows a localized default title, so the database keeps none
alter table public.resumes alter column title drop default;
alter table public.resumes alter column title drop not null;

-- Inferred from the CV when it is parsed; used for market comparison and job matching
alter table public.resumes
  add column role_category public.job_category,
  add column seniority public.seniority,
  add column file_facts jsonb not null default '{}'::jsonb;  -- read from the file: pages, photo, links...

alter table public.resume_reviews
  add column strengths jsonb not null default '[]'::jsonb,
  add column locale text;                                -- language the review was written in

-- Market data comes from public.top_technologies() (init migration).

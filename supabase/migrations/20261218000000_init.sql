-- rezime: initial schema
-- Jobs and companies are publicly readable; all user tables are protected by RLS (user_id = auth.uid()).
-- The crawler and server jobs write with the service role key (bypasses RLS).

create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.company_status as enum ('suggested', 'approved', 'excluded');
create type public.work_mode as enum ('onsite', 'hybrid', 'remote');
create type public.seniority as enum ('intern', 'junior', 'mid', 'senior', 'lead', 'unknown');
create type public.job_category as enum (
  'frontend', 'backend', 'fullstack', 'mobile', 'devops_cloud', 'data', 'ml_ai',
  'qa', 'security', 'embedded', 'game_dev', 'product_project', 'design_ux', 'other_tech'
);
create type public.application_status as enum ('saved', 'applied', 'interview', 'offer', 'rejected');
create type public.digest_frequency as enum ('off', 'daily', 'weekly');

-- ---------------------------------------------------------------------------
-- Companies
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  website text,
  careers_url text,
  source text,                         -- where we learned about the company (helloworld, joberty, job, manual)
  source_url text,
  status public.company_status not null default 'suggested',
  careers_hash text,                   -- hash of the cleaned careers page text (to skip AI calls)
  careers_checked_at timestamptz,
  careers_error text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index companies_status_idx on public.companies (status);
create index companies_name_trgm_idx on public.companies using gin (name extensions.gin_trgm_ops);
create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Raw postings (crawler staging; reprocessing without refetching)
-- ---------------------------------------------------------------------------
create table public.raw_postings (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  url text not null unique,
  external_id text,
  company_name text,
  title text,
  meta jsonb not null default '{}'::jsonb,      -- data from the listing/JSON-LD (location, dates...)
  content_text text,                             -- cleaned posting text (internal AI processing only)
  content_hash text,
  fetched_at timestamptz not null default now(),
  processed_at timestamptz,
  process_error text,
  job_id uuid
);
create index raw_postings_unprocessed_idx on public.raw_postings (fetched_at) where processed_at is null;

-- ---------------------------------------------------------------------------
-- Jobs
-- ---------------------------------------------------------------------------
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  company_id uuid references public.companies (id) on delete set null,
  company_name text not null,
  category public.job_category not null default 'other_tech',
  seniority public.seniority not null default 'unknown',
  technologies text[] not null default '{}',
  cities text[] not null default '{}',           -- normalized cities (Beograd, Novi Sad...)
  work_mode public.work_mode,
  remote_abroad boolean not null default false,  -- remote for a foreign company, open to candidates in Serbia
  salary_min integer,
  salary_max integer,
  salary_currency text,                          -- RSD | EUR | USD
  salary_period text,                            -- month | year | hour
  salary_type text,                              -- gross | net
  language text not null default 'en',           -- posting language: sr | en
  summary text,                                  -- AI summary (2-3 sentences, in the posting's language)
  requirements text[] not null default '{}',     -- short items (not a copy of the posting)
  nice_to_have text[] not null default '{}',
  responsibilities text[] not null default '{}',
  benefits text[] not null default '{}',
  posted_at timestamptz,
  valid_through timestamptz,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  is_active boolean not null default true,
  is_hidden boolean not null default false,      -- manually hidden from the admin panel
  missed_runs integer not null default 0,
  fingerprint text not null,                     -- normalized company + title (for duplicates)
  embedding extensions.vector(1536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_active_idx on public.jobs (is_active, posted_at desc) where is_active and not is_hidden;
create index jobs_fingerprint_idx on public.jobs (fingerprint);
create index jobs_cities_idx on public.jobs using gin (cities);
create index jobs_technologies_idx on public.jobs using gin (technologies);
create index jobs_title_trgm_idx on public.jobs using gin (title extensions.gin_trgm_ops);
create index jobs_embedding_idx on public.jobs using hnsw (embedding extensions.vector_cosine_ops);
create trigger jobs_updated_at before update on public.jobs
  for each row execute function public.set_updated_at();

alter table public.raw_postings
  add constraint raw_postings_job_fk foreign key (job_id) references public.jobs (id) on delete set null;

-- One job can exist on several sources (after merging duplicates)
create table public.job_links (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  source text not null,
  url text not null unique,
  external_id text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index job_links_job_idx on public.job_links (job_id);

create table public.crawl_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running',        -- running | ok | error
  stats jsonb not null default '{}'::jsonb,
  error text
);
create index crawl_runs_source_idx on public.crawl_runs (source, started_at desc);

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  locale text not null default 'sr',
  is_admin boolean not null default false,
  target_role text,
  target_seniority public.seniority,
  preferred_cities text[] not null default '{}',
  preferred_work_modes public.work_mode[] not null default '{}',
  open_to_remote_abroad boolean not null default true,
  consent_cv_processing_at timestamptz,          -- consent to CV processing (Serbian data protection law, ZZPL)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.email_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  digest public.digest_frequency not null default 'weekly',
  last_sent_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Automatic profile and email preferences for a new user
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'));
  insert into public.email_prefs (user_id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- CV
-- ---------------------------------------------------------------------------
create table public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Moj CV',
  source text not null default 'upload',         -- upload | linkedin | builder
  file_path text,                                -- path in the "resumes" bucket
  file_type text,
  language text,                                 -- sr | en
  raw_text text,
  data jsonb not null default '{}'::jsonb,       -- structured CV (schema defined in the web app)
  template text not null default 'classic',
  is_primary boolean not null default false,
  embedding extensions.vector(1536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index resumes_user_idx on public.resumes (user_id);
create trigger resumes_updated_at before update on public.resumes
  for each row execute function public.set_updated_at();

-- A CV version tailored to one job
create table public.resume_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid not null references public.resumes (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete set null,
  job_title text,
  data jsonb not null,
  changes jsonb not null default '[]'::jsonb,    -- proposed changes with status accepted/rejected/needs_confirmation
  language text,
  template text not null default 'classic',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index resume_versions_user_idx on public.resume_versions (user_id);
create trigger resume_versions_updated_at before update on public.resume_versions
  for each row execute function public.set_updated_at();

create table public.resume_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid not null references public.resumes (id) on delete cascade,
  overall numeric(2, 1) not null check (overall between 1 and 5),
  categories jsonb not null,                     -- [{key, score, summary}]
  suggestions jsonb not null,                    -- [{category, priority, issue, before, after}]
  checks jsonb not null default '{}'::jsonb,     -- results of deterministic checks
  model text,
  created_at timestamptz not null default now()
);
create index resume_reviews_resume_idx on public.resume_reviews (resume_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Matches, cover letters, applications
-- ---------------------------------------------------------------------------
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid not null references public.resumes (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  score integer not null check (score between 0 and 100),
  similarity real,
  explanation jsonb not null default '{}'::jsonb, -- {matched:[], missing:[], tips:[]}
  notified_at timestamptz,                        -- sent in the email digest
  created_at timestamptz not null default now(),
  unique (resume_id, job_id)
);
create index matches_user_idx on public.matches (user_id, score desc);

create table public.cover_letters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid references public.resumes (id) on delete set null,
  job_id uuid references public.jobs (id) on delete set null,
  job_title text,
  company_name text,
  language text not null default 'en',
  tone text not null default 'formal',            -- formal | friendly | enthusiastic
  length text not null default 'standard',        -- short | standard
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cover_letters_user_idx on public.cover_letters (user_id);
create trigger cover_letters_updated_at before update on public.cover_letters
  for each row execute function public.set_updated_at();

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete set null,
  title text not null,
  company_name text not null,
  url text,
  status public.application_status not null default 'saved',
  position integer not null default 0,
  notes text,
  applied_at timestamptz,
  remind_at timestamptz,
  resume_version_id uuid references public.resume_versions (id) on delete set null,
  cover_letter_id uuid references public.cover_letters (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index applications_user_idx on public.applications (user_id, status, position);
create trigger applications_updated_at before update on public.applications
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- AI assistant and learning plans
-- ---------------------------------------------------------------------------
create table public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index chat_threads_user_idx on public.chat_threads (user_id, updated_at desc);
create trigger chat_threads_updated_at before update on public.chat_threads
  for each row execute function public.set_updated_at();

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null,                             -- user | assistant | tool
  content jsonb not null,
  created_at timestamptz not null default now()
);
create index chat_messages_thread_idx on public.chat_messages (thread_id, created_at);

create table public.learning_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid references public.resumes (id) on delete set null,
  target_role text not null,
  plan jsonb not null,                            -- {gaps:[], steps:[], projects:[]}
  created_at timestamptz not null default now()
);
create index learning_plans_user_idx on public.learning_plans (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Freemium and billing
-- ---------------------------------------------------------------------------
create table public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,                             -- review | tailor | cover_letter | chat | ats_check | learning_plan
  created_at timestamptz not null default now()
);
create index usage_events_user_kind_idx on public.usage_events (user_id, kind, created_at desc);

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provider text not null default 'paddle',
  provider_customer_id text,
  provider_subscription_id text unique,
  plan text not null default 'free',              -- free | pro
  status text not null default 'inactive',        -- active | trialing | past_due | canceled | inactive
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Search and analytics functions
-- ---------------------------------------------------------------------------

-- Jobs most similar to a given embedding (CV), with basic filters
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
      or (filter_include_remote and j.work_mode = 'remote')
    )
  order by j.embedding <=> query_embedding
  limit match_count;
$$;

-- Most requested technologies per category (for the "skills vs. Serbian market" review score)
create or replace function public.top_technologies(
  p_category public.job_category default null,
  p_limit integer default 30
)
returns table (technology text, job_count bigint)
language sql stable set search_path = public as $$
  select t.technology, count(*) as job_count
  from public.jobs j, unnest(j.technologies) as t(technology)
  where j.is_active and not j.is_hidden
    and (p_category is null or j.category = p_category)
  group by t.technology
  order by job_count desc
  limit p_limit;
$$;

-- Salary insights: monthly gross/net ranges in EUR, only groups with enough data
create or replace view public.salary_insights
with (security_invoker = true) as
select
  j.category,
  j.seniority,
  coalesce(c.city, 'Remote') as city,
  j.salary_type,
  count(*) as sample_size,
  percentile_cont(0.25) within group (order by j.salary_eur_month) as p25,
  percentile_cont(0.5) within group (order by j.salary_eur_month) as median,
  percentile_cont(0.75) within group (order by j.salary_eur_month) as p75
from (
  select jobs.*,
    -- approximate conversion to a monthly EUR amount (rough rate; only for showing ranges)
    (case jobs.salary_currency when 'RSD' then 1.0 / 117 when 'USD' then 0.92 else 1 end)
    * (case jobs.salary_period when 'year' then 1.0 / 12 when 'hour' then 168 else 1 end)
    * coalesce((jobs.salary_min + jobs.salary_max) / 2.0, jobs.salary_min, jobs.salary_max) as salary_eur_month
  from public.jobs
  where jobs.salary_min is not null or jobs.salary_max is not null
) j
left join lateral unnest(case when cardinality(j.cities) = 0 then array[null::text] else j.cities end) as c(city) on true
where j.first_seen_at > now() - interval '180 days'
group by j.category, j.seniority, coalesce(c.city, 'Remote'), j.salary_type
having count(*) >= 5;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.companies enable row level security;
alter table public.raw_postings enable row level security;
alter table public.jobs enable row level security;
alter table public.job_links enable row level security;
alter table public.crawl_runs enable row level security;
alter table public.profiles enable row level security;
alter table public.email_prefs enable row level security;
alter table public.resumes enable row level security;
alter table public.resume_versions enable row level security;
alter table public.resume_reviews enable row level security;
alter table public.matches enable row level security;
alter table public.cover_letters enable row level security;
alter table public.applications enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
alter table public.learning_plans enable row level security;
alter table public.usage_events enable row level security;
alter table public.subscriptions enable row level security;

-- Public read access
create policy "Public active jobs" on public.jobs
  for select to anon, authenticated using (is_active and not is_hidden);
create policy "Public job links" on public.job_links
  for select to anon, authenticated using (
    exists (select 1 from public.jobs j where j.id = job_id and j.is_active and not j.is_hidden)
  );
create policy "Public approved companies" on public.companies
  for select to anon, authenticated using (status = 'approved');
-- raw_postings and crawl_runs: no policies = service role key only

-- Profile and preferences
create policy "Own profile: read" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "Own profile: update" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and is_admin = (select p.is_admin from public.profiles p where p.id = (select auth.uid())));
create policy "Own email preferences" on public.email_prefs
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- User tables: full access to own rows only
do $$
declare t text;
begin
  foreach t in array array[
    'resumes', 'resume_versions', 'matches', 'cover_letters', 'applications',
    'chat_threads', 'chat_messages', 'learning_plans'
  ] loop
    execute format(
      'create policy "Own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Reviews, usage and subscription: users read only; writes go through the server (service role)
create policy "Own CV reviews" on public.resume_reviews
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Own usage" on public.usage_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Own subscription" on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage: private bucket for CV files, folder = user id
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes', 'resumes', false, 10485760,
  array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
on conflict (id) do nothing;

create policy "CV files: own folder (read)" on storage.objects
  for select to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "CV files: own folder (upload)" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "CV files: own folder (delete)" on storage.objects
  for delete to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

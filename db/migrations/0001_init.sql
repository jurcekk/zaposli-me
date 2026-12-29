-- zaposli-me keeps its data in one SQLite file (data/zaposli-me.db). The web app and the crawler both apply the
-- files in this folder, in order, whichever opens the database first; PRAGMA user_version holds the
-- number of the last file applied. Add a new numbered file for every change; never edit an applied one.
--
-- Conventions:
--   ids        UUID strings (the default below makes a random version 4 UUID)
--   times      UTC ISO 8601 text, "2026-12-20T10:00:00.000Z" (the format of JavaScript's toISOString),
--              so they sort and compare as text
--   lists and objects   JSON text
--   booleans   0 or 1
--   vectors    float32 BLOBs (little-endian), 1536 values from OpenAI text-embedding-3-small

-- ---------------------------------------------------------------------------
-- Companies and the crawler
-- ---------------------------------------------------------------------------
create table companies (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  name text not null,
  slug text not null unique,
  website text,
  careers_url text,
  careers_url_source text,               -- heuristic | ai | followed | manual
  source text,                           -- where we learned about the company (helloworld, joberty, list, manual...)
  source_url text,
  status text not null default 'suggested' check (status in ('suggested', 'approved', 'excluded')),
  careers_hash text,                     -- hash of the cleaned careers page text (to skip AI calls)
  careers_checked_at text,
  careers_searched_at text,              -- last attempt to find the careers page
  careers_error text,
  profile_checked_at text,               -- job-site profile fetched to read the website
  notes text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index companies_status_idx on companies (status, name);

create table jobs (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  slug text not null unique,
  title text not null,
  company_id text references companies (id) on delete set null,
  company_name text not null,
  category text not null default 'other_tech' check (category in (
    'frontend', 'backend', 'fullstack', 'mobile', 'devops_cloud', 'data', 'ml_ai',
    'qa', 'security', 'embedded', 'game_dev', 'product_project', 'design_ux', 'other_tech'
  )),
  seniority text not null default 'unknown' check (seniority in ('intern', 'junior', 'mid', 'senior', 'lead', 'unknown')),
  technologies text not null default '[]',
  cities text not null default '[]',               -- normalized cities (Beograd, Novi Sad...)
  work_mode text check (work_mode in ('onsite', 'hybrid', 'remote')),
  remote_abroad integer not null default 0,        -- remote for a foreign company, open to candidates in Serbia
  salary_min integer,
  salary_max integer,
  salary_currency text,                            -- RSD | EUR | USD
  salary_period text,                              -- month | year | hour
  salary_type text,                                -- gross | net
  language text not null default 'en',             -- posting language: sr | en
  summary text,                                    -- AI summary (2-3 sentences, in the posting's language)
  requirements text not null default '[]',
  nice_to_have text not null default '[]',
  responsibilities text not null default '[]',
  benefits text not null default '[]',
  posted_at text,
  valid_through text,
  first_seen_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  is_active integer not null default 1,
  is_hidden integer not null default 0,
  missed_runs integer not null default 0,
  fingerprint text not null,                       -- normalized company + title (for duplicates)
  -- Title, company, technologies and summary in lowercase without diacritics, for search. Written by
  -- the crawler (crawler/src/crawler/text.py, search_text); the app searches it (lib/jobs.ts, searchTerms).
  search_text text not null default '',
  embedding blob,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index jobs_listing_idx on jobs (is_active, is_hidden, posted_at desc, first_seen_at desc);
create index jobs_fingerprint_idx on jobs (fingerprint, last_seen_at);
create index jobs_company_idx on jobs (company_id);

-- One job can exist on several sources (after merging duplicates)
create table job_links (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  job_id text not null references jobs (id) on delete cascade,
  source text not null,
  url text not null unique,
  external_id text,
  first_seen_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index job_links_job_idx on job_links (job_id);
create index job_links_source_idx on job_links (source);

-- Postings as fetched (crawler staging; reprocessing without refetching)
create table raw_postings (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  source text not null,
  url text not null unique,
  external_id text,
  company_name text,
  title text,
  meta text not null default '{}',                 -- data from the listing/JSON-LD (location, dates...)
  content_text text,                               -- cleaned posting text: read by the AI, shown when there is no Markdown
  content_markdown text,                           -- the posting as published; '' when the source has no formatted version
  content_hash text,
  fetched_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  processed_at text,
  process_error text,
  job_id text references jobs (id) on delete set null
);
create index raw_postings_unprocessed_idx on raw_postings (fetched_at) where processed_at is null;
create index raw_postings_source_idx on raw_postings (source, fetched_at);
create index raw_postings_job_idx on raw_postings (job_id);

-- One row per crawler start (source "run": its current step and process id are in stats), plus one per
-- job site and for careers pages
create table crawl_runs (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  source text not null,
  started_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  finished_at text,
  status text not null default 'running',          -- running | ok | error
  stats text not null default '{}',
  error text
);
create index crawl_runs_source_idx on crawl_runs (source, started_at desc);
create index crawl_runs_status_idx on crawl_runs (status);

-- ---------------------------------------------------------------------------
-- The person using the app (one per database)
-- ---------------------------------------------------------------------------
create table profile (
  id integer primary key check (id = 1),
  -- Desired position: decides which postings the crawler sends to the AI and steers job matching
  target_role text,
  target_categories text not null default '[]',
  target_seniority text check (target_seniority in ('intern', 'junior', 'mid', 'senior', 'lead', 'unknown')),
  target_embedding blob,                           -- vector of the position, for matching without a CV; cleared when it changes
  preferred_cities text not null default '[]',
  preferred_work_modes text not null default '[]',
  open_to_remote_abroad integer not null default 1,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
insert into profile (id) values (1);

-- ---------------------------------------------------------------------------
-- CVs
-- ---------------------------------------------------------------------------
create table resumes (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  title text,                                      -- null: the UI shows a localized default
  source text not null default 'upload',           -- upload | linkedin | builder
  file_path text,                                  -- the uploaded file, in data/uploads
  file_type text,
  language text,                                   -- sr | en
  raw_text text,
  data text not null default '{}',                 -- structured CV (lib/resume/schema.ts)
  template text not null default 'classic',
  is_primary integer not null default 0,
  role_category text,                              -- inferred when the CV is parsed
  seniority text,
  file_facts text not null default '{}',           -- read from the file: pages, photo, links...
  embedding blob,                                  -- made on first matching; cleared when the CV or desired position changes
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- A CV version tailored to one job
create table resume_versions (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  resume_id text not null references resumes (id) on delete cascade,
  job_id text references jobs (id) on delete set null,
  job_title text,
  data text not null,                              -- the original CV; the tailored one is data + accepted changes
  changes text not null default '[]',
  language text,
  template text not null default 'classic',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index resume_versions_resume_idx on resume_versions (resume_id, job_id, created_at desc);

create table resume_reviews (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  resume_id text not null references resumes (id) on delete cascade,
  overall real not null check (overall between 1 and 5),
  categories text not null,                        -- [{key, score, summary}]
  suggestions text not null,                       -- [{category, priority, issue, before, after}]
  strengths text not null default '[]',
  checks text not null default '[]',               -- results of deterministic checks
  model text,
  locale text,                                     -- language the review was written in
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index resume_reviews_resume_idx on resume_reviews (resume_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Matches, cover letters, applications, ATS checks
-- ---------------------------------------------------------------------------
create table matches (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  resume_id text not null references resumes (id) on delete cascade,
  job_id text not null references jobs (id) on delete cascade,
  score integer not null check (score between 0 and 100),
  similarity real,
  explanation text not null default '{}',          -- {matched:[], missing:[], tips:[], locale}
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (resume_id, job_id)
);
create index matches_resume_idx on matches (resume_id, score desc);
create index matches_job_idx on matches (job_id);

create table cover_letters (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  resume_id text references resumes (id) on delete set null,
  job_id text references jobs (id) on delete set null,
  job_title text,
  company_name text,
  language text not null default 'en',
  tone text not null default 'formal',             -- formal | friendly | enthusiastic
  length text not null default 'standard',         -- short | standard
  content text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index cover_letters_resume_idx on cover_letters (resume_id, created_at desc);
create index cover_letters_job_idx on cover_letters (job_id, created_at desc);

create table applications (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  job_id text references jobs (id) on delete set null,
  title text not null,
  company_name text not null,
  url text,
  status text not null default 'saved' check (status in ('saved', 'applied', 'interview', 'offer', 'rejected')),
  position integer not null default 0,
  notes text,
  applied_at text,
  remind_at text,
  resume_version_id text references resume_versions (id) on delete set null,
  cover_letter_id text references cover_letters (id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
-- One tracker card per job from our listings (cards added by hand have no job)
create unique index applications_job_idx on applications (job_id) where job_id is not null;
create index applications_updated_idx on applications (updated_at desc);

-- How well a CV covers the keywords of any job posting (pasted text or a link)
create table ats_checks (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  resume_id text references resumes (id) on delete set null,
  source_url text,                                 -- the link the posting came from, if any
  job_title text,
  company_name text,
  job_text text not null,                          -- posting text the check used (trimmed)
  score integer not null check (score between 0 and 100),
  result text not null,                            -- {keywords:[...], tips:[], format:[...]}
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index ats_checks_created_idx on ats_checks (created_at desc);

-- Log of AI actions, so the person can see how much they use their own OpenAI key
create table usage_events (
  id integer primary key,
  kind text not null,                              -- review | match | tailor | cover_letter | letter_rewrite | ats_check
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index usage_events_created_idx on usage_events (created_at);

-- ---------------------------------------------------------------------------
-- updated_at follows every change, unless the change sets it itself
-- ---------------------------------------------------------------------------
create trigger companies_updated_at after update on companies for each row when new.updated_at is old.updated_at
begin update companies set updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = new.id; end;
create trigger jobs_updated_at after update on jobs for each row when new.updated_at is old.updated_at
begin update jobs set updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = new.id; end;
create trigger profile_updated_at after update on profile for each row when new.updated_at is old.updated_at
begin update profile set updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = new.id; end;
create trigger resumes_updated_at after update on resumes for each row when new.updated_at is old.updated_at
begin update resumes set updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = new.id; end;
create trigger resume_versions_updated_at after update on resume_versions for each row when new.updated_at is old.updated_at
begin update resume_versions set updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = new.id; end;
create trigger cover_letters_updated_at after update on cover_letters for each row when new.updated_at is old.updated_at
begin update cover_letters set updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = new.id; end;
create trigger applications_updated_at after update on applications for each row when new.updated_at is old.updated_at
begin update applications set updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = new.id; end;

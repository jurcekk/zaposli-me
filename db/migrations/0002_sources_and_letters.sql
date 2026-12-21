-- Which job sources to fetch from, and cover letters for postings that aren't among our jobs.

-- The person's choice of sources (helloworld, infostud, joberty, jooble, careers); null: all of them
alter table profile add column crawl_sources text;

-- A letter written on the ATS page is for a posting the person pasted or linked to, so it has no job_id
alter table cover_letters add column ats_check_id text references ats_checks (id) on delete set null;
alter table cover_letters add column job_text text;       -- the posting's text (trimmed)
alter table cover_letters add column source_url text;     -- the link it came from, if any
create index cover_letters_ats_check_idx on cover_letters (ats_check_id, created_at desc);

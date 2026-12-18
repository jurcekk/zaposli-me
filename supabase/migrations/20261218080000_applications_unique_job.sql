-- One tracker card per job from our listings (manual cards have no job_id)
create unique index applications_user_job_idx on public.applications (user_id, job_id) where job_id is not null;

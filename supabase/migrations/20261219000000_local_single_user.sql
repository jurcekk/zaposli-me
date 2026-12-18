-- rezime runs on one person's computer: no emails, no admin role, and no AI assistant, learning plans or
-- salary insights. The desired position (profiles.target_*) decides which postings the crawler sends
-- to the AI and steers job matching.

-- AI assistant and learning plans
drop table if exists public.chat_messages;
drop table if exists public.chat_threads;
drop table if exists public.learning_plans;

-- Email digest and reminder emails (tracker reminder dates stay, shown in the app)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'));
  return new;
end;
$$;
drop table if exists public.email_prefs;
drop type if exists public.digest_frequency;
drop index if exists public.applications_remind_idx;
alter table public.applications drop column if exists reminded_at;

-- Salary insights
drop function if exists public.salary_overview();
drop function if exists public.salary_sample_count();
drop function if exists public.salary_stats(public.job_category, public.seniority, text);
drop function if exists public.salary_eur_month(public.jobs);

-- Admin role: the one local user manages companies and the crawler
alter table public.profiles drop column if exists is_admin;

-- Desired position: target_role (free text) and target_seniority already exist
alter table public.profiles
  add column target_categories public.job_category[] not null default '{}',
  -- Embedding of the desired position, for matching without a CV; cleared when the position changes
  add column target_embedding extensions.vector(1536);
grant update (target_categories, target_embedding) on public.profiles to authenticated;

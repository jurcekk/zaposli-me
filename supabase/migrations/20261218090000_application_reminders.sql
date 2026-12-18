-- Tracker reminders are emailed once on their day; a new reminder date clears this
alter table public.applications add column reminded_at timestamptz;
create index applications_remind_idx on public.applications (remind_at) where remind_at is not null and reminded_at is null;

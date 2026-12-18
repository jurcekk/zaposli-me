-- Users update their own profile but never is_admin.
-- The old policy compared is_admin with a subquery on profiles itself; Postgres rejects that as infinite
-- recursion, so no profile update went through. Column privileges now keep is_admin (and id) read-only.
drop policy "Own profile: update" on public.profiles;
create policy "Own profile: update" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke update on public.profiles from anon, authenticated;
grant update (
  full_name, locale, target_role, target_seniority, preferred_cities, preferred_work_modes,
  open_to_remote_abroad, consent_cv_processing_at
) on public.profiles to authenticated;

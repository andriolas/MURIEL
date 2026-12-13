-- =====================================================================
-- Email alerts. Run once in Supabase, after setup.sql and after deploying
-- the "email-alert" function: SQL Editor → New query → paste this file → Run.
--
-- After a finder's location is saved, the database calls the email-alert
-- function with that location's id. The function reads everything else
-- itself and emails everyone on the pet's "Who can edit" list.
-- =====================================================================

-- Marks locations that have been emailed, so each one is sent only once.
alter table public.found_locations add column if not exists emailed_at timestamptz;

-- What the email-alert function may read and change (it uses the project's secret key,
-- which acts as the service_role; newer projects don't give it table access by default).
grant select on public.pets to service_role;
grant select on public.pet_editors to service_role;
grant select, update on public.found_locations to service_role;

create or replace function public.email_found_location()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url     := 'https://tkffcaolyaactakdbvmv.supabase.co/functions/v1/email-alert',
    body    := jsonb_build_object('id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return new;
end $$;

drop trigger if exists found_location_email on public.found_locations;
create trigger found_location_email after insert on public.found_locations
  for each row execute function public.email_found_location();

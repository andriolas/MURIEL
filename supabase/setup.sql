-- =====================================================================
-- Pet profile backend. Run once in Supabase: SQL Editor → New query →
-- paste this whole file → Run.
--
-- BEFORE RUNNING: replace YOUR-EMAIL@example.com near the bottom with the
-- email you'll log in with (and optionally your co-owner's).
-- =====================================================================

create extension if not exists pg_net with schema extensions;   -- lets the database send push alerts

-- ---------- tables ----------------------------------------------------

-- Public profile. Everything here is visible to anyone who scans the tag.
create table public.pets (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name           text not null default '',
  breed          text not null default '',
  description    text not null default '',
  age            text not null default '',
  gender         text not null default '',
  weight         text not null default '',
  photo_url      text not null default '',
  owner1_name    text not null default '',
  owner1_phone   text not null default '',
  owner2_name    text not null default '',
  owner2_phone   text not null default '',
  home_area      text not null default '',
  behaviour      text not null default '',
  good_with_kids text not null default '',
  good_with_dogs text not null default '',
  good_with_cats text not null default '',
  allergies      text not null default '',
  medicine       text not null default '',
  neutered       text not null default '',
  vet_name       text not null default '',
  vet_phone      text not null default '',
  vet_license    text not null default '',
  microchip      text not null default '',
  rabies_id      text not null default '',
  updated_at     timestamptz not null default now()
);

-- Who may edit each pet (matched against the logged-in account's email).
create table public.pet_editors (
  pet_id uuid not null references public.pets(id) on delete cascade,
  email  text not null check (email = lower(email) and position('@' in email) > 1),
  primary key (pet_id, email)
);

-- Private alert settings (kept out of the public pets table).
create table public.pet_alerts (
  pet_id     uuid primary key references public.pets(id) on delete cascade,
  ntfy_topic text not null default ''
);

-- Locations shared by finders. Anyone can add one; only editors can read them.
create table public.found_locations (
  id         bigint generated always as identity primary key,
  pet_id     uuid not null references public.pets(id) on delete cascade,
  lat        double precision not null check (lat between -90 and 90),
  lon        double precision not null check (lon between -180 and 180),
  accuracy   double precision check (accuracy >= 0 and accuracy < 1000000),
  created_at timestamptz not null default now()
);
create index on public.found_locations (pet_id, created_at desc);

-- ---------- helpers -------------------------------------------------------

create or replace function public.is_pet_editor(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from pet_editors
    where pet_id = p and email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create or replace function public.touch_pet() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger pets_touch before update on public.pets
  for each row execute function public.touch_pet();

-- Rate-limit finder reports and push an alert to the owner's phone (ntfy).
create or replace function public.on_found_location()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  topic text;
  pname text;
  map   text;
begin
  if (select count(*) from found_locations
      where pet_id = new.pet_id and created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'Too many location reports, please try again later';
  end if;

  select ntfy_topic into topic from pet_alerts where pet_id = new.pet_id;
  if coalesce(topic, '') <> '' then
    select name into pname from pets where id = new.pet_id;
    map := format('https://maps.google.com/?q=%s,%s',
                  round(new.lat::numeric, 6), round(new.lon::numeric, 6));
    perform net.http_post(
      url     := 'https://ntfy.sh',
      body    := jsonb_build_object(
                   'topic',    topic,
                   'title',    coalesce(nullif(pname, ''), 'Your pet') || ' was found!',
                   'message',  format('Someone scanned the tag and shared their location (accurate to about %s m). Tap to open the map.',
                                      coalesce(round(new.accuracy)::text, '?')),
                   'click',    map,
                   'priority', 5,
                   'tags',     jsonb_build_array('dog', 'round_pushpin'),
                   'actions',  jsonb_build_array(jsonb_build_object('action', 'view', 'label', 'Open map', 'url', map))
                 ),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
  return new;
end $$;

create trigger found_location_alert before insert on public.found_locations
  for each row execute function public.on_found_location();

-- ---------- security rules (row level security) ---------------------------

alter table public.pets            enable row level security;
alter table public.pet_editors     enable row level security;
alter table public.pet_alerts      enable row level security;
alter table public.found_locations enable row level security;

create policy "anyone can view pet profiles" on public.pets
  for select using (true);
create policy "editors can update their pet" on public.pets
  for update to authenticated using (public.is_pet_editor(id)) with check (public.is_pet_editor(id));

create policy "editors see co-owners" on public.pet_editors
  for select to authenticated using (public.is_pet_editor(pet_id));
create policy "editors add co-owners" on public.pet_editors
  for insert to authenticated with check (public.is_pet_editor(pet_id));
create policy "editors remove co-owners" on public.pet_editors
  for delete to authenticated using (public.is_pet_editor(pet_id));

create policy "editors see alert settings" on public.pet_alerts
  for select to authenticated using (public.is_pet_editor(pet_id));
create policy "editors change alert settings" on public.pet_alerts
  for update to authenticated using (public.is_pet_editor(pet_id)) with check (public.is_pet_editor(pet_id));

create policy "anyone can share a location" on public.found_locations
  for insert with check (true);
create policy "editors see shared locations" on public.found_locations
  for select to authenticated using (public.is_pet_editor(pet_id));
create policy "editors delete shared locations" on public.found_locations
  for delete to authenticated using (public.is_pet_editor(pet_id));

grant select on public.pets to anon, authenticated;
grant update on public.pets to authenticated;
grant select, insert, delete on public.pet_editors to authenticated;
grant select, update on public.pet_alerts to authenticated;
grant insert on public.found_locations to anon, authenticated;
grant select, delete on public.found_locations to authenticated;
grant execute on function public.is_pet_editor(uuid) to anon, authenticated;

-- ---------- photo storage ----------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-photos', 'pet-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "editors upload pet photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pet-photos'
              and public.is_pet_editor(((storage.foldername(name))[1])::uuid));
create policy "editors delete pet photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pet-photos'
         and public.is_pet_editor(((storage.foldername(name))[1])::uuid));

-- ---------- your pet ---------------------------------------------------------
-- Change YOUR-EMAIL@example.com below. To add a co-owner now, copy the
-- marked line and put their email in it (or add them later on the edit page).

with new_pet as (
  insert into public.pets (
    slug, name, breed, description, age, gender, weight,
    owner1_name, owner1_phone, home_area,
    behaviour, good_with_kids, good_with_dogs, good_with_cats,
    allergies, medicine, neutered,
    vet_name, vet_phone, vet_license, microchip, rabies_id
  ) values (
    'muriel', 'Muriel Ornacia', 'French Bulldog',
    '2.5 year old. Extreme allergies. Medication needed daily. Grey fur with light tan anterior stripes.',
    '4', 'Female', '25lb',
    'Kiki', '+1 9175197678', 'Anaheim, CA 92801',
    'Friendly lover of all animals and children. Extremely allergic to grass and chicken.',
    'Yes', 'Yes', 'Yes',
    'Chicken, cats, grass', 'Cytopoint, Apoquel', 'Yes',
    'Anaheim Animal Hospital', '+1 (714) 527-9292', 'None', 'None', '2305-23'
  )
  returning id
),
editors as (
  insert into public.pet_editors (pet_id, email)
  select id, lower('YOUR-EMAIL@example.com') from new_pet            -- ← your login email
  -- union all select id, lower('CO-OWNER@example.com') from new_pet  -- ← co-owner (optional)
  returning pet_id
)
insert into public.pet_alerts (pet_id) select id from new_pet;

-- pex32: learned affinity, seen history, hides, venue follows and the sensitive list
-- (docs/product/20, parts 4, 6 and 7).
--
-- Rules this file keeps:
--   * The switch (app_config ranking.affinity, "enabled") ships OFF. While it is off, or while the
--     person's latest personalisation answer is not a yes, nothing is read and nothing is learned.
--   * A "no" or a withdrawal deletes the person's learned affinity and seen history in the same
--     transaction. Their saves, Takes, RSVPs, follows and hides stay: they are their own records.
--   * Nothing sensitive is learned. An item that touches the sensitive list teaches nothing at all.
--   * What a person asked is read from the parsed request only, never from the words they typed.
--   * Positions and distances are not stored. Friends are not learned.

-- Settings ---------------------------------------------------------------------------------------
-- Matching on the sensitive list is by whole words, with simple endings both ways (see
-- ranking.is_sensitive): "church" matches the subcategory "church_cathedral" and the word "churches",
-- and "ministries" matches "ministry". `never_tags` are words that are never
-- learned as a taste tag, though the item they sit on may teach other things. A word list cannot
-- catch everything, so a tag is also learned only from the shared vocabulary or the categories.
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'ranking.affinity',
   '{"enabled":false,"half_life_days":90,"full_at":3,"lift":0.3,
     "weights":{"save":1,"take_good":1.5,"take_ok":0.3,"take_bad":-1,"plan_win":1,"rsvp":1,"visit":0.8,"follow":2,"hide":-1.5,"ask":0.3},
     "target_weights":{"place":1,"organiser":1,"tag":1,"category":0.5,"area":0.25}}', false,
   'pex32. Learned affinity. OFF until the advocate has checked the consent words (decision D7).'),
  ('global', 'ranking.sensitive',
   '{"terms":{
      "faith":["halal","kosher","jain","hindu vegetarian","no pork","pork free","church","chapel","cathedral","parish","mosque","masjid","temple","mandir","gurdwara","synagogue","shrine","monastery","convent","place of worship","worship","religious","religion","faith","gospel","christian","catholic","anglican","adventist","pentecostal","baptist","presbyterian","methodist","muslim","islamic","islam","hindu","sikh","jewish","buddhist","bahai","ministries","crusade","prayer","bible","fellowship","pastor","sunday service","quran","koran","iftar","ramadan","eid","diwali","kanisa","msikiti","ibada","injili","jesus","christ","kristo","yesu","mungu","holy","mass","basilica","kingdom hall","jehovah","allah","imam","sheikh","madrasa","jumuah","jumma","taraweeh","puja","pooja","satsang","kirtan","bhajan","aarti","navratri","ashram","guru nanak","vaisakhi","hanukkah","shabbat","sabbath","ismaili","bohra","jamatkhana","jamat khana","bishop","askofu","apostle","evangelist","evangelical","evangelism","revival","sermon","baptism","devotional","praise","sifa","maombi","kesha","ministry","worshipper","worshipping","idd","idd ul fitr","ramadhan","maulidi","maulid","qaswida","holi","prophet","prophetic"],
      "health":["clinic","hospital","medical","health centre","health center","pharmacy","doctor","dentist","therapy","therapist","counselling","counseling","mental health","psychologist","psychiatrist","psychiatry","psychotherapy","physiotherapy","dialysis","hospice","family planning","abortion","rehab","rehabilitation","recovery","sobriety","sober","addiction","alcohol free","no alcohol","hiv","cancer","diabetic","diabetes","gluten free","dairy free","lactose free","nut free","sugar free","low sugar","fertility","maternity","pregnancy","disability","kliniki","hospitali","chemist","vct","dispensary","zahanati","nursing home","antenatal","postnatal","ukimwi","arv","tb","hpv","depression","anxiety","autism","disabled","optician","adhd","sickle cell"],
      "sex":["lgbt","lgbtq","lgbtqi","lgbtqia","gay","lesbian","queer","bisexual","transgender","pride","drag","adult","adult entertainment","gentlemens club","gentlemen s club","strip club","stripper","sex","sexual","swinger","fetish","erotic","burlesque","intersex","nonbinary","non binary","trans","bdsm","kink","lgbtiq","pansexual","asexual","kuchu","sapphic","msm"],
      "ethnic":["ethnic","tribal","tribe","clan","diaspora","community association","community group","cultural association","welfare association","kikuyu","gikuyu","agikuyu","luo","luhya","luyha","abaluhya","kalenjin","kamba","akamba","kisii","abagusii","gusii","meru","ameru","embu","maasai","masai","somali","taita","taveta","mijikenda","giriama","digo","pokomo","turkana","samburu","borana","boran","rendille","gabra","orma","oromo","kuria","teso","iteso","pokot","nandi","kipsigis","tugen","marakwet","keiyo","ogiek","sengwer","el molo","nubian","gujarati","punjabi","goan","samaj","luyia","abaluyia","bukusu","maragoli","dholuo","kikamba","ekegusii","gema","wakamba","wakikuyu","waluo","waluhya","wameru","wamaasai"],
      "politics":["politics","political","election","electoral","political rally","campaign rally","manifesto","protest","activism","activist","siasa","maandamano","odm","orange democratic movement","uda","united democratic alliance","jubilee","wiper","wdm","anc","ford kenya","kanu","narc","dap k","pnu","dcp","safina","roots party","azimio","kenya kwanza","democratic party","political party","linda mwananchi","finance bill","saba saba","occupy parliament","aspirant","bunge","rejectfinancebill","gen z"]
    },
    "never_tags":["vegetarian","vegan","pescatarian","wheelchair access"]}', false,
   'pex32. Affinity never learns these and personal reasons never name them. The advocate checks the first list with the consent words.')
on conflict (scope, key) do nothing;

-- The person's own choices ------------------------------------------------------------------------
-- "Not for me" and hides. activity_id has no foreign key until things to do exist (pex20).
create table public.item_hides (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  place_id     uuid references public.places (id) on delete cascade,
  event_id     uuid references public.events (id) on delete cascade,
  activity_id  uuid,
  created_at   timestamptz not null default now(),
  check (num_nonnulls(place_id, event_id, activity_id) = 1)
);
create unique index item_hides_place_key on public.item_hides (user_id, place_id) where place_id is not null;
create unique index item_hides_event_key on public.item_hides (user_id, event_id) where event_id is not null;
create unique index item_hides_activity_key on public.item_hides (user_id, activity_id) where activity_id is not null;
create index item_hides_place_idx on public.item_hides (place_id) where place_id is not null;
create index item_hides_event_idx on public.item_hides (event_id) where event_id is not null;

create table public.place_follows (
  user_id     uuid not null references public.users (id) on delete cascade,
  place_id    uuid not null references public.places (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, place_id)
);
create index place_follows_place_idx on public.place_follows (place_id);

-- A person may read their own rows. Only the service (the API) writes.
alter table public.item_hides    enable row level security;
alter table public.place_follows enable row level security;
revoke all on public.item_hides, public.place_follows from anon, authenticated;
grant select on public.item_hides, public.place_follows to authenticated;
grant select, insert, update, delete on public.item_hides, public.place_follows to service_role;
create policy item_hides_own on public.item_hides for select to authenticated using (user_id = auth.uid());
create policy place_follows_own on public.place_follows for select to authenticated using (user_id = auth.uid());

-- What is learned and what was shown ---------------------------------------------------------------
-- Schema ranking: no role has a right on these tables. The service key goes through the functions.
create table ranking.affinity (
  user_id      uuid not null references public.users (id) on delete cascade,
  target_kind  text not null check (target_kind in ('category', 'tag', 'place', 'organiser', 'area')),
  target_key   text not null check (target_key <> ''),
  place_id     uuid references public.places (id) on delete cascade,
  area_id      uuid references public.areas (id) on delete cascade,
  score        real not null check (score between -1 and 1),
  learned_at   timestamptz not null default now(),
  primary key (user_id, target_kind, target_key),
  check ((target_kind = 'place') = (place_id is not null)),
  check ((target_kind = 'area') = (area_id is not null))
);
create index affinity_place_idx on ranking.affinity (place_id) where place_id is not null;
create index affinity_area_idx on ranking.affinity (area_id) where area_id is not null;
create index affinity_organiser_idx on ranking.affinity (target_key) where target_kind = 'organiser';

-- One row per person and item shown, kept 30 days (the sweep is the worker's job).
create table ranking.item_seen (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users (id) on delete cascade,
  place_id       uuid references public.places (id) on delete cascade,
  event_id       uuid references public.events (id) on delete cascade,
  activity_id    uuid,
  last_shown_at  timestamptz not null default now(),
  check (num_nonnulls(place_id, event_id, activity_id) = 1)
);
create unique index item_seen_place_key on ranking.item_seen (user_id, place_id) where place_id is not null;
create unique index item_seen_event_key on ranking.item_seen (user_id, event_id) where event_id is not null;
create unique index item_seen_activity_key on ranking.item_seen (user_id, activity_id) where activity_id is not null;
create index item_seen_place_idx on ranking.item_seen (place_id) where place_id is not null;
create index item_seen_event_idx on ranking.item_seen (event_id) where event_id is not null;
create index item_seen_age_idx on ranking.item_seen (last_shown_at);

alter table ranking.affinity  enable row level security;
alter table ranking.item_seen enable row level security;
revoke all on ranking.affinity, ranking.item_seen from public, anon, authenticated, service_role;

-- Off means not processed: whoever writes, a row for a person whose latest answer is not a yes is
-- dropped. The lock is the one a new consent answer takes, so a write and a "no" cannot pass each other.
create or replace function private.pex32_only_with_consent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_personalisation(new.user_id);
  if not private.personalisation_on(new.user_id) then
    return null;
  end if;
  return new;
end $$;
revoke execute on function private.pex32_only_with_consent() from public, anon, authenticated, service_role;
create trigger affinity_only_with_consent before insert or update on ranking.affinity
  for each row execute function private.pex32_only_with_consent();
create trigger item_seen_only_with_consent before insert or update on ranking.item_seen
  for each row execute function private.pex32_only_with_consent();

-- A "no" or a withdrawal deletes what was learned and what was shown, in the same transaction.
-- (Named to run after consents_personalisation_copy.)
create or replace function private.pex32_forget() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_personalisation(new.user_id);
  if not new.granted or not private.personalisation_on(new.user_id) then
    delete from ranking.affinity where user_id = new.user_id;
    delete from ranking.item_seen where user_id = new.user_id;
  end if;
  return null;
end $$;
revoke execute on function private.pex32_forget() from public, anon, authenticated, service_role;
create trigger consents_pex32_forget after insert on public.consents
  for each row when (new.type = 'personalisation') execute function private.pex32_forget();

-- Rows that point at a removed item go with it --------------------------------------------------------
-- A hard delete cascades. A removal keeps the listing row, so these triggers do the same work.
create or replace function private.pex32_place_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.item_hides where place_id = new.id;
  delete from public.place_follows where place_id = new.id;
  delete from ranking.item_seen where place_id = new.id;
  delete from ranking.affinity where place_id = new.id;
  return null;
end $$;
revoke execute on function private.pex32_place_removed() from public, anon, authenticated, service_role;
create trigger places_pex32_removed after update of listing_status on public.places
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function private.pex32_place_removed();

-- For events also: an organiser's name that no live event holds any more (removed, purged or
-- corrected) is not kept as a learned target.
create or replace function private.pex32_event_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  gone boolean := tg_op = 'DELETE';
  org text := ranking.norm(old.organiser_name);
begin
  if not gone and new.listing_status = 'removed' and old.listing_status is distinct from 'removed' then
    gone := true;
    delete from public.item_hides where event_id = new.id;
    delete from ranking.item_seen where event_id = new.id;
  end if;
  if org <> '' and (gone or new.organiser_name is distinct from old.organiser_name)
     and not exists (select 1 from public.events e
                      where e.listing_status = 'live' and e.organiser_name is not null
                        and ranking.norm(e.organiser_name) = org) then
    delete from ranking.affinity where target_kind = 'organiser' and target_key = org;
  end if;
  return null;
end $$;
revoke execute on function private.pex32_event_changed() from public, anon, authenticated, service_role;
create trigger events_pex32_changed after update of listing_status, organiser_name on public.events
  for each row when (old.listing_status is distinct from new.listing_status
                     or old.organiser_name is distinct from new.organiser_name)
  execute function private.pex32_event_changed();
create trigger events_pex32_deleted after delete on public.events
  for each row when (old.organiser_name is not null) execute function private.pex32_event_changed();

-- The sensitive list -------------------------------------------------------------------------------
-- True when any word or phrase given is on the list. With no list to read, everything counts as
-- sensitive: nothing is learned rather than something that should not be.
create or replace function ranking.is_sensitive(words text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  with terms as (
    select ranking.norm(t.term) as term
      from jsonb_each(coalesce(private.config_value('ranking.sensitive') -> 'terms', '{}'::jsonb)) g,
           jsonb_array_elements_text(g.value) t(term)
  ),
  -- Every spelling that counts for a term. Only the last word of a phrase changes.
  forms as (
    select f.form
      from terms
     cross join lateral (select length(regexp_replace(terms.term, '^.* ', '')) as last_len) l
     cross join lateral (
       -- The word given is longer than the term. er, ers and ing only on terms of four letters or more.
       select terms.term || x.suffix as form
         from unnest(array['', 's', 'es', 'er', 'ers', 'ing']) x(suffix)
        where x.suffix in ('', 's', 'es') or l.last_len >= 4
       union all
       select regexp_replace(terms.term, 'y$', 'ies') where terms.term ~ 'y$'
       union all
       select regexp_replace(terms.term, 'ies$', 'y') where terms.term ~ 'ies$'
       union all
       -- The word given is shorter than the term. A short stem is not cut: it is often another word
       -- ("swinger" is not "swing", "queer" is not "que").
       select left(terms.term, -length(y.suffix))
         from (values ('s', 5), ('es', 5), ('er', 6), ('ers', 6), ('ing', 6)) y(suffix, shortest)
        where right(terms.term, length(y.suffix)) = y.suffix and l.last_len - length(y.suffix) >= y.shortest
     ) f
     where terms.term <> ''
  ),
  given as materialized (
    select ' ' || ranking.norm(w) || ' ' as text from unnest(words) w
  )
  select not exists (select 1 from terms where term <> '')
      or exists (select 1 from given, forms where strpos(given.text, ' ' || forms.form || ' ') > 0)
$$;

create or replace function ranking.never_tag(word text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from jsonb_array_elements_text(coalesce(private.config_value('ranking.sensitive') -> 'never_tags', '[]'::jsonb)) t(term)
     where ranking.norm(t.term) = ranking.norm(word))
$$;

-- A word may be learned as a tag only when it is a shared tag or a category: free text that someone
-- listing an event typed never becomes a stored target. It must also pass both lists above.
create or replace function ranking.learnable_tag(word text) returns boolean
language sql stable security definer set search_path = '' as $$
  select ranking.norm(word) <> ''
     and (exists (select 1 from public.tags t where t.status = 'shared' and ranking.norm(t.slug) = ranking.norm(word))
          or (public.is_category(ranking.norm(word)) and ranking.norm(word) <> 'other'))
     and not ranking.never_tag(word)
     and not ranking.is_sensitive(array[word])
$$;

-- Every word that says what a place is: its name, category, subcategory and all its tags.
create or replace function ranking.place_words(p uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select array[pl.name, pl.category, pl.subcategory]
         || coalesce((select array_agg(t.slug) from public.place_tags pt join public.tags t on t.id = pt.tag_id
                       where pt.place_id = pl.id), '{}'::text[])
    from public.places pl where pl.id = p
$$;

create or replace function ranking.event_words(e uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select array[ev.title, ev.category, ev.organiser_name, ev.venue_text]
         || ev.subcategories || ev.performers
         || coalesce(ranking.place_words(ev.place_id), '{}'::text[])
    from public.events ev where ev.id = e
$$;

-- An organiser is sensitive when their name is, or any event of theirs on record is, listed now or not.
create index events_organiser_norm_pex32_idx on public.events (ranking.norm(organiser_name))
  where organiser_name is not null;

create or replace function ranking.organiser_sensitive(organiser text) returns boolean
language sql stable security definer set search_path = '' as $$
  select ranking.is_sensitive(array[organiser])
      or exists (select 1 from public.events e
                  where e.organiser_name is not null
                    and ranking.norm(e.organiser_name) = ranking.norm(organiser)
                    and ranking.is_sensitive(ranking.event_words(e.id)))
$$;

-- What one place or event can teach, or null when it may teach nothing (removed, or sensitive).
create or replace function ranking.affinity_item(p_place uuid, p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  pl public.places;
  ev public.events;
  cat text;
  tags text[];
  area uuid;
  org text;
begin
  if p_event is not null then
    select * into ev from public.events where id = p_event and listing_status <> 'removed';
    if not found or ranking.is_sensitive(ranking.event_words(ev.id)) then
      return null;
    end if;
    -- A removed venue teaches nothing about itself.
    select * into pl from public.places where id = ev.place_id and listing_status <> 'removed';
    cat := ev.category;
    tags := ev.subcategories;
    area := coalesce(pl.area_id, (select d.area_id from ranking.event_docs d where d.event_id = ev.id));
    org := nullif(ranking.norm(ev.organiser_name), '');
    if org is not null and ranking.organiser_sensitive(ev.organiser_name) then
      org := null;
    end if;
  else
    select * into pl from public.places where id = p_place and listing_status <> 'removed';
    if not found or ranking.is_sensitive(ranking.place_words(pl.id)) then
      return null;
    end if;
    cat := pl.category;
    tags := array[pl.subcategory]
            || coalesce((select array_agg(t.slug) from public.place_tags pt join public.tags t on t.id = pt.tag_id
                          where pt.place_id = pl.id and t.status <> 'rejected' and pt.weight > 0), '{}'::text[]);
    area := pl.area_id;
  end if;
  return jsonb_build_object(
    'categories', case when cat is null or cat = 'other' then '[]'::jsonb else jsonb_build_array(cat) end,
    'tags', coalesce((select jsonb_agg(distinct ranking.norm(t)) from unnest(tags) t
                       where ranking.learnable_tag(t)), '[]'::jsonb),
    'placeId', pl.id,
    'organiser', org,
    'areaId', area);
end $$;

-- Re-learn: read ------------------------------------------------------------------------------------
-- The one person's own records, as facts the learner may use. Nothing is read unless the switch is
-- on and the person's latest answer is a yes.
create or replace function ranking.affinity_inputs(person uuid, as_of timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg jsonb := private.config_value('ranking.affinity');
  items jsonb;
  asks jsonb;
begin
  if coalesce(cfg -> 'enabled', 'false'::jsonb) <> 'true'::jsonb then
    return jsonb_build_object('state', 'switch_off');
  end if;
  if not exists (select 1 from public.users u where u.id = person and u.deleted_at is null and u.status <> 'deletion_pending') then
    return jsonb_build_object('state', 'no_person');
  end if;
  if not private.personalisation_on(person) then
    return jsonb_build_object('state', 'consent_off');
  end if;

  with raw as (
    select 'save' as signal, s.created_at as at, s.place_id, s.event_id, '{}'::text[] as words
      from public.saves s where s.user_id = person and s.collection_id is null
    union all
    select case when k.overall >= 4 then 'take_good' when k.overall <= 2.5 then 'take_bad' else 'take_ok' end,
           k.created_at, k.place_id, k.event_id, k.tags
      from public.takes k
     where k.author_id = person and k.deleted_at is null and k.status <> 'removed' and not k.is_safety_report
    union all
    -- A Plan the person is in that settled on this item: an RSVP on an RSVP plan, else a plan win.
    select case when p.shape = 'rsvp' then 'rsvp' else 'plan_win' end,
           coalesce((select max(r.created_at) from public.plan_results r where r.plan_id = p.id), m.answered_at, p.created_at),
           pi.place_id, pi.event_id, '{}'::text[]
      from public.plan_members m
      join public.plans p on p.id = m.plan_id and p.kind = 'plan' and p.status in ('locked', 'booking', 'booked', 'happened')
      join public.pitches pi on pi.id = p.decided_pitch_id
     where m.user_id = person and m.state = 'in' and m.join_approved
    union all
    -- A party answered "going", where the party settled on a listed place or event.
    select 'rsvp', r.created_at, pi.place_id, pi.event_id, '{}'::text[]
      from public.party_rsvps r
      join public.plans p on p.id = r.plan_id and p.status <> 'cancelled'
      join public.pitches pi on pi.id = p.decided_pitch_id
     where r.user_id = person and r.answer = 'going' and not r.declined
    union all
    -- A visit is a day only.
    select 'visit', v.visit_date::timestamp at time zone 'UTC', v.place_id, v.event_id, '{}'::text[]
      from public.visits v where v.user_id = person
    union all
    select 'follow', f.created_at, f.place_id, null::uuid, '{}'::text[]
      from public.place_follows f where f.user_id = person
    union all
    select 'hide', h.created_at, h.place_id, h.event_id, '{}'::text[]
      from public.item_hides h where h.user_id = person and h.activity_id is null
  )
  select coalesce(jsonb_agg(x.facts || jsonb_build_object('signal', raw.signal, 'at', raw.at)
                            order by raw.at, raw.signal, raw.place_id, raw.event_id), '[]'::jsonb)
    into items
    from raw
    cross join lateral (select ranking.affinity_item(raw.place_id, raw.event_id) as facts) x
   where raw.at <= as_of and x.facts is not null
     -- The person's own tags on a Take can make it sensitive too.
     and (cardinality(raw.words) = 0 or not ranking.is_sensitive(raw.words));

  -- What they asked: the parsed request only. A request that names a diet, an allergy or no alcohol,
  -- or any word on the sensitive list, teaches nothing.
  with parsed as (
    select r.started_at as at, r.parsed_intent as q,
           array(select jsonb_array_elements_text(case when jsonb_typeof(r.parsed_intent -> 'categories') = 'array'
                                                       then r.parsed_intent -> 'categories' else '[]'::jsonb end)) as categories,
           array(select jsonb_array_elements_text(case when jsonb_typeof(r.parsed_intent -> 'tags') = 'array'
                                                       then r.parsed_intent -> 'tags' else '[]'::jsonb end)) as tags
      from public.agent_runs r
     where r.user_id = person and r.agent = 'finder' and r.started_at <= as_of
       and r.parsed_intent ->> 'topic' = 'going_out'
       and coalesce(r.parsed_intent -> 'diet', '[]'::jsonb) = '[]'::jsonb
       and coalesce(r.parsed_intent -> 'allergies', '[]'::jsonb) = '[]'::jsonb
       and coalesce(r.parsed_intent -> 'noAlcohol', 'false'::jsonb) = 'false'::jsonb
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'signal', 'ask', 'at', p.at,
           'categories', coalesce((select jsonb_agg(distinct c) from unnest(p.categories) c
                                    where public.is_category(c) and c <> 'other'), '[]'::jsonb),
           'tags', coalesce((select jsonb_agg(distinct ranking.norm(t)) from unnest(p.tags) t
                              where ranking.learnable_tag(t)), '[]'::jsonb),
           'areaId', (select a.id from public.areas a
                       where ranking.norm(p.q ->> 'area') <> ''
                         and ranking.norm(p.q ->> 'area') in
                             (select ranking.norm(n) from unnest(array[a.slug, a.name] || a.aliases) n)
                       order by a.id limit 1)
         ) order by p.at), '[]'::jsonb)
    into asks
    from parsed p
   where not ranking.is_sensitive(p.categories || p.tags || array[p.q ->> 'venueName']);

  return jsonb_build_object('state', 'ok', 'settings', cfg, 'signals', items || asks);
end $$;

-- Re-learn: write -----------------------------------------------------------------------------------
-- Replaces the person's affinity in one transaction and returns the number of rows written, or null
-- when nothing may be written (switch off, no consent, account going). Each target is checked again
-- here: never a sensitive one, never a removed place.
create or replace function ranking.replace_affinity(person uuid, targets jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  perform private.lock_personalisation(person);
  if coalesce(private.config_value('ranking.affinity') -> 'enabled', 'false'::jsonb) <> 'true'::jsonb
     or not private.personalisation_on(person)
     or not exists (select 1 from public.users u where u.id = person and u.deleted_at is null and u.status <> 'deletion_pending') then
    return null;
  end if;
  -- Hold the places named, so a removal cannot slip between the check and the write.
  perform 1 from public.places p
    where p.id in (select (t ->> 'key')::uuid from jsonb_array_elements(targets) t where t ->> 'kind' = 'place')
    for share;

  delete from ranking.affinity where user_id = person;
  with t as (
    select x.kind, x.key, least(1, greatest(-1, x.score)) as score
      from jsonb_to_recordset(targets) as x(kind text, key text, score real)
     where x.key is not null and x.score is not null
  )
  insert into ranking.affinity (user_id, target_kind, target_key, place_id, area_id, score)
  select person, t.kind, t.key,
         case when t.kind = 'place' then t.key::uuid end,
         case when t.kind = 'area' then t.key::uuid end,
         t.score
    from t
   where case t.kind
           when 'category' then public.is_category(t.key) and t.key <> 'other' and not ranking.is_sensitive(array[t.key])
           when 'tag' then ranking.learnable_tag(t.key)
           when 'place' then exists (select 1 from public.places p where p.id = t.key::uuid and p.listing_status <> 'removed')
                             and not ranking.is_sensitive(ranking.place_words(t.key::uuid))
           when 'organiser' then exists (select 1 from public.events e
                                          where e.listing_status = 'live' and e.organiser_name is not null
                                            and ranking.norm(e.organiser_name) = t.key)
                                 and not ranking.organiser_sensitive(t.key)
           when 'area' then exists (select 1 from public.areas a where a.id = t.key::uuid)
           else false
         end;
  get diagnostics n = row_count;
  return n;
end $$;

-- Read for ordering -----------------------------------------------------------------------------------
-- What a request orders with. No stored score comes out unless the switch and the person's answer
-- are both on.
create or replace function ranking.affinity_of(person uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (
    select private.config_value('ranking.affinity') as settings, private.personalisation_on(person) as consent
  )
  select jsonb_build_object(
    'settings', s.settings,
    'consent', s.consent,
    'affinity', case when s.consent and s.settings -> 'enabled' = 'true'::jsonb then
        coalesce((select jsonb_agg(jsonb_build_object('kind', a.target_kind, 'key', a.target_key, 'score', a.score)
                                   order by a.target_kind, a.target_key)
                    from ranking.affinity a where a.user_id = person), '[]'::jsonb)
      else '[]'::jsonb end)
    from s
$$;

revoke execute on function ranking.is_sensitive(text[]), ranking.never_tag(text), ranking.learnable_tag(text), ranking.place_words(uuid),
  ranking.event_words(uuid), ranking.organiser_sensitive(text), ranking.affinity_item(uuid, uuid),
  ranking.affinity_inputs(uuid, timestamptz), ranking.replace_affinity(uuid, jsonb), ranking.affinity_of(uuid)
  from public, anon, authenticated, service_role;
grant execute on function ranking.affinity_inputs(uuid, timestamptz), ranking.replace_affinity(uuid, jsonb),
  ranking.affinity_of(uuid) to service_role;

-- Data export ---------------------------------------------------------------------------------------
-- private.user_linked_rows is the definition from 20261130100800_b08_09_data_jobs.sql, copied whole,
-- with the two ranking tables added. (item_hides and place_follows point at public.users, so
-- private.user_columns already covers them.)
create or replace function private.user_linked_rows(p_user uuid)
returns table (section text, rows jsonb)
language sql stable security definer set search_path = '' as $$
  select 'ask_texts', coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.ask_texts a
    join public.agent_runs r on r.id = a.run_id where r.user_id = p_user
  union all
  select 'whatsapp_messages', coalesce(jsonb_agg(to_jsonb(m)), '[]') from public.whatsapp_messages m
    join public.whatsapp_contacts c on c.id = m.contact_id where c.user_id = p_user
  union all
  select 'take_media', coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.take_media t
    join public.takes k on k.id = t.take_id where k.author_id = p_user
  union all
  select 'collection_items', coalesce(jsonb_agg(to_jsonb(i)), '[]') from public.collection_items i
    join public.collections c on c.id = i.collection_id where c.owner_id = p_user
  union all
  select 'refunds', coalesce(jsonb_agg(to_jsonb(f)), '[]') from public.refunds f
    join public.payment_intents i on i.id = f.intent_id where i.payer_id = p_user
  union all
  select 'payment_events', coalesce(jsonb_agg(jsonb_build_object('intent_id', e.intent_id, 'kind', e.kind,
           'raw_result_code', e.raw_result_code, 'created_at', e.created_at)), '[]')
    from public.payment_events e join public.payment_intents i on i.id = e.intent_id where i.payer_id = p_user
  union all
  select 'ranking.affinity', coalesce(jsonb_agg(to_jsonb(a) order by a.target_kind, a.target_key), '[]')
    from ranking.affinity a where a.user_id = p_user
  union all
  select 'ranking.item_seen', coalesce(jsonb_agg(to_jsonb(s) order by s.last_shown_at), '[]')
    from ranking.item_seen s where s.user_id = p_user
$$;

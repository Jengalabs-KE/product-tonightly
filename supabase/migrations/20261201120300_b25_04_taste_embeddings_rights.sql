-- B25 search, feeds and ranking v1, part 4: taste from onboarding, the embeddings store, and rights.

-- Taste from onboarding picks ------------------------------------------------------------------------
-- packages/ranking turns the 3-tap persona start (P1) and the taste tiles (A6) into category weights
-- and top tags; the API stores them here for the person. A profile already learned from what the
-- person did is never replaced by onboarding answers unless `replace_learned` is true (the person
-- redoes onboarding from Settings). Weights are clamped to -1..1; unknown categories are refused.

create or replace function ranking.set_onboarding_taste(person uuid, category_weights jsonb, top_tags text[],
                                                       replace_learned boolean default false)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  bad text;
  cw jsonb;
begin
  if person is null or not exists (select 1 from public.users where id = person) then
    raise exception 'unknown person' using errcode = 'foreign_key_violation';
  end if;
  if jsonb_typeof(coalesce(category_weights, '{}'::jsonb)) <> 'object' then
    raise exception 'category_weights must be an object' using errcode = 'invalid_parameter_value';
  end if;
  select k into bad from jsonb_object_keys(coalesce(category_weights, '{}'::jsonb)) k where not public.is_category(k) limit 1;
  if bad is not null then
    raise exception 'unknown category %', bad using errcode = 'invalid_parameter_value';
  end if;
  select coalesce(jsonb_object_agg(e.key, greatest(-1, least(1, (e.value #>> '{}')::real))), '{}'::jsonb) into cw
    from jsonb_each(coalesce(category_weights, '{}'::jsonb)) e where jsonb_typeof(e.value) = 'number';
  insert into public.taste_profiles as t (user_id, category_weights, top_tags, source)
  values (person, cw, array(select distinct left(lower(btrim(x)), 40) from unnest(coalesce(top_tags, '{}')) x
                            where btrim(x) ~ '^[a-z0-9 -]{2,40}$' limit 20), 'onboarding')
  on conflict (user_id) do update set
    category_weights = excluded.category_weights, top_tags = excluded.top_tags, source = 'onboarding',
    -- the old vector described the old answers
    taste_vector = null, updated_at = now()
  where t.source = 'onboarding' or replace_learned;
  return found;
end $$;

-- The taste vector: the embedding of the person's picks, in the same space as the documents, so
-- taste can be matched by meaning too. Written by the embeddings job.
create or replace function ranking.set_taste_vector(person uuid, model text, embedding real[]) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if model is distinct from (private.config_value('search.embedding') ->> 'model') then
    raise exception 'embedding model % is not the one in use', model using errcode = 'invalid_parameter_value';
  end if;
  if cardinality(embedding) <> 1024 then
    raise exception 'embedding must have 1024 numbers' using errcode = 'invalid_parameter_value';
  end if;
  update public.taste_profiles set taste_vector = embedding::extensions.vector(1024)::extensions.vector, updated_at = now()
   where user_id = person and personalisation;
  return found;
end $$;

-- Embeddings ------------------------------------------------------------------------------------------
-- The job (packages/ranking, runEmbeddingJob) asks for documents whose text changed or that were
-- embedded with another model, embeds them through the provider interface, and stores them. A store
-- only lands if the document's text is still the text that was embedded and the model is the one in
-- use, so a purge or edit between the two steps never leaves an old vector behind.

create or replace function ranking.embedding_backlog(doc_kind text, max_rows integer default 200)
returns table (id uuid, text text, text_hash text)
language plpgsql stable security definer set search_path = '' as $$
declare
  model text := private.config_value('search.embedding') ->> 'model';
begin
  if doc_kind = 'place' then
    -- Live listings only: text from a hidden or removed listing is never sent to the provider.
    return query select d.place_id, d.embed_text, d.text_hash from ranking.place_docs d
      join public.places p on p.id = d.place_id and p.listing_status = 'live'
      where (d.embedded_hash is null or d.embedded_hash <> d.text_hash or d.embedding_model is distinct from model)
      order by d.refreshed_at, d.place_id limit least(greatest(max_rows, 1), 2000);
  elsif doc_kind = 'event' then
    return query select d.event_id, d.embed_text, d.text_hash from ranking.event_docs d
      join public.events e on e.id = d.event_id and e.listing_status = 'live'
      where (d.embedded_hash is null or d.embedded_hash <> d.text_hash or d.embedding_model is distinct from model)
      order by d.refreshed_at, d.event_id limit least(greatest(max_rows, 1), 2000);
  elsif doc_kind = 'taste' then
    -- Onboarding text for profiles without a vector: the person's top categories and tags as words.
    return query select t.user_id,
           concat_ws(' | ', (select string_agg(k, ', ' order by (t.category_weights ->> k)::real desc)
                             from jsonb_object_keys(t.category_weights) k where (t.category_weights ->> k)::real > 0),
                     array_to_string(t.top_tags, ', ')),
           md5(t.category_weights::text || array_to_string(t.top_tags, ','))
      from public.taste_profiles t
      where t.taste_vector is null and t.personalisation
        and (t.category_weights <> '{}'::jsonb or cardinality(t.top_tags) > 0)
      order by t.updated_at, t.user_id limit least(greatest(max_rows, 1), 2000);
  else
    raise exception 'unknown kind %', doc_kind using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- items: [{"id": "...", "text_hash": "...", "embedding": [1024 numbers]}]
create or replace function ranking.store_embeddings(doc_kind text, model text, items jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  current_model text := private.config_value('search.embedding') ->> 'model';
  n integer := 0;
begin
  if model is distinct from current_model then
    raise exception 'embedding model % is not the one in use (%)', model, current_model using errcode = 'invalid_parameter_value';
  end if;
  if jsonb_typeof(items) <> 'array' then
    raise exception 'items must be an array' using errcode = 'invalid_parameter_value';
  end if;
  if exists (select 1 from jsonb_array_elements(items) x
             where jsonb_typeof(x -> 'embedding') <> 'array' or jsonb_array_length(x -> 'embedding') <> 1024) then
    raise exception 'every embedding must have 1024 numbers' using errcode = 'invalid_parameter_value';
  end if;
  if doc_kind = 'place' then
    update ranking.place_docs d set embedding = (x ->> 'embedding')::extensions.vector(1024), embedding_model = model,
           embedded_hash = d.text_hash
      from jsonb_array_elements(items) x
     where d.place_id = (x ->> 'id')::uuid and d.text_hash = x ->> 'text_hash';
    get diagnostics n = row_count;
  elsif doc_kind = 'event' then
    update ranking.event_docs d set embedding = (x ->> 'embedding')::extensions.vector(1024), embedding_model = model,
           embedded_hash = d.text_hash
      from jsonb_array_elements(items) x
     where d.event_id = (x ->> 'id')::uuid and d.text_hash = x ->> 'text_hash';
    get diagnostics n = row_count;
  elsif doc_kind = 'taste' then
    update public.taste_profiles t set taste_vector = (x ->> 'embedding')::extensions.vector(1024)::extensions.vector, updated_at = now()
      from jsonb_array_elements(items) x
     where t.user_id = (x ->> 'id')::uuid and t.personalisation and t.taste_vector is null
       and md5(t.category_weights::text || array_to_string(t.top_tags, ',')) = x ->> 'text_hash';
    get diagnostics n = row_count;
  else
    raise exception 'unknown kind %', doc_kind using errcode = 'invalid_parameter_value';
  end if;
  return n;
end $$;

-- Changing the model in use drops every stored vector at once (they are in another space).
create or replace function ranking.on_embedding_model_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.key = 'search.embedding' and (new.value ->> 'model') is distinct from (old.value ->> 'model') then
    update ranking.place_docs set embedding = null, embedding_model = null, embedded_hash = null where embedding is not null;
    update ranking.event_docs set embedding = null, embedding_model = null, embedded_hash = null where embedding is not null;
    update public.taste_profiles set taste_vector = null where taste_vector is not null;
    delete from ranking.taste_neighbours;
  end if;
  return null;
end $$;
create trigger b25_embedding_model after update of value on public.app_config
  for each row execute function ranking.on_embedding_model_change();

-- Rights -------------------------------------------------------------------------------------------------
-- The service key (API and worker) calls these. Nothing in schema ranking is granted to the app roles.

revoke all on all tables in schema ranking from public, anon, authenticated, service_role;
revoke execute on all functions in schema ranking from public, anon, authenticated;
grant execute on function
  ranking.search(uuid, jsonb),
  ranking.feed(uuid, text, jsonb),
  ranking.refresh_dirty(integer),
  ranking.refresh_all(integer),
  ranking.refresh_momentum(timestamptz),
  ranking.release_momentum_hold(text, uuid),
  ranking.set_onboarding_taste(uuid, jsonb, text[], boolean),
  ranking.set_taste_vector(uuid, text, real[]),
  ranking.embedding_backlog(text, integer),
  ranking.store_embeddings(text, text, jsonb),
  ranking.refresh_taste_neighbours(uuid, integer)
to service_role;

-- Settings and vocabulary for packages/ranking -----------------------------------------------------------
-- The mix rules run in TypeScript; their numbers live here with the weights.
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'ranking.mix', '{"page":10,"for_you":{"min_new_to_you":2,"max_events":2,"max_lists":1,"min_new_places":1,"min_outside_top3":1},"friends":{"max_per_author":3},"nearby":{"min_new_places":1},"this_weekend":{"min_outside_top3":1}}', false,
   'B25. docs/product/05 mix rules, per page of 10 cards.')
on conflict (scope, key) do nothing;

create or replace function ranking.settings(city text default 'nairobi') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mix', private.config_value('ranking.mix', c.id),
    'feeds', private.config_value('ranking.feeds', c.id),
    'embedding', private.config_value('search.embedding', c.id),
    'city', jsonb_build_object('id', c.id, 'slug', c.slug, 'time_zone', c.time_zone, 'currency', c.currency))
  from public.cities c where c.slug = city
$$;

-- Words the query parser knows: areas (with aliases), tags, categories and the subcategories in use.
create or replace function ranking.vocabulary(city text default 'nairobi') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'slug', a.slug, 'name', a.name, 'aliases', to_jsonb(a.aliases)) order by a.slug), '[]')
                from public.areas a join public.cities c on c.id = a.city_id where c.slug = city),
    'tags', (select coalesce(jsonb_agg(jsonb_build_object('slug', t.slug, 'label', t.label, 'group', t.tag_group) order by t.slug), '[]')
               from public.tags t where t.status = 'shared'),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('slug', k.slug, 'name', k.name) order by k.position), '[]')
                     from public.categories k where k.is_top_level),
    'subcategories', (select coalesce(jsonb_agg(s.subcategory order by s.n desc, s.subcategory), '[]')
                        from (select p.subcategory, count(*) as n from public.places p join public.cities c on c.id = p.city_id
                              where c.slug = city and p.listing_status = 'live' and p.subcategory is not null
                              group by p.subcategory having count(*) >= 2 order by count(*) desc limit 400) s))
$$;

grant execute on function ranking.settings(text), ranking.vocabulary(text) to service_role;

-- optout-p1: one rule for "is this link the one that was opted out?".
--
-- An opt-out (public.source_optouts, scope url, domain or handle) is often typed a little differently from
-- the link we hold. These now count as the same link everywhere: http or https, with or without `www.` or
-- `m.`, capitals, a last slash, a `#...` part, and tracking parameters (utm_*, igsh, fbclid, gclid). A
-- parameter that names the page (?id=7) is kept. private.admin_add_optout stores patterns in lower case,
-- so links are compared without case.
--
-- The same rule in Python is services/discovery/src/discovery/optout_link.py. Both are tested against
-- services/discovery/tests/fixtures/optout_links.json: change one and you must change the other.
--
-- Additive: new functions, and the functions that compare links are replaced by ones that use them. No
-- stored row is read or written here; an opt-out that is already stored works because it is compared by
-- the new rule when it is read. Safe to run again.

-- 1. The rule ---------------------------------------------------------------------------------------------

-- The link without what does not matter. The path keeps its case; compare keys in lower case.
create or replace function private.optout_url_key(u text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select regexp_replace(regexp_replace(
           regexp_replace(regexp_replace(regexp_replace(regexp_replace(lower(split_part(b.page, '/', 1)),
             '^.*@', ''), ':(80|443)$', ''), '\.+$', ''), '^www\.', ''),
           -- `m.` is the mobile copy of the same host, but m.me and m.co.ke are hosts of their own.
           '^m\.(?=[^.]+\.[^.]+)(?!(co|com|org|net|gov|edu|ac|or|ne|go|sc|me|mil|ltd|plc|sch|nic|info|biz)\.[a-z]{2}(:|$))', ''),
           '^([a-z-]+)\.m\.(wikipedia|wikimedia)\.org(?=:|$)', '\1.\2.org')
         || coalesce('/' || nullif(rtrim(substring(b.page from '/(.*)$'), '/'), ''), '')
         || case when b.q is null then '' else
              coalesce('?' || nullif((select string_agg(p, '&' order by lower(p) collate "C")
                                        from unnest(string_to_array(b.q, '&')) p
                                       where p <> '' and p !~* '^(utm_[^=]*|igsh|igshid|fbclid|gclid)(=|$)'), ''), '') end
    from (select split_part(a.v, '?', 1) as page, substring(a.v from '\?(.*)$') as q
            from (select split_part(regexp_replace(btrim(coalesce(u, ''), E' \t\r\n'), '^([a-z][a-z0-9+.-]*:)?//', '', 'i'), '#', 1) as v) a) b
$$;
comment on function private.optout_url_key(text) is
  'optout-p1: a link without scheme, www., m., last slash, fragment and tracking parameters. The Python twin is discovery/optout_link.py.';

-- The parts below take keys that are already in lower case, so a check over many links works each key out once.

-- A url opt-out covers its page and the pages under it. One for a bare host covers the host.
create or replace function private.optout_key_covers(k text, held text) returns boolean
language sql immutable parallel safe as $$
  select k <> '' and held <> ''
     and (k = held
          or (strpos(k, '?') = 0 and (starts_with(split_part(held, '?', 1), k || '/')
                                      or (strpos(k, '/') = 0 and split_part(held, '?', 1) = k))))
$$;

-- A domain opt-out covers the host and its subdomains. Plain text, no wildcards.
create or replace function private.optout_key_in_domain(k text, held text) returns boolean
language sql immutable parallel safe as $$
  select substring(k from '^[^/?:]*') <> ''
     and (substring(held from '^[^/?:]*') = substring(k from '^[^/?:]*')
          or right(substring(held from '^[^/?:]*'), length(substring(k from '^[^/?:]*')) + 1) = '.' || substring(k from '^[^/?:]*'))
$$;

-- The account named by a name or a profile link; '' when it names none.
create or replace function private.optout_key_handle(k text, any_host boolean) returns text
language sql immutable parallel safe as $$
  select case
    when strpos(k, '/') = 0 then case when strpos(k, '?') > 0 then '' else ltrim(k, '@') end
    when any_host or split_part(k, '/', 1) ~ '(^|\.)(instagram\.com|facebook\.com|tiktok\.com|x\.com|twitter\.com|threads\.net)$'
      then ltrim(substring(k from '/([^/?]*)'), '@')
    else '' end
$$;

-- The importers' test: does this opt-out name what one field of a place holds? The rule above, or the
-- opt-out sits somewhere inside the text (the older test, kept so that nothing it stops gets through).
-- One exception: a url opt-out for a page does not reach a page or account whose name only begins the
-- same. An Instagram field may hold only the name (@abc). pat and held are the lower-case texts.
create or replace function private.optout_key_hits(p_scope text, pat text, k text, held text, held_key text) returns boolean
language sql immutable parallel safe as $$
  select pat <> '' and btrim(held, E' \t\r\n') <> '' and case p_scope
    when 'url' then private.optout_key_covers(k, held_key)
      or (strpos(k, '/') > 0 and strpos(held, '/') = 0 and private.optout_key_covers(k, 'instagram.com/' || held_key))
      or (strpos(held, pat) > 0
          and ((strpos(k, '/') = 0 and strpos(k, '?') = 0) or right(pat, 1) in ('/', '?', '=', '&', '#')
               or replace(held, pat, E'\x01') ~ '\u0001(?![a-z0-9_~+@-]|[^\u0001-\u007f]|\.[a-z0-9])'))
    when 'domain' then strpos(held, pat) > 0 or private.optout_key_covers(k, held_key)
      or (strpos(k, '/') = 0 and private.optout_key_in_domain(k, held_key))
    when 'handle' then strpos(held, pat) > 0
      or (private.optout_key_handle(k, true) <> '' and private.optout_key_handle(k, true) = private.optout_key_handle(held_key, false))
    else false end
$$;

-- The same three questions, asked with the opt-out and the link as they are written.
create or replace function private.optout_link_covered(p_pattern text, p_link text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select private.optout_key_covers(lower(private.optout_url_key(p_pattern)), lower(private.optout_url_key(p_link)))
$$;
create or replace function private.optout_domain_covers(p_domain text, p_link text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select private.optout_key_in_domain(lower(private.optout_url_key(p_domain)), lower(private.optout_url_key(p_link)))
$$;
create or replace function private.optout_link_hits(p_scope text, p_pattern text, p_text text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select private.optout_key_hits(p_scope, lower(btrim(coalesce(p_pattern, ''), E' \t\r\n')), lower(private.optout_url_key(p_pattern)),
                                 lower(coalesce(p_text, '')), lower(private.optout_url_key(p_text)))
$$;

-- 2. Our own place is opted out: collections (ps14), editorial (ps29), TikTok counts (pdttc) ----------------
-- The three had the same text; now they ask one function. A venue opt-out still names an id or a name.


-- A word of the opt-out that any link it stops must hold: the first part of its path, else the last two
-- parts of its host, else the bare name. Null when there is none to rely on. A quick first look, so that a
-- place is not worked out in full against every stored opt-out. pat is the trimmed text in lower case.
create or replace function private.optout_link_word(pat text) returns text
language sql immutable parallel safe as $$
  select coalesce(
    substring(pat from '^(?:[a-z][a-z0-9+.-]*:)?(?://)?[^/?#]*/@*([^/?#]+)'),
    substring(pat from '^(?:(?:[a-z][a-z0-9+.-]*:)?//)?(?:[^/?#]*@)?(?:[^/?#:]*\.)?(?!www\.)([^./?#:@]+\.[^./?#:@]+)\.*(?::[0-9]*)?/*(?:[?#]|$)'),
    substring(pat from '^@*([^./?#:@]+)$'))
$$;

create or replace function private.optout_place_link_listed(p_website text, p_instagram text) returns boolean
language sql stable security definer set search_path = '' as $$
  with p as materialized (
    select x.*, concat_ws(E'\n', x.web, x.web_key, x.ig, x.ig_key) as hay
      from (select lower(coalesce(p_website, '')) as web, lower(private.optout_url_key(p_website)) as web_key,
                   lower(coalesce(p_instagram, '')) as ig, lower('instagram.com/' || private.optout_url_key(p_instagram)) as ig_key) x),
  o as (
    select case d.kind when 'domains' then 'domain' else 'url' end as scope, lower(btrim(d.value, E' \t\r\n')) as pat, false as both_fields
      from public.discovery_optouts d where d.kind in ('domains', 'urls')
    union all
    select s.scope, lower(btrim(s.pattern, E' \t\r\n')), true
      from public.source_optouts s where s.scope in ('domain', 'url', 'handle'))
  select exists (
    select 1 from p, o
     where case when strpos(p.hay, o.pat) > 0 or strpos(p.hay, coalesce(private.optout_link_word(o.pat), '')) > 0 then
             private.optout_link_hits(o.scope, o.pat, p.web) or (o.both_fields and private.optout_link_hits(o.scope, o.pat, p.ig))
           else false end)
$$;

create or replace function private.admin_venue_opted_out(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with p as (select id, name, website, instagram from public.places where id = p_place),
  ids as (select p_place::text as v union select lower(e.external_id) from public.place_external_ids e where e.place_id = p_place)
  select exists (
    select 1 from p, public.discovery_optouts d
     where (d.kind = 'place_ids' and lower(d.value) in (select v from ids))
        or (d.kind = 'venues' and private.admin_venue_key(d.value) <> '' and private.admin_venue_key(d.value) = private.admin_venue_key(p.name))
  ) or exists (
    select 1 from p, public.source_optouts s
     where s.scope = 'venue' and (lower(s.pattern) in (select v from ids)
              or (private.admin_venue_key(s.pattern) <> '' and private.admin_venue_key(s.pattern) = private.admin_venue_key(p.name)))
  ) or exists (select 1 from p where private.optout_place_link_listed(p.website, p.instagram))
$$;

create or replace function private.editorial_venue_opted_out(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with p as (select id, name, website, instagram from public.places where id = p_place),
  ids as (select p_place::text as v union select lower(e.external_id) from public.place_external_ids e where e.place_id = p_place)
  select exists (
    select 1 from public.venue_messaging_optins o where o.place_id = p_place and (o.opted_out_at is not null or o.paused)
  ) or exists (
    select 1 from p, public.discovery_optouts d
     where (d.kind = 'place_ids' and lower(d.value) in (select v from ids))
        or (d.kind = 'venues' and private.editorial_venue_key(d.value) <> '' and private.editorial_venue_key(d.value) = private.editorial_venue_key(p.name))
  ) or exists (
    select 1 from p, public.source_optouts s
     where s.scope = 'venue' and (lower(s.pattern) in (select v from ids)
              or (private.editorial_venue_key(s.pattern) <> '' and private.editorial_venue_key(s.pattern) = private.editorial_venue_key(p.name)))
  ) or exists (select 1 from p where private.optout_place_link_listed(p.website, p.instagram))
$$;

create or replace function ranking.tiktok_venue_opted_out(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with p as (select id, name, website, instagram from public.places where id = p_place),
  ids as (select p_place::text as v union select lower(e.external_id) from public.place_external_ids e where e.place_id = p_place)
  select exists (
    select 1 from p, public.discovery_optouts d
     where (d.kind = 'place_ids' and lower(d.value) in (select v from ids))
        or (d.kind = 'venues' and ranking.tiktok_venue_key(d.value) <> '' and ranking.tiktok_venue_key(d.value) = ranking.tiktok_venue_key(p.name))
  ) or exists (
    select 1 from p, public.source_optouts s
     where s.scope = 'venue' and (lower(s.pattern) in (select v from ids)
              or (ranking.tiktok_venue_key(s.pattern) <> '' and ranking.tiktok_venue_key(s.pattern) = ranking.tiktok_venue_key(p.name)))
  ) or exists (select 1 from p where private.optout_place_link_listed(p.website, p.instagram))
$$;

-- 3. The nightly check (b08, pex20) -------------------------------------------------------------------------
-- As before, with the rule added. The old pattern test stays for every scope but url, where it also took a
-- page or account whose name only begins the same. A thing to do still meets a domain only as a domain.
-- It runs often, over every live link times every opt-out, so a plain text search comes first: `hay` is all
-- a row holds (the text, its key, and the key as an Instagram account), `core` the part of the opt-out
-- (page, host or account) without which the rule cannot say yes. Only then is the rule itself asked.
create or replace function private.optout_violations()
returns table (kind text, item_id uuid, pattern text)
language sql stable security definer set search_path = '' as $$
  with o as materialized (
    select x.*, case x.scope when 'url' then x.k when 'domain' then substring(x.k from '^[^/?:]*')
                             when 'handle' then private.optout_key_handle(x.k, true) else '' end as core,
           x.scope <> 'url' and x.pattern ~ '[%_\\]' as wild
      from (select s.pattern, s.scope, lower(btrim(s.pattern, E' \t\r\n')) as pat, lower(private.optout_url_key(s.pattern)) as k
              from public.source_optouts s) x),
  t as materialized (
    select x.*, x.held || E'\n' || x.held_key || E'\ninstagram.com/' || x.held_key as hay
      from (select 'event' as kind, e.id, s.url, lower(s.url) as held, lower(private.optout_url_key(s.url)) as held_key
              from public.events e join public.event_sources s on s.event_id = e.id
             where e.listing_status = 'live' and s.url is not null
            union all
            select 'place', p.id, l.url, lower(l.url), lower(private.optout_url_key(l.url))
              from public.places p, lateral (values (p.website), (p.instagram)) l(url)
             where p.listing_status = 'live' and l.url is not null
            union all
            select 'activity', a.id, l.url, lower(l.url), lower(private.optout_url_key(l.url))
              from public.activities a join public.activity_sources l on l.activity_id = a.id
             where a.listing_status = 'live' and l.url is not null) x)
  select t.kind, t.id, o.pattern
    from t join o on
         case when t.kind = 'activity' and o.scope = 'domain' then private.optout_key_in_domain(o.k, t.held_key)
              when o.wild and t.url ilike '%' || o.pattern || '%' then true
              when strpos(t.hay, o.pat) = 0 and (o.core = '' or strpos(t.hay, o.core) = 0) then false
              when o.scope = 'venue' then strpos(t.held, o.pat) > 0
              else private.optout_key_hits(o.scope, o.pat, o.k, t.held, t.held_key) end
   group by t.kind, t.id, o.pattern, case when t.kind = 'place' then '' else t.url end
$$;

-- 4. A link that may not be written -------------------------------------------------------------------------

-- Things to do (pex20): no link to a removed domain. Url opt-outs are not refused here, as before.
create or replace function private.activity_refuse_optout_domain() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hit text;
begin
  if new.url is null then
    return new;
  end if;
  select o.pattern into hit
    from public.source_optouts o
   where o.scope = 'domain' and private.optout_domain_covers(o.pattern, new.url)
   limit 1;
  if hit is not null then
    raise exception 'the domain % was removed: no link to it can be added', hit using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end $$;

-- Good-for evidence (pbp41): its own key is now the shared one. An opt-out deletes evidence here, so a page
-- still means that page only and not the pages below it, as supabase/README.md says. Which rows go and which
-- new links are refused stay the same question, so nothing that is deleted can be written again.
create or replace function ranking.goodfor_url_key(u text) returns text
language sql immutable set search_path = '' as $$
  select lower(private.optout_url_key(u))
$$;

-- A host that ends in a dot is left to the table's own check, which refuses every such link (23514).
create or replace function ranking.goodfor_link_optout(p_link text) returns text
language sql stable security definer set search_path = '' as $$
  select o.pattern
    from public.source_optouts o
   where p_link !~ '^[^/?#]*//[^/?#:]*\.([:/?#]|$)'
     and ((o.scope = 'domain' and private.optout_domain_covers(o.pattern, p_link))
       or (o.scope = 'url' and ranking.goodfor_url_key(p_link) = ranking.goodfor_url_key(o.pattern)))
   limit 1
$$;

create or replace function ranking.goodfor_apply_optout(p_scope text, p_pattern text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer := 0;
  r record;
begin
  if p_scope not in ('domain', 'url') then
    return 0;
  end if;
  for r in
    with gone as (
      delete from public.good_for_evidence e
       where e.link is not null
         and case p_scope when 'domain' then private.optout_domain_covers(p_pattern, e.link)
                          else ranking.goodfor_url_key(e.link) = ranking.goodfor_url_key(p_pattern) end
      returning e.kind, e.item_id, e.tag_key)
    select kind, item_id, array_agg(distinct tag_key) as tags, count(*) as c from gone group by kind, item_id
  loop
    perform ranking.goodfor_hide_levels(r.kind, r.item_id, r.tags);
    n := n + r.c;
  end loop;
  return n;
end $$;

-- Wikipedia links (pdwpv, pr1d). An article is one page: nothing "under" it counts, as AC/DC is not under AC.
create or replace function ranking.wikipedia_link_allowed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  url text := lower('https://' || new.lang || '.wikipedia.org/wiki/' || replace(new.title, ' ', '_'));
  item uuid := coalesce(new.place_id, new.event_id);   -- generated columns are not yet set in a before trigger
begin
  if exists (select 1 from ranking.wikipedia_optouts o where o.kind = new.kind and o.item_id = item)
     or exists (select 1 from ranking.buzz_optouts b where b.kind = new.kind and b.id = item)
     or exists (select 1 from ranking.wikipedia_optouts o where o.kind = 'article' and o.lang = new.lang
                  and o.title = new.title)
     or exists (select 1 from public.source_optouts s where s.scope = 'url'
                  and (s.pattern = url or lower(private.optout_url_key(s.pattern)) = lower(private.optout_url_key(url))))
     or exists (select 1 from public.source_optouts s where s.scope = 'domain'
                  and (private.optout_domain_covers(s.pattern, url) or private.optout_domain_covers(s.pattern, 'wikimedia.org')))
     or (new.kind = 'place' and private.pr1d_place_blocked(new.place_id)) then
    raise exception 'wikipedia link for % % (%:%) is opted out', new.kind, item, new.lang, new.title
      using errcode = 'P0001', hint = 'wikiviews_opted_out';
  end if;
  return new;
end $$;

-- 5. Rights: no app role. The API's page reader (Ask) asks the two plain questions as the service role. -------
revoke execute on function private.optout_url_key(text), private.optout_key_covers(text, text), private.optout_key_in_domain(text, text),
  private.optout_key_handle(text, boolean), private.optout_key_hits(text, text, text, text, text),
  private.optout_link_covered(text, text), private.optout_domain_covers(text, text), private.optout_link_hits(text, text, text),
  private.optout_link_word(text), private.optout_place_link_listed(text, text)
  from public, anon, authenticated;
grant execute on function private.optout_url_key(text), private.optout_key_covers(text, text), private.optout_key_in_domain(text, text),
  private.optout_link_covered(text, text), private.optout_domain_covers(text, text)
  to service_role;

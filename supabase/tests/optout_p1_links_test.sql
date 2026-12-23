-- optout-p1: an opt-out given as a link is recognised however it is typed. Made-up links only.
-- The full list of examples for the rule is services/discovery/tests/fixtures/optout_links.json, which
-- services/discovery/tests/test_optout_link.py runs against these same functions. This file checks that
-- every place in the database that compares an opt-out with a link uses the rule.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.n(k int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000000b7' || lpad(k::text, 3, '0'))::uuid
$$;
insert into public.places (id, name, category, location, listing_status, source_ids, website, instagram)
select pg_temp.n(k), 'Test Link Place ' || k, 'drinks',
       extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', '{}', w, i
  from (values (1, 'https://test-rooftop.example/nairobi', 'https://www.instagram.com/testrooftop'),
               (2, 'https://test-rooftop.example/nairobi-west', '@testrooftopbar')) v(k, w, i);

-- Which of our two places does this opt-out stop, in each place that asks? One transaction, no trace.
create or replace function pg_temp.stopped(p_scope text, p_pattern text) returns text language plpgsql as $$
declare out_ text;
begin
  begin
    insert into public.source_optouts (pattern, scope) values (p_pattern, p_scope);
    select string_agg(format('%s:%s%s%s%s', right(p.id::text, 1),
                             case when private.admin_venue_opted_out(p.id) then 'C' else '-' end,
                             case when private.editorial_venue_opted_out(p.id) then 'E' else '-' end,
                             case when ranking.tiktok_venue_opted_out(p.id) then 'T' else '-' end,
                             case when exists (select 1 from private.optout_violations() v
                                                where v.kind = 'place' and v.item_id = p.id) then 'N' else '-' end), ' ' order by p.id)
      into out_ from public.places p where p.id in (pg_temp.n(1), pg_temp.n(2));
    raise exception using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  return out_;
end $$;

-- C collections, E editorial, T TikTok counts, N the nightly check.
select is(pg_temp.stopped('url', 'https://www.instagram.com/testrooftop'), '1:CETN 2:----', 'the link as we hold it');
select is(pg_temp.stopped('url', 'https://www.instagram.com/testrooftop/'), '1:CETN 2:----', 'with a last slash');
select is(pg_temp.stopped('url', 'https://instagram.com/testrooftop'), '1:CETN 2:----', 'without www.');
select is(pg_temp.stopped('url', 'http://www.instagram.com/testrooftop'), '1:CETN 2:----', 'with http');
select is(pg_temp.stopped('url', 'https://WWW.Instagram.COM/testrooftop'), '1:CETN 2:----', 'with capitals in the host');
select is(pg_temp.stopped('url', 'https://www.instagram.com/testrooftop?igsh=abc'), '1:CETN 2:----', 'with a tracking parameter');
select is(pg_temp.stopped('url', 'https://m.instagram.com/testrooftop#top'), '1:CETN 2:----', 'the mobile host and a fragment');
select is(pg_temp.stopped('url', 'https://instagram.com/testrooftopbar/'), '1:---- 2:CETN', 'an account we hold only by its name');
select is(pg_temp.stopped('url', 'https://www.instagram.com/testroof'), '1:---- 2:----', 'a shorter name is another account');
select is(pg_temp.stopped('url', 'https://www.instagram.com/othervenue'), '1:---- 2:----', 'another account');
select is(pg_temp.stopped('url', 'http://www.test-rooftop.example/nairobi/'), '1:CETN 2:----', 'a page of the website, not the longer name');
select is(pg_temp.stopped('url', 'https://test-rooftop.example/mombasa'), '1:---- 2:----', 'another page of the same host');
select is(pg_temp.stopped('domain', 'http://www.test-rooftop.example/'), '1:CETN 2:CETN', 'the whole domain, typed as a link');
select is(pg_temp.stopped('domain', 'rooftop.example'), '1:CETN 2:CETN', 'part of a host is still caught, as before');
select is(pg_temp.stopped('handle', '@testrooftop'), '1:CETN 2:CETN', 'a handle: the link, and still any longer name after "@", as before');

-- Other spellings of the same address, and a handle typed as a link that names no account ------------------
select is(pg_temp.stopped('url', 'https://test-rooftop.example\nairobi'), '1:CETN 2:----', 'a backslash for the slash');
select is(pg_temp.stopped('url', 'https://test-rooftop.example//x/../nairobi/*'), '1:CETN 2:----', 'doubled slash, "..", closing star');
select is(pg_temp.stopped('url', 'https://test-rooftop.example:8443/n%61irobi'), '1:CETN 2:----', 'a port and an escape');
select is(pg_temp.stopped('url', '*.rooftop.example./nairobi'), '1:---- 2:----', 'subdomains of another host');
select is(pg_temp.stopped('domain', '*.test-rooftop.example.'), '1:CETN 2:CETN', 'a domain with "*." and a closing dot');
select is(pg_temp.stopped('url', 'https://test-rooftop.example/?p=1'), '1:CETN 2:CETN', 'a parameter the rule does not know does not make it narrower: the host');
select is(pg_temp.stopped('url', 'https://test-rooftop.example/nairobi?from=app&x=1'), '1:CETN 2:----', 'a page with parameters the rule does not know');
select is(pg_temp.stopped('url', 'https://test-rooftop.example/nairobi?lang=en'), '1:CETN 2:----', 'the same page in a language');
select is(pg_temp.stopped('url', 'https://test-rooftop.example/nairobi?p=1'), '1:CETN 2:----', 'the link we hold says less: it may be that page');

-- Luma answers at lu.ma and luma.com: one list, both ways.
savepoint luma;
update public.places set website = case id when pg_temp.n(1) then 'https://luma.com/made-up' else 'https://lu.ma/made-up-2' end where id in (pg_temp.n(1), pg_temp.n(2));
select is(pg_temp.stopped('url', 'https://lu.ma/made-up'), '1:CETN 2:----', 'lu.ma stops luma.com');
select is(pg_temp.stopped('url', 'https://www.luma.com/made-up-2/'), '1:---- 2:CETN', 'luma.com stops lu.ma');
select is(pg_temp.stopped('domain', 'lu.ma'), '1:CETN 2:CETN', 'the domain, typed the short way');
select is(pg_temp.stopped('domain', 'luma.com'), '1:CETN 2:CETN', 'the domain, typed the long way');
select is(pg_temp.stopped('url', 'https://lu.ma/another'), '1:---- 2:----', 'another event stops neither');
rollback to luma;

update public.places set website = case id when pg_temp.n(1) then 'https://www.facebook.com/profile.php?id=1000001'
                                           else 'https://www.facebook.com/profile.php?id=2000002' end where id in (pg_temp.n(1), pg_temp.n(2));
select is(pg_temp.stopped(s, 'https://m.facebook.com/profile.php?fbclid=x&id=1000001'), '1:CETN 2:----', 'a ?id= link stops that page only: ' || s)
  from unnest(array['url', 'handle']) s;
select is(pg_temp.stopped(s, 'https://www.facebook.com/profile.php?id=1000001' || t), '1:CETN 2:----', 'pasted from the Facebook app: ' || s || ' ' || t)
  from unnest(array['url', 'handle']) s, unnest(array['&mibextid=ZbWKwL', '&_rdc=1&_rdr', '&__cft__[0]=AZW&__tn__=-UC', '&locale=en_GB', '&rdid=AbC&share_url=x']) t;
select is(pg_temp.stopped('url', 'https://www.facebook.com/' || p || '?locale=en_GB'), '1:CETN 2:CETN', 'the same as without the parameter: /' || p)
  from unnest(array['', 'profile.php']) p;
select is(pg_temp.stopped('handle', 'https://www.facebook.com/profile.php?id=100'), '1:---- 2:----', 'a shorter id is another page');
select is(pg_temp.stopped('url', 'https://facebook.com/profile.php'), '1:CETN 2:CETN', 'without a parameter: the page with any');
update public.places set website = case id when pg_temp.n(1) then 'https://www.facebook.com/' || w || '/Test-Rooftop/1000001/'
                                           else 'https://www.facebook.com/' || w || '/Other-Venue/2000002/' end
  from (values ('people')) v(w) where id in (pg_temp.n(1), pg_temp.n(2));
select is(pg_temp.stopped('handle', 'https://facebook.com/people/test-rooftop/1000001'), '1:CETN 2:----', 'a /people/ link');
select is(pg_temp.stopped(s, 'https://facebook.com/people/Test-Rooftop/1000001/?rdid=AbC'), '1:CETN 2:----', 'a /people/ link from a share: ' || s)
  from unnest(array['url', 'handle']) s;
update public.places set website = case id when pg_temp.n(1) then 'https://xn--caf11-dsa.example/caf%C3%A9%20bar'
                                           else 'https://www.instagram.com/p/XyZ789/' end where id in (pg_temp.n(1), pg_temp.n(2));
select is(pg_temp.stopped('url', E'https://m.caf\u00e911.example/caf\u00e9 bar'), '1:CETN 2:----', 'accents and spaces against their codes');
select is(pg_temp.stopped('domain', E'caf\u00e911.example'), '1:CETN 2:----', 'a host in letters');
select is(pg_temp.stopped('handle', 'https://instagram.com/p/AbC123/'), '1:---- 2:----', 'a post is not an account');
update public.places set website = E'https://test-rooftop.example\\nairobi' where id = pg_temp.n(1);
select is(pg_temp.stopped('url', 'https://test-rooftop.example/nairobi'), '1:CETN 2:----', 'the link we hold has the backslash');
update public.places set website = 'https://test-rooftop.example/nairobi' || case when id = pg_temp.n(2) then '-west' else '' end
 where id in (pg_temp.n(1), pg_temp.n(2));

-- The discovery list, read by the same three functions against the website.
insert into public.discovery_optouts (kind, value) values ('urls', 'http://www.test-rooftop.example/nairobi/');
select is((select string_agg(private.admin_venue_opted_out(id)::text || private.editorial_venue_opted_out(id)::text
                             || ranking.tiktok_venue_opted_out(id)::text, ' ' order by id)
             from public.places where id in (pg_temp.n(1), pg_temp.n(2))), 'truetruetrue falsefalsefalse', 'a discovery url opt-out');
delete from public.discovery_optouts where value = 'http://www.test-rooftop.example/nairobi/';

-- Events and things to do in the nightly check; the refusal of a removed domain --------------------------
insert into public.sources (id, key, type, name, url_or_handle, licence_class)
values (pg_temp.n(50), 'optout_p1', 'site', 'Link guide (test)', 'https://optout-p1.example', 'public_page');
insert into public.events (id, title, category, starts_at, listing_status, place_id, city_id)
select pg_temp.n(60), 'Test Link Night', 'events', now() + interval '3 days', 'live', pg_temp.n(2), id from public.cities where slug = 'nairobi';
insert into public.event_sources (event_id, source_id, url) values (pg_temp.n(60), pg_temp.n(50), 'https://www.tickets-p1.example/e/7');
insert into public.activities (id, city_id, area_id, title, kind, point, listing_status)
select pg_temp.n(70), c.id, (select id from public.areas where city_id = c.id order by slug limit 1), 'Test link walk', 'outdoors',
       extensions.st_setsrid(extensions.st_makepoint(36.83, -1.24), 4326)::extensions.geography, 'live'
  from public.cities c where c.slug = 'nairobi';
insert into public.activity_sources (activity_id, source_id, url) values (pg_temp.n(70), pg_temp.n(50), 'https://www.walks-p1.example/w/7');

create or replace function pg_temp.nightly(p_scope text, p_pattern text) returns text language plpgsql as $$
declare out_ text;
begin
  begin
    insert into public.source_optouts (pattern, scope) values (p_pattern, p_scope);
    select coalesce(string_agg(distinct v.kind, ',' order by v.kind), 'none') into out_ from private.optout_violations() v
     where v.item_id in (pg_temp.n(60), pg_temp.n(70));
    raise exception using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  return out_;
end $$;
select is(pg_temp.nightly('url', 'http://tickets-p1.example/e/7/'), 'event', 'the nightly check finds the event''s page');
select is(pg_temp.nightly('url', 'https://tickets-p1.example/e/7?aff=oddtdtcreator'), 'event', 'the event''s page under an affiliate link');
select is(pg_temp.nightly('url', 'https://tickets-p1.example/e/7?affiliate=x'), 'event', 'a parameter we do not know');
select is(pg_temp.nightly('url', 'https://tickets-p1.example/e?affiliate=x'), 'event', 'and the pages below it');
select is(pg_temp.nightly('url', 'https://tickets-p1.example/e/8?affiliate=x'), 'none', 'another event''s page');
select is(pg_temp.nightly('url', 'https://tickets-p1.example/?gad_source=1&gbraid=0AAA'), 'event', 'the host''s page, pasted from an ad');
select is(pg_temp.nightly('url', 'https://tickets-p1.example/e/70'), 'none', 'not a longer name');
select is(pg_temp.nightly('url', 'https://tickets-p1.example/e/8'), 'none', 'not another page');
select is(pg_temp.nightly('url', 'http://walks-p1.example/w/7/?utm_source=x'), 'activity', 'and the thing to do''s page');
select is(pg_temp.nightly('url', 'https://www.walks-p1.example/w'), 'activity', 'a page above it');
select is(pg_temp.nightly('domain', 'https://m.walks-p1.example/'), 'activity', 'a domain typed with the mobile host');

insert into public.source_optouts (pattern, scope) values ('https://m.gone-p1.example/', 'domain');
select throws_ok(format($$insert into public.activity_sources (activity_id, source_id, url) values (%L, %L, 'http://www.gone-p1.example/a')$$,
                        pg_temp.n(70), pg_temp.n(50)), '55000', null, 'no link to a removed domain, typed with the mobile host');
select lives_ok(format($$insert into public.activity_sources (activity_id, source_id, url) values (%L, %L, 'https://notgone-p1.example/a')$$,
                       pg_temp.n(70), pg_temp.n(50)), 'a look-alike domain is accepted');

-- Good-for evidence ---------------------------------------------------------------------------------------
select is(ranking.goodfor_url_key('https://WWW.Press-P1.example/Best/?igsh=1&b=2&a=1#x'), 'press-p1.example/best?a=1&b=2',
          'good-for compares with the shared key');
insert into public.source_optouts (pattern, scope) values
  ('https://m.press-p1.example/best/?igsh=1', 'url'), ('https://m.site-p1.example/', 'domain');
select is(ranking.goodfor_link_optout('http://press-p1.example/Best'), 'https://m.press-p1.example/best/?igsh=1', 'the same page');
select is(ranking.goodfor_link_optout('https://press-p1.example/best/of/2026'), null, 'a page under it stays, as the README says');
select is(ranking.goodfor_link_optout('https://press-p1.example/best-2'), null, 'a longer name is another page');
select is(ranking.goodfor_link_optout('https://press-p1.example/best?id=7'), null, 'a real parameter is another page');
select is(ranking.goodfor_link_optout('https://www.site-p1.example/any'), 'https://m.site-p1.example/', 'a domain typed with the mobile host');

-- Wikipedia links -----------------------------------------------------------------------------------------
insert into public.sources (key, type, name, url_or_handle, licence_class)
values ('wikipedia_pageviews', 'dataset', 'Wikipedia page views (test)', 'https://wikimedia-p1.example', 'open') on conflict do nothing;
update public.sources set paused = false, opted_out = false where key = 'wikipedia_pageviews';
create or replace function pg_temp.wiki(p_scope text, p_pattern text, p_title text) returns text language plpgsql as $$
declare st text := 'ok';
begin
  begin
    insert into public.source_optouts (pattern, scope) values (p_pattern, p_scope);
    insert into ranking.wikipedia_article_links (kind, place_id, lang, title, page_id, how, distance_m, source_id, fetched_at)
    values ('place', pg_temp.n(1), 'en', p_title, 777, 'geo+name', 10, (select id from public.sources where key = 'wikipedia_pageviews'), now());
    raise exception using errcode = 'P0099';
  exception when sqlstate 'P0099' then null; when others then st := sqlstate;
  end;
  return st;
end $$;
select is(pg_temp.wiki('url', 'https://en.wikipedia.org/wiki/test_link_place', 'Test Link Place'), 'P0001', 'the article as we link it');
select is(pg_temp.wiki('url', 'http://www.en.wikipedia.org/wiki/Test_Link_Place/?utm_source=x', 'Test Link Place'), 'P0001', 'the article typed another way');
select is(pg_temp.wiki('url', 'https://en.m.wikipedia.org/wiki/test_link_place', 'Test Link Place'), 'P0001', 'the mobile article');
select is(pg_temp.wiki('url', 'https://en.wikipedia.org/wiki/test_link', 'Test Link Place'), 'ok', 'another article with the same beginning');
select is(pg_temp.wiki('domain', 'https://www.wikipedia.org/', 'Test Link Place'), 'P0001', 'the domain typed as a link');
select is(pg_temp.wiki('domain', 'de.wikipedia.org', 'Test Link Place'), 'ok', 'another language''s domain');

-- Rights --------------------------------------------------------------------------------------------------
select is((select count(*)::int from pg_proc f join pg_namespace n on n.oid = f.pronamespace
            where n.nspname = 'private' and f.proname like 'optout\_%'
              and (has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute'))),
          0, 'no app role may run the rule');
select is(pg_temp.try('service', $$select private.optout_link_covered('a.example/x', 'https://a.example/x/')$$), 'ok', 'the API''s service role may');

select * from finish();
rollback;

-- optout-p1: one rule for "is this link the one that was opted out?".
--
-- An opt-out (public.source_optouts, scope url, domain or handle) is often typed a little differently from
-- the link we hold. These now count as the same link everywhere: http or https, with or without `www.` or
-- `m.`, a port, capitals, `\` for `/`, a doubled or last slash, a closing `*`, `..`, a `#...` part, accents and
-- spaces against their escapes (%C3%A9, %20), a host in letters against its xn-- code, and tracking parameters
-- (utm_*, gad_*, igsh, igshid, fbclid, mibextid, _rdc, _rdr, gclid, gbraid, wbraid, srsltid, msclkid, ttclid, mc_cid,
-- mc_eid, si, aff, ref, _gl, _ga*, _hsenc, _hsmi, gclsrc, dclid, twclid, yclid) or one for the language (lang, language,
-- locale, hl). lu.ma is luma.com. A leading `*.` means the subdomains too. Only id, fbid, story_fbid, gid, eid and pid make
-- an opt-out narrower, because each names one thing: ?id=7 does not stop the same page with ?id=8. Every other parameter
-- changes nothing: the opt-out stops the page with any parameter, and the pages under it.
-- On a social site only the parameters known to name a page there are kept: those sites add new ones all the time.
-- private.admin_add_optout stores patterns in lower case, so a key is always in lower case.
--
-- The same rule in Python is services/discovery/src/discovery/optout_link.py, and in TypeScript
-- services/agents/src/live/opt-out.ts. All three are tested against
-- services/discovery/tests/fixtures/optout_links.json: change one and you must change the others.
--
-- Additive: new functions, and the functions that compare links are replaced by ones that use them. No
-- stored row is read or written here; an opt-out that is already stored works because it is compared by
-- the new rule when it is read. Safe to run again.

-- 1. The rule ---------------------------------------------------------------------------------------------

-- Escapes read (a few rounds: an escape can itself be escaped), one form for each accented letter, lower case.
-- Bytes that are not UTF-8 are read as Latin-1, as older sites write them.
create or replace function private.optout_plain(t text) returns text
language plpgsql immutable parallel safe set search_path = '' as $$
declare
  rest text;
  done text;
  run text;
  hex text;
begin
  if strpos(t, '%') = 0 and octet_length(t) = length(t) then
    return lower(t);   -- the usual link: nothing to read
  end if;
  for round in 1..5 loop
    exit when strpos(t, '%') = 0 or t !~ '%[0-9A-Fa-f]{2}';
    rest := t;
    done := '';
    loop
      run := substring(rest from '(?:%[0-9A-Fa-f]{2})+');
      exit when run is null;
      hex := replace(replace(lower(run), '%00', ''), '%', '');
      done := done || left(rest, strpos(rest, run) - 1) || convert_from(decode(hex, 'hex'), case when hex ~
        '^([0-7][0-9a-f]|(c[2-9a-f]|d[0-9a-f])[89ab][0-9a-f]|(e0[ab]|e[1-9a-cef][89ab]|ed[89])[0-9a-f][89ab][0-9a-f]|(f0[9ab]|f[1-3][89ab]|f48)[0-9a-f]([89ab][0-9a-f]){2})*$'
        then 'UTF8' else 'LATIN1' end);
      rest := substr(rest, strpos(rest, run) + length(run));
    end loop;
    t := done || rest;
  end loop;
  return lower(normalize(t, NFC));
end $$;

-- One part of a host: xn--caf-dma as café (RFC 3492). One that is not a real code is compared as it is.
create or replace function private.optout_letters(p_label text) returns text
language plpgsql immutable parallel safe set search_path = '' as $$
declare
  code text := substr(p_label, 5);
  cut int := length(code) - strpos(reverse(code), '-');   -- letters before the last "-"
  outp int[] := '{}';
  at int;
  n bigint := 128;
  i bigint := 0;
  old_i bigint;
  w bigint;
  k int;
  digit int;
  edge int;
  bias int := 72;
  delta bigint;
  size int;
begin
  if left(p_label, 4) <> 'xn--' or code = '' or code !~ '^[a-z0-9-]+$' then
    return p_label;
  end if;
  if strpos(code, '-') = 0 then
    at := 1;
  else
    for j in 1..cut loop outp := outp || ascii(substr(code, j, 1)); end loop;
    at := cut + 2;
  end if;
  if at > length(code) then
    return p_label;
  end if;
  while at <= length(code) loop
    old_i := i;
    w := 1;
    k := 36;
    loop
      digit := strpos('abcdefghijklmnopqrstuvwxyz0123456789', substr(code, at, 1)) - 1;
      if at > length(code) or digit < 0 then return p_label; end if;
      at := at + 1;
      i := i + digit * w;
      edge := greatest(1, least(26, k - bias));
      exit when digit < edge;
      w := w * (36 - edge);
      k := k + 36;
      if i > 2147483647 or w > 2147483647 then return p_label; end if;
    end loop;
    size := cardinality(outp) + 1;
    delta := case when old_i = 0 then (i - old_i) / 700 else (i - old_i) / 2 end;
    delta := delta + delta / size;
    k := 0;
    while delta > 455 loop
      delta := delta / 35;
      k := k + 36;
    end loop;
    bias := k + (36 * delta / (delta + 38))::int;
    n := n + i / size;
    i := i % size;
    if n > 1114111 or n between 55296 and 57343 then return p_label; end if;
    outp := outp[1:i::int] || n::int || outp[i::int + 1:];
    i := i + 1;
  end loop;
  return (select string_agg(chr(c), '' order by o) from unnest(outp) with ordinality u(c, o));
end $$;

-- The host: no user name, port, closing dot, `www.` or `m.`, and in letters. A leading `*.` stays.
create or replace function private.optout_host(h text) returns text
language plpgsql immutable parallel safe set search_path = '' as $$
declare
  star text;
begin
  if h ~ '^[a-z0-9_-]+(\.[a-z0-9_-]+)+$' and h !~ '^(www|m)\.|\.m\.|xn--|(^|\.)lu\.ma$' then
    return h;   -- the usual host, already in this spelling
  end if;
  h := private.optout_plain(regexp_replace(regexp_replace(h, '^.*@', ''), ':[0-9]*$', ''));
  if octet_length(h) <> length(h) then
    h := regexp_replace(replace(lower(normalize(h, NFKC)), E'\u3002', '.'),
                        '[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]', '', 'g');
  end if;
  h := rtrim(h, '.');
  if strpos(h, 'xn--') > 0 then
    h := (select string_agg(private.optout_letters(l), '.' order by o) from unnest(string_to_array(h, '.')) with ordinality u(l, o));
  end if;
  star := case when starts_with(h, '*.') then '*.' else '' end;
  h := regexp_replace(ltrim(h, '*.'), '^www\.', '');
  -- `m.` is the mobile copy of the same host, but m.me and m.co.ke are hosts of their own.
  if starts_with(h, 'm.') then
    h := regexp_replace(h, '^m\.(?=[^.]+\.[^.]+)(?!(co|com|org|net|gov|edu|ac|or|ne|go|sc|me|mil|ltd|plc|sch|nic|info|biz)\.[a-z]{2}$)', '');
  end if;
  if strpos(h, '.m.wiki') > 0 then
    h := regexp_replace(h, '^([a-z-]+)\.m\.(wikipedia|wikimedia)\.org$', '\1.\2.org');
  end if;
  h := regexp_replace(h, '(^|\.)lu\.ma$', '\1luma.com');   -- Luma answers at both; one event has one path
  return case when h = '' then '' else star || replace(replace(replace(h, '/', '%2f'), '?', '%3f'), '#', '%23') end;
end $$;

-- The account named by a name or a profile link (as its key); '' when it names none. On a social site some first
-- words of a path name no account: facebook.com/profile.php?id=7, facebook.com/p/..., instagram.com/p/...
create or replace function private.optout_key_handle(k text, any_host boolean) returns text
language sql immutable parallel safe as $$
  select case
    when strpos(k, '/') = 0 then case when strpos(k, '?') > 0 then '' else ltrim(k, '@') end
    when split_part(k, '/', 1) ~ '(^|\.)(instagram\.com|facebook\.com|tiktok\.com|x\.com|twitter\.com|threads\.net|threads\.com)$' then
      case when split_part(k, '?', 1) ~ ('^([^/]*\.)?('
          || 'facebook\.com/(p|people|pages|pg|groups|events|watch|photo|photos|videos|share|sharer|reel|reels|stories|hashtag|media|marketplace|search|places|public|login)'
          || '|instagram\.com/(p|reel|reels|tv|explore|stories|accounts|direct|s|share|web)'
          || '|tiktok\.com/(t|v|tag|music|discover|search|place|video|embed|login)'
          || '|(x|twitter)\.com/(i|search|hashtag|intent|share|home|explore|login)'
          || '|threads\.(net|com)/(t|search|login)'
          || '|[^/]*/[^/]*\.php)(/|$)')
        then '' else ltrim(substring(k from '/([^/?]*)'), '@') end
    when any_host then ltrim(substring(k from '/([^/?]*)'), '@')
    else '' end
$$;

-- The link in the one spelling opt-outs and links are compared in: host/path?params, or '' for no link.
create or replace function private.optout_url_key(u text) returns text
language plpgsql immutable parallel safe set search_path = '' as $$
declare
  v text := split_part(regexp_replace(
              btrim(translate(coalesce(u, ''), E'\t\r\n', ''),
                    E' \x0b\x0c\u0085\u00a0\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u200b\u2028\u2029\u202f\u205f\u3000\ufeff'),
              '^([a-z][a-z0-9+-]*:(?=[\\/]))?[\\/]+', '', 'i'), '#', 1);
  q text := substring(v from '\?(.*)$');
  page text := replace(split_part(v, '?', 1), '\', '/');
  k text := private.optout_host(split_part(page, '/', 1));
  parts text[] := '{}';
  part text;
  social boolean;
  by_itself boolean;
  names text;
begin
  if k = '' then
    return '';
  end if;
  if strpos(page, '/') > 0 then
    page := replace(private.optout_plain(substr(page, strpos(page, '/') + 1)), '\', '/');
    if starts_with(page, '/') or starts_with(page, '.') or strpos(page, '//') > 0 or strpos(page, '/.') > 0 then
      foreach part in array string_to_array(page, '/') loop
        if part = '..' then
          parts := parts[1:cardinality(parts) - 1];
        elsif part not in ('', '.') then
          parts := parts || part;
        end if;
      end loop;
      page := array_to_string(parts, '/');
    end if;
    -- Kept escaped, so a saved entry reads back the same.
    page := replace(replace(rtrim(page, E'/* \t\r\n\x0b\x0c\u00a0'), '?', '%3f'), '#', '%23');
    k := k || case when page = '' then '' else '/' || page end;
  end if;
  -- On a social site the path names the account, so no parameter (?hl=en) makes it another page.
  if q is null or (strpos(k, '/') > 0 and private.optout_key_handle(k, false) <> '') then
    return k;
  end if;
  -- `id=*` is "any id". `ref` says where a visitor came from, as the tracking parameters do. A name counts whole
  -- (`si` is not `site`), but for utm_, gad_ and _ga, which begin many. One that is missing makes an opt-out too narrow.
  -- On a social site it is the other way round: only id, fbid, story_fbid, gid, set, v, q and u (and eid on the old event.php) name a page, post,
  -- photo or search. /people/abc/7 names its page by itself. /events or /profile.php does not, so there the
  -- parameters stay in the spelling when none of them names a page. They do not make an opt-out narrower.
  social := split_part(k, '/', 1) ~ '(^|\.)(instagram\.com|facebook\.com|tiktok\.com|x\.com|twitter\.com|threads\.net|threads\.com)$';
  by_itself := k like '%/%/%' and right(k, 4) <> '.php';
  names := case when k like '%/event.php' then '^(id|fbid|story_fbid|gid|set|v|q|u|eid)=' else '^(id|fbid|story_fbid|gid|set|v|q|u)=' end;
  q := (select case when social and (by_itself or bool_or(y.p ~ names))
                    then string_agg(distinct y.p, '&' order by y.p) filter (where y.p ~ names)
                    else string_agg(distinct y.p, '&' order by y.p) end
          from (select replace(replace(replace(rtrim(x.p, E'/* \t\r\n\x0b\x0c\u00a0'), '&', '%26'), '#', '%23'), '+', '%2b') collate "C" as p
                  from (select private.optout_plain(replace(r, '+', ' ')) as p from unnest(string_to_array(q, '&')) r) x
                 where x.p !~ '=\*+$') y
         where y.p <> '' and y.p !~ ('^(utm_[^=]*|gad_[^=]*|igsh|igshid|fbclid|mibextid|_rdc|_rdr|gclid|gbraid|wbraid|srsltid|msclkid|ttclid'
                                     || '|mc_cid|mc_eid|si|aff|ref|_gl|_ga[^=]*|_hsenc|_hsmi|gclsrc|dclid|twclid|yclid)(=|$)')
           and (social or y.p !~ '^(lang|language|locale|hl)='));
  return k || coalesce('?' || q, '');
end $$;
comment on function private.optout_url_key(text) is
  'optout-p1: a link in the one spelling opt-outs are compared in, in lower case. The twins are discovery/optout_link.py and agents/src/live/opt-out.ts.';

-- The parts below take keys, so a check over many links works each key out once.

-- A domain opt-out covers the host and its subdomains (a leading `*.` says the same).
create or replace function private.optout_key_in_domain(k text, held text) returns boolean
language sql immutable parallel safe as $$
  select substring(k from '^(?:\*\.)?([^/?]*)') <> ''
     and (substring(held from '^(?:\*\.)?([^/?]*)') = substring(k from '^(?:\*\.)?([^/?]*)')
          or right(substring(held from '^(?:\*\.)?([^/?]*)'), length(substring(k from '^(?:\*\.)?([^/?]*)')) + 1)
             = '.' || substring(k from '^(?:\*\.)?([^/?]*)'))
$$;

-- Both links give a value to the same parameter that names one thing, and share none: they are two pages. An empty
-- one names nothing, and a blank or a hidden mark in a value does not count.
create or replace function private.optout_another_thing(params text, held_params text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select exists (
    select 1
      from (select split_part(p, '=', 1) as name, array_agg(p) as ps from unnest(string_to_array(regexp_replace(params,
                     '[\s\u0085\u00a0\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]', '', 'g'), '&')) p
             where p ~ '^(id|fbid|story_fbid|gid|eid|pid)=.' group by 1) a
      join (select split_part(p, '=', 1) as name, array_agg(p) as ps from unnest(string_to_array(regexp_replace(held_params,
                     '[\s\u0085\u00a0\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]', '', 'g'), '&')) p
             where p ~ '^(id|fbid|story_fbid|gid|eid|pid)=.' group by 1) h using (name)
     where not a.ps && h.ps)
$$;

-- A url opt-out covers its page, with any parameters, and the pages under it. One for a bare host covers the
-- host. The one exception: when both name one thing on the same page and the value differs, the link is another page
-- (/page?id=8 for /page?id=7). A parameter the rule does not know changes nothing.
create or replace function private.optout_key_covers(k text, held text) returns boolean
language sql immutable parallel safe as $$
  select k <> '' and held <> ''
     and case when starts_with(k, '*.') then private.optout_key_in_domain(k, substring(held from '^[^/?]*'))
              else substring(held from '^[^/?]*') = substring(k from '^[^/?]*') end
     and (strpos(split_part(k, '?', 1), '/') = 0
          or starts_with(coalesce(substring(held from '^[^?/]*(/[^?]*)'), '') || '/', substring(k from '^[^?/]*(/[^?]*)') || '/'))
     and case when strpos(k, '?') > 0 and strpos(held, '?') > 0
                   and coalesce(substring(held from '^[^?/]*(/[^?]*)'), '') = coalesce(substring(k from '^[^?/]*(/[^?]*)'), '')
              then not private.optout_another_thing(substring(k from '\?(.*)$'), substring(held from '\?(.*)$')) else true end
$$;

-- The importers' test: does this opt-out name what one field of a place holds? The rule above, or the
-- opt-out sits somewhere inside the text (the older test, kept so that nothing it stops gets through).
-- One exception: a url opt-out for a page does not reach a page or account whose name only begins the
-- same. An Instagram field may hold only the name (@abc). pat and held are the lower-case texts. A handle
-- opt-out typed as a link that names no account is read as a url opt-out for that link.
create or replace function private.optout_key_hits(p_scope text, pat text, k text, held text, held_key text) returns boolean
language sql immutable parallel safe as $$
  select pat <> '' and btrim(held, E' \t\r\n') <> ''
     and case case when p_scope = 'handle' and strpos(k, '/') > 0 and private.optout_key_handle(k, true) = '' then 'url' else p_scope end
    when 'url' then private.optout_key_covers(k, held_key)
      or (strpos(split_part(k, '?', 1), '/') > 0 and strpos(held, '/') = 0 and private.optout_key_covers(k, 'instagram.com/' || held_key))
      or (strpos(held, pat) > 0
          and ((strpos(k, '/') = 0 and strpos(k, '?') = 0) or right(pat, 1) in ('/', '?', '=', '&', '#')
               or replace(held, pat, E'\x01') ~ '\u0001(?![a-z0-9_~+@-]|[^\u0001-\u007f]|\.[a-z0-9])'))
    when 'domain' then strpos(held, pat) > 0 or private.optout_key_covers(k, held_key)
      or (strpos(k, '/') = 0 and private.optout_key_in_domain(k, held_key))
    when 'handle' then strpos(held, pat) > 0
      or (private.optout_key_handle(k, true) <> '' and private.optout_key_handle(k, true) = private.optout_key_handle(held_key, false))
    else false end
$$;

-- The same three questions, asked with the opt-out and the link as they are written. "offset 0" keeps the
-- planner from working a key out again for each time it is used.
create or replace function private.optout_link_covered(p_pattern text, p_link text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select private.optout_key_covers(x.k, x.held_key)
    from (select private.optout_url_key(p_pattern) as k, private.optout_url_key(p_link) as held_key offset 0) x
$$;
create or replace function private.optout_domain_covers(p_domain text, p_link text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select private.optout_key_in_domain(x.k, x.held_key)
    from (select private.optout_url_key(p_domain) as k, private.optout_url_key(p_link) as held_key offset 0) x
$$;
create or replace function private.optout_link_hits(p_scope text, p_pattern text, p_text text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select private.optout_key_hits(p_scope, x.pat, x.k, x.held, x.held_key)
    from (select lower(btrim(coalesce(p_pattern, ''), E' \t\r\n')) as pat, private.optout_url_key(p_pattern) as k,
                 lower(coalesce(p_text, '')) as held, private.optout_url_key(p_text) as held_key offset 0) x
$$;

-- 2. Our own place is opted out: collections (ps14), editorial (ps29), TikTok counts (pdttc) ----------------
-- The three had the same text; now they ask one function. A venue opt-out still names an id or a name.


-- A word of the opt-out that any link it stops must hold: the first part of its path, else the last two
-- parts of its host, else the bare name. Null when there is none to rely on, as in an opt-out typed with an
-- escape, an accent, a `\`, a `*` or a `..`, or for lu.ma (luma.com too): that one is worked out in full. A quick first look, so that a
-- place is not worked out in full against every stored opt-out. pat is the trimmed text in lower case.
create or replace function private.optout_link_word(pat text) returns text
language sql immutable parallel safe as $$
  select case when pat !~ '[^!-~]|[%*\\]|xn--|lu\.ma|/\.\.?(/|$|[?#])' then coalesce(
    substring(pat from '^(?:[a-z][a-z0-9+.-]*:)?(?://)?[^/?#]*/@*([^/?#]+)'),
    substring(pat from '^(?:(?:[a-z][a-z0-9+.-]*:)?//)?(?:[^/?#]*@)?(?:[^/?#:]*\.)?(?!www\.)([^./?#:@]+\.[^./?#:@]+)\.*(?::[0-9]*)?/*(?:[?#]|$)'),
    substring(pat from '^@*([^./?#:@]+)$')) end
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
-- (page, host or account) without which the rule cannot say yes. Only then is the rule itself asked. Both are
-- cut from the keys, so an address typed or held with a `\`, an accent or an escape is found too.
create or replace function private.optout_violations()
returns table (kind text, item_id uuid, pattern text)
language sql stable security definer set search_path = '' as $$
  with o as materialized (
    select x.*, case when x.scope = 'domain' then substring(x.k from '^(?:\*\.)?([^/?]*)')
                     when x.scope = 'handle' and private.optout_key_handle(x.k, true) <> '' then private.optout_key_handle(x.k, true)
                     when x.scope in ('url', 'handle') then substring(x.k from '^(?:\*\.)?([^?]*)') else '' end as core,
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
-- new links are refused stay the same question, so nothing that is deleted can be written again. For the same
-- reason another port (not 80 or 443) is another page here, as before, so it is put back behind the key.
create or replace function ranking.goodfor_url_key(u text) returns text
language sql immutable set search_path = '' as $$
  select private.optout_url_key(u)
         || coalesce(' port ' || nullif(nullif(substring(u from '^\s*(?:[A-Za-z][A-Za-z0-9+-]*:)?[\\/]*[^\\/?#]*:([0-9]+)(?:[\\/?#]|\s*$)'), '80'), '443'), '')
$$;

-- A host that ends in a dot, or holds a "%" or a "\", is left to the table's own check, which refuses every such
-- link (23514).
create or replace function ranking.goodfor_link_optout(p_link text) returns text
language sql stable security definer set search_path = '' as $$
  select o.pattern
    from public.source_optouts o
   where p_link !~ '^[^/?#]*//([^/?#:]*\.([:/?#]|$)|[^/?#]*[%\\])'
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
                  and (s.pattern = url or split_part(lower(private.optout_url_key(s.pattern)), '?', 1) = lower(private.optout_url_key(url))))
     or exists (select 1 from public.source_optouts s where s.scope = 'domain'
                  and (private.optout_domain_covers(s.pattern, url) or private.optout_domain_covers(s.pattern, 'wikimedia.org')))
     or (new.kind = 'place' and private.pr1d_place_blocked(new.place_id)) then
    raise exception 'wikipedia link for % % (%:%) is opted out', new.kind, item, new.lang, new.title
      using errcode = 'P0001', hint = 'wikiviews_opted_out';
  end if;
  return new;
end $$;

-- 5. Rights: no app role. The API's page reader (Ask) asks the two plain questions as the service role. -------
revoke execute on function private.optout_url_key(text), private.optout_another_thing(text, text), private.optout_key_covers(text, text), private.optout_key_in_domain(text, text),
  private.optout_key_handle(text, boolean), private.optout_key_hits(text, text, text, text, text),
  private.optout_link_covered(text, text), private.optout_domain_covers(text, text), private.optout_link_hits(text, text, text),
  private.optout_link_word(text), private.optout_place_link_listed(text, text),
  private.optout_plain(text), private.optout_letters(text), private.optout_host(text)
  from public, anon, authenticated;
-- url_key asks the four helpers as whoever calls it.
grant execute on function private.optout_another_thing(text, text), private.optout_plain(text), private.optout_letters(text), private.optout_host(text),
  private.optout_key_handle(text, boolean),
  private.optout_url_key(text), private.optout_key_covers(text, text), private.optout_key_in_domain(text, text),
  private.optout_link_covered(text, text), private.optout_domain_covers(text, text)
  to service_role;

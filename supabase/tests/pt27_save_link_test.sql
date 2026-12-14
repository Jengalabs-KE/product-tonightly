-- pt27: a place saved from a TikTok or Instagram link. The link is the owner's private note on the save.
-- Made-up links and places only.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.saves (user_id, place_id, source_link)
values (pg_temp.uid('alice'), pg_temp.id('P1'), 'https://www.tiktok.com/@made_up/video/1');

select is(pg_temp.rows('alice', 'select 1 from public.saves where source_link is not null'), 1::bigint, 'the owner reads their link');
select is(pg_temp.rows('bob', 'select 1 from public.saves where source_link is not null'), 0::bigint, 'another member cannot read it');
select is(pg_temp.rows('anon', 'select 1 from public.saves'), -1::bigint, 'signed out: refused');

-- The same place shared twice stays one save, and keeps its link when the second share has none.
insert into public.saves (user_id, place_id, source_link) values (pg_temp.uid('alice'), pg_temp.id('P1'), 'https://instagram.com/p/abc/')
  on conflict (user_id, place_id) where place_id is not null do update set source_link = coalesce(excluded.source_link, public.saves.source_link);
insert into public.saves (user_id, place_id) values (pg_temp.uid('alice'), pg_temp.id('P1'))
  on conflict (user_id, place_id) where place_id is not null do update set source_link = coalesce(excluded.source_link, public.saves.source_link);
select is((select count(*) from public.saves where user_id = pg_temp.uid('alice') and place_id = pg_temp.id('P1')), 1::bigint, 'one save for the place');
select is((select source_link from public.saves where user_id = pg_temp.uid('alice') and place_id = pg_temp.id('P1')),
          'https://instagram.com/p/abc/', 'the newest link is kept');

-- Other sites, look-alikes, other schemes and queries are refused by the table itself.
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com.example.org/x')), '23514', 'look-alike host refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'http://tiktok.com/x')), '23514', 'http refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'javascript:alert(1)')), '23514', 'javascript refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/x?utm_source=a')), '23514', 'a query string is refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com@example.org/x')), '23514', 'user-info trick refused');

-- The table agrees with the API: only the hosts the API reads, and a plain path.
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://m.instagram.com/p/a/')), '23514', 'm.instagram.com host refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://vm.instagram.com/p/a/')), '23514', 'vm.instagram.com host refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://vt.instagram.com/p/a/')), '23514', 'vt.instagram.com host refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/a/../b')), '23514', 'dot-dot path refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/a%2Fb')), '23514', 'encoded slash refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/a%5cb')), '23514', 'encoded backslash refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/a%0Ab')), '23514', 'encoded control refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/a%00b')), '23514', 'encoded null refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/a​b')), '23514', 'raw zero-width space refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/a‮b')), '23514', 'raw bidi override refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/a%E2%80%8Bb')), '23514', 'encoded zero-width space refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/a%e2%80%aeb')), '23514', 'encoded bidi override refused');
select is(pg_temp.try('bob', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('bob'), pg_temp.id('P1'), 'https://tiktok.com/ab')), '23514', 'raw control character refused');
select is(pg_temp.try('carol', format('insert into public.saves (user_id, place_id, source_link) values (%L, %L, %L)', pg_temp.uid('carol'), pg_temp.id('P1'), 'https://vm.tiktok.com/ZMabc/')), 'ok', 'short TikTok link accepted');
delete from public.saves where user_id = pg_temp.uid('carol');

-- It goes with the save and with the account.
select is(pg_temp.try('alice', format('delete from public.saves where user_id = %L', pg_temp.uid('alice'))), 'ok', 'the owner removes the save');
select is((select count(*) from public.saves where user_id = pg_temp.uid('alice')), 0::bigint, 'the link went with it');
insert into public.saves (user_id, place_id, source_link) values (pg_temp.uid('bob'), pg_temp.id('P1'), 'https://instagram.com/reel/xyz/');
delete from public.users where id = pg_temp.uid('bob');
select is((select count(*) from public.saves where source_link is not null), 0::bigint, 'deleting the account removes the link');

select * from finish();
rollback;

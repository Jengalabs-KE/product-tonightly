-- pdebr: the Eventbrite API source starts paused, so turning it on in the city config is not enough
-- (DECISIONS #46: a kill switch per source). Migration 20261212260000_pdebr_eventbrite_source.
begin;
select plan(4);

select is((select count(*)::int from public.sources where key = 'eventbrite:nairobi'), 1,
          'eventbrite: one sources row, with the key the discovery writer uses');
select is((select paused from public.sources where key = 'eventbrite:nairobi'), true,
          'eventbrite: the row starts paused');
select is((select opted_out from public.sources where key = 'eventbrite:nairobi'), false,
          'eventbrite: not opted out (staff unpause it once Nilay says yes)');
select is((select url_or_handle || ' ' || licence_class from public.sources where key = 'eventbrite:nairobi'),
          'discovery:eventbrite:nairobi partner',
          'eventbrite: the handle the writer looks up, and the partner licence class');

select * from finish();
rollback;

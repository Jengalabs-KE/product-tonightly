-- pp46: the notice for the automatic hold on abusive or sexual words. The author is told the true
-- reason (never "phone number"), and the phone-number wording reads exactly as before.
begin;
select * from no_plan();

select ok(not has_function_privilege('authenticated', 'private.pp46_auto_notice_text(text, text)', 'EXECUTE'),
          'the app roles cannot call the notice wording');
select ok(not has_function_privilege('anon', 'private.pp46_auto_notice_text(text, text)', 'EXECUTE'),
          '...nor signed-out visitors');
select ok(has_function_privilege('service_role', 'private.pp46_auto_notice_text(text, text)', 'EXECUTE'),
          'the API (service key) can');

select is(private.pp46_auto_notice_text('takes', 'auto_abusive_text'),
          'We hid your Take because it seems to include abusive or sexual words. A person will check it within a day. '
          || 'Edit it to take those words out and it comes back at once.',
          'a Take held for its words is told so, and how to bring it back');
select is(private.pp46_auto_notice_text('take_comments', 'auto_abusive_text'),
          'We hid your comment because it seems to include abusive or sexual words. A person will check it within a day. '
          || 'You can delete it and post it again without those words.',
          'a comment held for its words is told to delete and post again');
select ok(private.pp46_auto_notice_text(t, 'auto_abusive_text') !~* 'phone', format('the words notice on %s never says phone number', t))
from unnest(array['takes', 'take_comments']) t;

select is(private.pp46_auto_notice_text(t, 'auto_phone_number'), private.b30_notice_text(t, 'hide', 'harm', true),
          format('the phone-number notice on %s reads as before', t))
from unnest(array['takes', 'take_comments']) t;

select * from finish();
rollback;

-- pp46: Takes and comments with abusive or sexual words are hidden until a person checks them
-- (Apple guideline 1.2; docs/legal/04-community-rules.md).
--
-- The API finds the words (services/trust/src/abuse.ts), hides the item, files a system report with
-- reason 'auto_abusive_text' (category harm) and tells the author. reports.reason has no check
-- list, so no table changes. This migration adds only the notice words: the automatic wording in
-- private.b30_notice_text says "phone number", which would be the wrong reason here. The
-- phone-number wording is unchanged and still comes from b30_notice_text.
--
-- The notice never names the words found.

create or replace function private.pp46_auto_notice_text(target text, reason text)
returns text language sql immutable set search_path = '' as $$
  select case
    when reason = 'auto_abusive_text' and target = 'take_comments' then
      'We hid your comment because it seems to include abusive or sexual words. A person will check it within a day. '
      || 'You can delete it and post it again without those words.'
    when reason = 'auto_abusive_text' then
      'We hid your Take because it seems to include abusive or sexual words. A person will check it within a day. '
      || 'Edit it to take those words out and it comes back at once.'
    else private.b30_notice_text(target, 'hide', 'harm', true)
  end
$$;

revoke execute on function private.pp46_auto_notice_text(text, text) from public, anon, authenticated, service_role;
grant execute on function private.pp46_auto_notice_text(text, text) to service_role;

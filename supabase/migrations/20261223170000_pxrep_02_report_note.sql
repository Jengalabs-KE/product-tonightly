-- pxrep: a report's note can hold everything one person adds to it before staff decide.
--
-- Each message is still at most 500 characters (the API's rule). The note collects them, so with room
-- for 500 in all, earlier words about someone's safety were cut. Safe to run again.
alter table public.reports drop constraint if exists reports_note_check;
alter table public.reports add constraint reports_note_check check (char_length(note) <= 8000);

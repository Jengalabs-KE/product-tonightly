# Deleting old website form entries

The site's privacy notice gives keep times. On a Netlify build (no database settings), nothing deletes old
form entries, so a person has to. Do this before the site opens, then once a month.

1. Netlify dashboard, the site, Forms. Do the same in the inbox that gets form notifications and in any export.
2. Waitlist: delete entries once Plansy has been open in that person's area for 12 months, and on request.
3. Venue claims and events: delete the contact details 12 months after we last spoke. Delete the entry when the listing is gone.
4. Removal requests: 12 months after we close one, delete the contact details. Keep a note of the request and
   what we did for 7 years, then delete that too.

A build that stores forms in the database is swept each night by `private.retention_sweep`.

Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed major 1: All the Places is now "use, allow-listed spiders only" in the summary, Table A row A1 and row pdatp; rubis_ke and goodlife_pharmacy_ke are dropped, with why.
Fixed major 2: the note (summary and row A5) and row pdgdl now require a citation and a link to gdeltproject.org wherever GDELT-based counts are used or shown, in the app and in exports. The five brief-gen rows are still five one-line rows, same columns, only the description text changed.
Files changed: knowledge/research/2026-12-08-source-sweep.md, .handover/pdswp-build.md, .handover/pdswp-fix1.md
Wiring files touched: none
Tests run and result: git diff --check origin/oracle/pdswp...HEAD: run before push, clean (see below). No code, so no test suite or linter.
Self-check against the brief:
- All the Places verdict "use, allow-listed spiders only" everywhere: summary item 1 and row A1 changed; the only other hits are the "searched" section lines, which carry no verdict.
- rubis_ke and goodlife_pharmacy_ke dropped with why: in summary item 1 and row A1 (grep -E "rubis_ke|goodlife").
- Row pdatp carries the allow-list rule and the two dropped spiders, and says an unlisted spider's records are not kept. No spider is named as allowed, because none was checked.
- GDELT: summary, row A5 and row pdgdl require the citation and link for any use, in the app and exports. The only "redistribut" hit left in the note is the quoted GDELT sentence; none in the build hand-over.
- Five brief-gen rows: still five one-line rows with the same pipe-separated columns.
Known limits: none. No spider was checked by me, so the allow-list is empty for now.
What is left or risky: findings 3 to 6 are left as they were.
- Finding 3 (matters to the build job for pdgdl): the row bars only the persons field. GDELT also holds names and quotes in V2.1AllNames, V2.1Quotations and the Events Actor1Name and Actor2Name fields. The build job should keep an allow-list of fields (date, location, theme or count, source domain) and drop every name and quote field before storage.
- Finding 4 (matters to the build jobs for pdhol and pdnsi): the MIT holidays library and the BSD-3 name-suggestion-index need their copyright and licence notice in the app's open-source notices; BSD-3 also bars using contributors' names to endorse the product.
- Finding 5 (low): the Kenya spider list lacks petrocity_ke_ug (30 features); give yield per spider (28 Nov run: Posta Kenya 622, Rubis 390, Naivas 109, Petrocity 30, Domino's 12, Papa John's 8). I did list the allow-list as empty, so the build job gets no yield figures until spiders are checked.
- Finding 6 (low): some Table B rows give owner/repo forms, which breaks the "name by project only" line.
Also: the allow-list starts empty, so the pdatp build job would keep no records until someone checks a spider.

## Founder said
nothing

Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Built the Plansy project brain under `factory/knowledge/` from the Jenga brain template: MAP, decisions index (1 to 43), rules, people (roles only), skills index, README with correction routing, six departments and the department template.
Every entry is a short fact with its source path in this repo; nothing is copied from the sources.
Checked every path, link and decision number with a script (output below).

Files changed:
- factory/knowledge/README.md
- factory/knowledge/MAP.md
- factory/knowledge/decisions.md
- factory/knowledge/rules.md
- factory/knowledge/people.md
- factory/knowledge/skills/README.md
- factory/knowledge/departments/_department/README.md (template)
- factory/knowledge/departments/{build,places-data,curation,trust-and-safety,legal-privacy,brand-design}/README.md
- .handover/plbrain-brain.md

Tests run and result:
- Link and source check (small script, not committed because it sits outside the files this part may touch; it checks every markdown link, every backticked repo path, and that decisions.md matches DECISIONS.md row for row): pass.
  `register rows 43 index rows 43 missing in register [] not indexed []`
  `links checked 26 paths checked 274 problems 0`
  One path is allowed on purpose: `START-ON-SERVER.md`. `CLAUDE.md` names it but it is not in the repo; skills/README.md says so.
- Grep for phone, email, key-shaped strings: no matches. Grep for secret, password, api key, vendor name: only the README line "no secrets".
- No lint or unit tests apply: docs only (brief: "Docs only; links must resolve").

Self-check against the brief:
- Every template file exists for this repo: `find factory/knowledge -type f` lists MAP.md, README.md, decisions.md, people.md, rules.md, skills/README.md, departments/_department/README.md and six department READMEs (13 files). No "Guide (delete when filled)" text is left (grep: none).
- MAP.md says which source wins: section "Which source wins on a conflict" (1 founder decision in DECISIONS.md, 2 hard rules in CLAUDE.md and plan/03 sections 8 to 11, 3 tested fact over report, 4 product docs and plans, 5 brain is a summary, source wins).
- Every entry in decisions.md and rules.md names a real file or decision number: the script shows 43 index rows equal the 43 register rows, and 274 backticked paths all exist. Decision numbers 142, 144, 146, 148 (cited in CLAUDE.md, Jenga agency register) are not in this repo; decisions.md says so in a note and does not list them as entries. Rules that came from them cite CLAUDE.md.
- No client data, secret or real person: the greps above. Roles only in people.md. The founder is called "the founder" everywhere (grep for his first name: none).
- The hand-over says Status: finished and is pushed (after the push below).

Known limits:
- Data classes (green, amber, red) are not defined in the template. I defined them in factory/knowledge/README.md and assigned a class to each department. This is my judgment; the curator or founder should confirm.
- Department owners are all "Founder" (or the curator from 1 Feb 2027) because the repo names no other owner role with approval power. This may change.
- Gates in rules.md come from what `plan/03` and the READMEs say is enforced in code. I did not check the code. Rules are marked "process" where no gate is named.
- Decisions index dates: 1 to 38 are dated 30 Nov 2026 as one batch (the register's header); 39 to 43 are 2 Dec 2026 from the register text and git log. Individual dates inside the batch may differ.
- "Last approved" in MAP.md says not yet approved; a person must approve it.
- `START-ON-SERVER.md` is named in CLAUDE.md but missing from the repo at this commit.
- Built from the repo at commit 9f03198; it will go stale as DECISIONS.md grows.
- The workspace had no `factory/` folder before; I created it only under `factory/knowledge/`.

What is left or risky: A person approves MAP.md (Last approved line). The curator should add new decisions to decisions.md when DECISIONS.md changes. Nothing else.

## Founder said
nothing

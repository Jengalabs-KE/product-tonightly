"""Writes _lib/terms-full.ts from docs/legal/03-venue-terms.md, word for word. Run from the repo root:
python3 "apps/web/app/(venue)/_e2e/gen-terms.py" """
import json, re
src = open("docs/legal/03-venue-terms.md").read()
body = src.split("## Tonightly venue terms", 1)[1].split("---\n\n## Notes for the advocate", 1)[0]
sections, cur, intro = [], None, []
for line in body.strip().splitlines():
    if line.startswith("### "):
        cur = {"title": line[4:].strip(), "items": []}
        sections.append(cur)
        continue
    t = line.strip()
    if not t:
        continue
    t = re.sub(r"\*\*(.+?)\*\*", r"\1", t)
    t = re.sub(r"`([^`]+)`", r"\1", t)
    t = re.sub(r"^(- |\d+\. )", "", t)
    (intro if cur is None else cur["items"]).append(t)
head = '''/**
 * The full venue terms VT-1, generated word for word from docs/legal/03-venue-terms.md (draft for
 * the advocate; placeholders in square brackets stay until it is approved). Regenerate when the
 * legal text changes: the script is in the README ("Full terms").
 */
'''
out = head + "export const FULL_TERMS_INTRO: string[] = %s;\nexport const FULL_TERMS: Array<{ title: string; items: string[] }> = %s;\n" % (
    json.dumps(intro, ensure_ascii=False, indent=2), json.dumps(sections, ensure_ascii=False, indent=2))
open("apps/web/app/(venue)/_lib/terms-full.ts", "w").write(out)

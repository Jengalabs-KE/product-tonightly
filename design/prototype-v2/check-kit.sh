#!/usr/bin/env bash
# Kit guard for prototype v2 (KIT.md, "Guard rails"). Run before every push:
#   bash design/prototype-v2/check-kit.sh            report counts per file (exit 0)
#   bash design/prototype-v2/check-kit.sh --strict   exit 1 if any rule is broken
#   bash design/prototype-v2/check-kit.sh --list     print every offending line
# Exempt on purpose: the WhatsApp mock (.wa*), the paper menu (.o-menu-pg), device chrome.
cd "$(dirname "$0")" || exit 2
STRICT=0; LIST=0
for a in "$@"; do [ "$a" = --strict ] && STRICT=1; [ "$a" = --list ] && LIST=1; done
CSS=$(ls styles-*.css); JS=$(ls screens-*.js)
EXEMPT='\.wa|wa-|o-menu-pg|\.kbd|\.sbar|\.phone|\.island'
KIT='chip|tag|btn|sheet|dock|li|grp|seg|sw|field|search|bdg|card|fcard|tile|check|steps|rav|av-wrap|pcard|gb|tabbar|nav|bar|stamp|ck|cdown|rsrc|tk-chips|vl'
fail=0
rule() { # name, pattern, files, extra-grep-v
  local name="$1" pat="$2" files="$3" ex="${4:-$EXEMPT}"
  local out; out=$(grep -nE "$pat" $files 2>/dev/null | grep -vE "$ex")
  local n; n=$(printf '%s' "$out" | grep -c . )
  printf '%-58s %5s\n' "$name" "$n"
  if [ "$n" -gt 0 ]; then
    fail=1
    printf '%s\n' "$out" | cut -d: -f1 | sort | uniq -c | sed 's/^/      /'
    [ $LIST = 1 ] && printf '%s\n' "$out" | sed 's/^/        /'
  fi
}
echo "Kit guard: local stylesheets and screen files"
rule "1 font size typed in px (use a type class or --t-*)"        'font(-size)?:[^;]*[0-9]+(\.[0-9]+)?px' "$CSS"
rule "2 hex colour in a local file (use a role token)"            '#[0-9A-Fa-f]{3,8}\b' "$CSS $JS"
rule "3 radius typed in px (use --radius-* or 50%)"               'border-radius:[^;]*[0-9]+px' "$CSS"
rule "4 raw palette token used as a role"                         'var\(--color-(neutral|status)-' "$CSS $JS"
rule "5 inline style for margin, font, colour or background"      'style="[^"]*(margin|font|color|background)' "$JS"
rule "6 local stylesheet restyles a kit class"                    "^(\.theme-(light|dark) |\.plain |\.sheet |\.scr[^ ]* |\.ops |body[^ ]* )*\.($KIT)([.:\[ ,{]|$)" "$CSS"
rule "7 font size under 12px (caption 12 is the floor)"            'font(-size)?:[^;]*\b(9|10|10\.5|11|11\.5)px' "$CSS $JS" "$EXEMPT|\.tab\b"
# 8: a screen file must not declare a top-level name the kit declares (it stops the page loading)
kitnames=$(grep -ohE '^(const|let|function) +[A-Za-z_$][A-Za-z0-9_$]*' kit.js | awk '{print $2}' | sort -u)
dups=$(grep -ohE '^(const|let|var|function) +[A-Za-z_$][A-Za-z0-9_$]*' $JS | awk '{print $2}' | sort -u | comm -12 - <(printf '%s\n' $kitnames))
n=$(printf '%s' "$dups" | grep -c .)
printf '%-58s %5s\n' "8 screen file redeclares a kit name" "$n"
[ "$n" -gt 0 ] && { fail=1; printf '      %s\n' $dups; }
echo
if [ $fail = 1 ]; then echo "Drift found. Migrate with the table in KIT.md."; [ $STRICT = 1 ] && exit 1; else echo "Clean."; fi
exit 0

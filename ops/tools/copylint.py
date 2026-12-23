#!/usr/bin/env python3
"""Honest words: a banned-word check over every alert template and screen string.

Plansy never pushes streak guilt, "last chance", "don't miss", fake scarcity, made-up countdowns or
shaming words (habit loop spec, part 4, "the never list"). This tool reads the strings that people
see (alert templates, screens, the site) and fails when one of them uses a banned word or phrase,
in English or Swahili. Standard library only (Python 3.11+). It reads files; it writes nothing.

    python3 ops/tools/copylint.py scan                      # apps, packages and services
    python3 ops/tools/copylint.py scan services/notify/src  # one folder
    python3 ops/tools/copylint.py scan --strict             # held words fail too
    python3 ops/tools/copylint.py words                     # check the word list itself
    python3 ops/tools/copylint.py text "Last chance to book"

The word list is ops/tools/copylint-words.csv. Each row has a language (en or sw), a kind, a level and an
example that the row must catch. Level `ban` fails the scan. Level `held` is reported but does not fail:
those are words that wait for a founder decision (crew streaks, "opens in 1h 12m"; habit loop part 4).
Level `ask` fails the scan too: the words can be honest or pushing and the tool cannot tell, so a
person reads the line, then fixes it or waives it with a reason.

Only strings are read, never comments or names. A real hit that is truly fine (an instruction to a
model that says what never to write, or "selling fast" quoted from a seller's own page) is waived with
`copylint-ok: <reason>` in a comment on the same line or on the line above. A waiver with no reason does nothing.
Exit codes: 0 clean, 1 hits, 2 bad input.

What it does not catch. No word list is ever complete, above all for Swahili and Sheng, where one idea
has many verb forms, spellings and English mixes. Known to pass today: a short line with no verb
("Dakika tano tu!"), "Dakika 5 kabla ya kufungwa", "Zimebaki ma-saa mawili", "Zimebaki dakika kadhaa",
"Siku zinahesabika", "Imebaki doh ya siku mbili", "Iko dakika 5 tu" (read as a distance), and a made-up end date ("Ofa inaisha kesho"). It can also
refuse a true allowance ("Kuna siku mbili tu za kurudisha"): waive that with a reason. A closure reason excuses
"inafungwa kwa <time>" only as a plain notice (the place or a short opener first, then the time, the reason and the end of
the text); any other line with a reason goes to a person, honest ones included, such as a place called by its name. A time
of day does not excuse a "saa" countdown when an action, "kabla" or "sasa" comes after the hour. A line to the reader with
"usiku huu" or the like passes only when that is the whole text; with other times of day, the same words before the hour
are not seen. A clean scan is not proof. A person who speaks Swahili checks public
copy before it goes out.
"""

from __future__ import annotations

import argparse
import csv
import html
import os
import re
import sys
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
DEFAULT_WORDS = HERE / "copylint-words.csv"
DEFAULT_DIRS = ("apps", "packages", "services")

COLUMNS = ["phrase", "lang", "kind", "level", "match", "note", "example"]
LANGS = ("en", "sw")
KINDS = ("streak", "daily_goal", "urgency", "scarcity", "countdown", "shame")
LEVELS = ("ban", "ask", "held")
MATCHES = ("word", "regex")

SCAN_EXTS = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".astro", ".html"}
JSX_EXTS = {".tsx", ".jsx", ".js"}
# Folders that are not screens: tests, builds, vendored code. Hidden folders are skipped too.
SKIP_DIRS = {"node_modules", "dist", "build", "out", "coverage", "test", "tests", "_tests", "__tests__",
             "e2e", "__snapshots__", "__mocks__", "vendor"}
SKIP_FILE = re.compile(r"\.(?:test|spec|stories|min)\.|\.d\.[cm]?ts$|[Ss]tories\.[jt]sx?$")  # stories: the dev gallery
WAIVER = re.compile(r"copylint-ok:\s*\S")
COMMENT_LINE = re.compile(r"^\s*(?://|/\*|\*|\{/\*|<!--)")


class WordListError(Exception):
    pass


@dataclass
class Word:
    phrase: str
    lang: str
    kind: str
    level: str
    match: str
    note: str
    example: str
    _re: re.Pattern[str] | None = field(default=None, init=False, repr=False, compare=False)

    def pattern(self) -> str:
        if self.match == "regex":
            return self.phrase
        parts = [re.escape(p).replace("'", "'?") for p in self.phrase.split()]
        return r"(?<!\w)" + r"\s+".join(parts) + r"(?!\w)"

    def regex(self) -> re.Pattern[str]:
        if self._re is None:
            self._re = re.compile(self.pattern(), re.IGNORECASE)
        return self._re


@dataclass
class Hit:
    word: Word
    matched: str
    start: int


@dataclass
class Finding:
    path: str
    line: int
    word: Word
    matched: str
    snippet: str


@dataclass
class Report:
    hits: list[Finding] = field(default_factory=list)
    files: int = 0
    waived: int = 0

    def banned(self) -> list[Finding]:
        return [f for f in self.hits if f.word.level == "ban"]

    def asked(self) -> list[Finding]:
        return [f for f in self.hits if f.word.level == "ask"]

    def held(self) -> list[Finding]:
        return [f for f in self.hits if f.word.level == "held"]


# ---------------------------------------------------------------------------------------------
# The word list
# ---------------------------------------------------------------------------------------------

def load_words(path: Path | str = DEFAULT_WORDS) -> list[Word]:
    try:
        with open(path, encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            if reader.fieldnames != COLUMNS:
                raise WordListError(f"{path}: the header must be {','.join(COLUMNS)}")
            out = []
            for row in reader:
                v = {c: (row.get(c) or "").strip() for c in COLUMNS}
                for c in ("lang", "kind", "level", "match"):
                    v[c] = v[c].lower()
                out.append(Word(**v))
            return out
    except OSError as e:
        raise WordListError(f"cannot read {path}: {e}") from e


def word_problems(words: list[Word]) -> list[str]:
    """Everything wrong with a word list, as plain sentences. Empty means sound."""
    errs: list[str] = []
    seen: set[tuple[str, str]] = set()
    for n, w in enumerate(words, start=1):
        at = f"word {n} ({w.phrase[:40]!r})"
        if not w.phrase:
            errs.append(f"{at}: the phrase is empty")
        if w.lang not in LANGS:
            errs.append(f"{at}: lang {w.lang!r} must be one of {', '.join(LANGS)}")
        if w.kind not in KINDS:
            errs.append(f"{at}: kind {w.kind!r} must be one of {', '.join(KINDS)}")
        if w.level not in LEVELS:
            errs.append(f"{at}: level {w.level!r} must be one of {', '.join(LEVELS)}")
        if w.match not in MATCHES:
            errs.append(f"{at}: match {w.match!r} must be one of {', '.join(MATCHES)}")
        if (w.phrase, w.lang) in seen:
            errs.append(f"{at}: listed twice for {w.lang}")
        seen.add((w.phrase, w.lang))
        try:
            rx = w.regex()
        except re.error as e:
            errs.append(f"{at}: the regex does not compile ({e})")
            continue
        if rx.search(""):
            errs.append(f"{at}: the regex matches empty text")
        if not w.example:
            errs.append(f"{at}: the example is empty (every word needs a string it must catch)")
        elif not lint_text(w.example, [w]):
            errs.append(f"{at}: the example {w.example!r} does not match its own phrase")
    for kind in KINDS:
        for lang in LANGS:
            if not any(w.kind == kind and w.lang == lang for w in words):
                errs.append(f"no {lang} words for kind {kind}")
    return errs


def normalise(text: str) -> str:
    """Lower case, straight quotes, one space between words, no hidden characters."""
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Cf")
    text = text.translate({0x2018: "'", 0x2019: "'", 0x02BC: "'", 0x201C: '"', 0x201D: '"'})
    return re.sub(r"\s+", " ", text).strip().lower()


def lint_text(text: str, words: list[Word]) -> list[Hit]:
    """Every listed phrase in one string. An ask or held hit that overlaps a banned one is dropped."""
    norm = normalise(text)
    hits: list[Hit] = []
    for w in words:
        for m in w.regex().finditer(norm):
            if m.end() > m.start():
                hits.append(Hit(w, m.group(0), m.start()))
    bans = [(h.start, h.start + len(h.matched)) for h in hits if h.word.level == "ban"]
    hits = [h for h in hits
            if h.word.level == "ban" or not any(a < h.start + len(h.matched) and h.start < b for a, b in bans)]
    # One phrase, one report: a hit inside a longer hit of the same kind and level is dropped; equal spans keep the first row.
    def span(h: Hit) -> tuple[int, int]:
        return h.start, h.start + len(h.matched)

    def inside(h: Hit, g: Hit) -> bool:
        (a, b), (c, d) = span(h), span(g)
        return c <= a and b <= d and ((c, d) != (a, b) or hits.index(g) < hits.index(h))

    hits = [h for h in hits
            if not any(g is not h and g.word.level == h.word.level and g.word.kind == h.word.kind and inside(h, g)
                       for g in hits)]
    return sorted(hits, key=lambda h: (h.start, h.word.level != "ban", h.word.phrase))


# ---------------------------------------------------------------------------------------------
# Reading the strings out of source files
# ---------------------------------------------------------------------------------------------

_REGEX_PREV = set("(,=:[!&|?{};+-*%~^")  # '<' and '>' are left out on purpose: JSX tags and text
_KEYWORDS = {"return", "typeof", "case", "do", "else", "in", "of", "delete", "void", "throw", "new", "yield", "await"}
_ESC = {"n": " ", "t": " ", "r": " ", "b": "", "f": "", "v": "", "0": ""}


def _unescape(s: str, j: int) -> tuple[str, int]:
    """s[j] is a backslash. Returns the text it stands for and the index after it."""
    if j + 1 >= len(s):
        return "", j + 1
    c = s[j + 1]
    if c in _ESC:
        return _ESC[c], j + 2
    if c == "u":
        if s.startswith("{", j + 2):
            end = s.find("}", j + 3)
            if end > 0:
                try:
                    return chr(int(s[j + 3:end], 16)), end + 1
                except (ValueError, OverflowError):
                    return "", end + 1
        h = s[j + 2:j + 6]
        if len(h) == 4 and all(x in "0123456789abcdefABCDEF" for x in h):
            return chr(int(h, 16)), j + 6
    if c == "x":
        h = s[j + 2:j + 4]
        if len(h) == 2 and all(x in "0123456789abcdefABCDEF" for x in h):
            return chr(int(h, 16)), j + 4
    if c == "\n":
        return "", j + 2
    return c, j + 2


class _Js:
    """A small reader for JavaScript and TypeScript: finds string and template literals, skips comments
    and regex literals. Not a parser; good enough to tell copy from code."""

    def __init__(self, src: str, first_line: int = 1):
        self.s = src
        self.n = len(src)
        self.line = first_line
        self.out: list[tuple[int, str]] = []
        self.comments: list[tuple[int, int]] = []

    def run(self) -> "_Js":
        self.code(0, False)
        return self

    def code(self, i: int, in_expr: bool) -> int:
        s, n = self.s, self.n
        depth = 0
        prev = ""
        prev_word = ""
        while i < n:
            c = s[i]
            if c == "\n":
                self.line += 1
                i += 1
            elif c in " \t\r":
                i += 1
            elif c == "/" and s.startswith("//", i):
                j = s.find("\n", i)
                j = n if j < 0 else j
                self.comments.append((i, j))
                i = j
            elif c == "/" and s.startswith("/*", i):
                j = s.find("*/", i + 2)
                j = n if j < 0 else j + 2
                self.comments.append((i, j))
                self.line += s.count("\n", i, j)
                i = j
            elif c in "'\"":
                i = self.string(i, c)
                prev, prev_word = '"', ""
            elif c == "`":
                i = self.template(i)
                prev, prev_word = '"', ""
            elif c == "/":
                if prev == "" or prev in _REGEX_PREV or prev_word in _KEYWORDS:
                    end = self.regex(i)
                    if end is not None:
                        i = end
                        prev, prev_word = '"', ""
                        continue
                i += 1
                prev, prev_word = "/", ""
            elif c.isalnum() or c in "_$":
                j = i
                while j < n and (s[j].isalnum() or s[j] in "_$"):
                    j += 1
                prev, prev_word = "a", s[i:j]
                i = j
            else:
                if in_expr:
                    if c == "{":
                        depth += 1
                    elif c == "}":
                        if depth == 0:
                            return i
                        depth -= 1
                prev, prev_word = c, ""
                i += 1
        return i

    def string(self, i: int, q: str) -> int:
        s, n = self.s, self.n
        j, buf = i + 1, []
        while j < n:
            c = s[j]
            if c == "\\":
                if s.startswith("\n", j + 1):
                    self.line += 1
                t, j = _unescape(s, j)
                buf.append(t)
            elif c == q:
                self.out.append((self.line, "".join(buf)))
                return j + 1
            elif c == "\n":
                return i + 1  # not a string: an apostrophe in text
            else:
                buf.append(c)
                j += 1
        return i + 1

    def template(self, i: int) -> int:
        s, n = self.s, self.n
        start = self.line
        j, buf = i + 1, []
        while j < n:
            c = s[j]
            if c == "\\":
                if s.startswith("\n", j + 1):
                    self.line += 1
                t, j = _unescape(s, j)
                buf.append(t)
            elif c == "`":
                self.out.append((start, "".join(buf)))
                return j + 1
            elif c == "$" and s.startswith("${", j):
                j = self.code(j + 2, True)
                buf.append("0")  # a slot reads as a number, so "only ${n} left" is still caught
                j += 1
            else:
                if c == "\n":
                    self.line += 1
                buf.append(c)
                j += 1
        return n

    def regex(self, i: int) -> int | None:
        s, n = self.s, self.n
        j, in_class = i + 1, False
        while j < n and s[j] != "\n":
            c = s[j]
            if c == "\\":
                j += 2
                continue
            if c == "[":
                in_class = True
            elif c == "]":
                in_class = False
            elif c == "/" and not in_class:
                j += 1
                while j < n and s[j].isalpha():
                    j += 1
                return j
            j += 1
        return None


def _is_copy(text: str) -> bool:
    """A string a person could read. Paths, class names, keys and ids are not copy."""
    t = text.strip()
    if not any(ch.isalpha() for ch in t):
        return False
    if not any(ch.isspace() for ch in t):
        if "/" in t or t == t.lower():
            return False
    return True


def _collapse(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


_JSX_TEXT = re.compile(r"(?<=[>}])([^<>{}]+)(?=[<{])")
_CODEISH = re.compile(r"""["`\\]|=>|&&|\|\||[=!]==""")  # a chunk with these is code between braces, not text
_ENTITY = re.compile(r"&(?:#\d+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);")  # its ';' is not code
# A ';' ends a statement when a line ends or a new statement starts after it. "Hurry; tables go quickly" is text.
_CODE_SEMI = re.compile(
    r";\s*(?:$|\n|\}|(?:const|let|var|import|export|return|function|class|if|for|while|type|interface|await)\b)"
    r"|^\s*;")


def _is_code_chunk(chunk: str) -> bool:
    return bool(_CODEISH.search(chunk)) or bool(_CODE_SEMI.search(_ENTITY.sub(" ", chunk)))
_ATTR = re.compile(r"""\b(?:alt|title|aria-label|placeholder|content)=["']([^"']*)["']""")
_HTML_COMMENT = re.compile(r"<!--.*?-->", re.S)


def copy_strings(src: str, ext: str) -> list[tuple[int, str]]:
    """The (line, text) of every piece of copy in a source file: string and template literals, JSX text
    and, for .astro and .html files, the text between tags. Comments are never copy."""
    found: list[tuple[int, str]] = []
    if ext in (".astro", ".html"):
        found = _markup_strings(src, ext)
    else:
        js = _Js(src).run()
        found = list(js.out)
        if ext in JSX_EXTS:
            blank = list(src)
            for a, b in js.comments:
                for k in range(a, min(b, len(blank))):
                    if blank[k] != "\n":
                        blank[k] = " "
            clean = "".join(blank)
            for m in _JSX_TEXT.finditer(clean):
                chunk = m.group(1)
                if _is_code_chunk(chunk):
                    continue
                lead = len(chunk) - len(chunk.lstrip())
                found.append((1 + clean.count("\n", 0, m.start(1) + lead), html.unescape(chunk)))
    out, seen = [], set()
    for line, text in found:
        text = _collapse(text)
        if _is_copy(text) and (line, text) not in seen:
            seen.add((line, text))
            out.append((line, text))
    return sorted(out, key=lambda x: x[0])


def _markup_strings(src: str, ext: str) -> list[tuple[int, str]]:
    lines = src.split("\n")
    found: list[tuple[int, str]] = []
    body_from = 0
    if ext == ".astro" and lines and lines[0].strip() == "---":
        end = next((k for k in range(1, len(lines)) if lines[k].strip() == "---"), None)
        if end is not None:
            found.extend(_Js("\n".join(lines[1:end]), first_line=2).run().out)
            body_from = end + 1
    body = "\n".join(lines[body_from:])
    body = _HTML_COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), body)
    for k, line in enumerate(body.split("\n"), start=body_from + 1):
        for a in _ATTR.finditer(line):
            found.append((k, html.unescape(a.group(1))))
        text = html.unescape(re.sub(r"<[^>]*>", " ", line))
        if any(ch.isalpha() for ch in text):
            found.append((k, text))
    return found


# ---------------------------------------------------------------------------------------------
# Scanning
# ---------------------------------------------------------------------------------------------

def iter_files(path: Path):
    if path.is_file():
        yield path
        return
    for dirpath, dirs, files in os.walk(path):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith("."))
        for name in sorted(files):
            p = Path(dirpath) / name
            if p.suffix in SCAN_EXTS and not SKIP_FILE.search(name):
                yield p


def _waived(lines: list[str], line: int) -> bool:
    if 1 <= line <= len(lines) and WAIVER.search(lines[line - 1]):
        return True
    return line >= 2 and bool(COMMENT_LINE.match(lines[line - 2])) and bool(WAIVER.search(lines[line - 2]))


def scan_source(src: str, ext: str, display: str, words: list[Word], report: Report) -> None:
    lines = src.split("\n")
    seen: set[tuple[int, str, str]] = set()
    for line, text in copy_strings(src, ext):
        for h in lint_text(text, words):
            key = (line, h.word.phrase, h.matched)
            if key in seen:
                continue
            seen.add(key)
            if _waived(lines, line):
                report.waived += 1
                continue
            report.hits.append(Finding(display, line, h.word, h.matched, text[:90]))


def scan(paths: list[Path], words: list[Word], root: Path | None = None) -> Report:
    report = Report()
    root = (root or REPO).resolve()
    for path in paths:
        path = Path(path)
        if not path.exists():
            raise FileNotFoundError(str(path))
        for f in iter_files(path):
            try:
                src = f.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            report.files += 1
            try:
                display = f.resolve().relative_to(root).as_posix()
            except ValueError:
                display = f.as_posix()
            scan_source(src, f.suffix, display, words, report)
    report.hits.sort(key=lambda f: (f.path, f.line, f.word.kind, f.matched))
    return report


# ---------------------------------------------------------------------------------------------
# Command line
# ---------------------------------------------------------------------------------------------

def _line(f: Finding) -> str:
    return f'{f.path}:{f.line}: [{f.word.lang} {f.word.kind}] "{f.matched}" in: {f.snippet}'


def cmd_scan(args: argparse.Namespace, words: list[Word]) -> int:
    root = Path(args.root).resolve() if args.root else REPO
    paths = [Path(p) for p in args.paths] or [root / d for d in DEFAULT_DIRS if (root / d).exists()]
    try:
        report = scan(paths, words, root)
    except FileNotFoundError as e:
        print(f"copylint: not found: {e}")
        return 2
    banned, asked, held = report.banned(), report.asked(), report.held()
    if banned:
        print("BANNED (fix the words, or waive with a reason):")
        for f in banned:
            print("  " + _line(f))
    if asked:
        print("ASK A PERSON (honest or pushing? fix the words, or waive with a reason):")
        for f in asked:
            print("  " + _line(f))
    if held:
        print("HELD (reported, not failed: waiting for a founder decision):")
        for f in held:
            print("  " + _line(f))
    print(f"copylint: {report.files} files, {len(banned)} banned, {len(held)} held, {report.waived} waived, {len(asked)} to ask")
    return 1 if banned or asked or (args.strict and held) else 0


def cmd_words(words: list[Word]) -> int:
    problems = word_problems(words)
    for p in problems:
        print(p)
    en = sum(1 for w in words if w.lang == "en")
    sw = sum(1 for w in words if w.lang == "sw")
    print(f"copylint words: {len(words)} words (en {en}, sw {sw}), {len(problems)} problems")
    return 1 if problems else 0


def cmd_text(args: argparse.Namespace, words: list[Word]) -> int:
    bad = 0
    for t in args.strings:
        for h in lint_text(t, words):
            print(f'"{h.matched}" [{h.word.lang} {h.word.kind} {h.word.level}] in: {t[:90]}')
            bad += h.word.level in ("ban", "ask") or (args.strict and h.word.level == "held")
    return 1 if bad else 0


def main(argv: list[str] | None = None) -> int:
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--words", default=str(DEFAULT_WORDS), help="the word list (default: copylint-words.csv)")
    ap = argparse.ArgumentParser(prog="copylint", description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    sp = sub.add_parser("scan", parents=[common], help="scan source files for banned words")
    sp.add_argument("paths", nargs="*", help="files or folders (default: apps, packages, services)")
    sp.add_argument("--root", help="the repo root; paths are shown relative to it")
    sp.add_argument("--strict", action="store_true", help="held words fail too")
    sub.add_parser("words", parents=[common], help="check the word list itself")
    tp = sub.add_parser("text", parents=[common], help="check strings given on the command line")
    tp.add_argument("strings", nargs="+")
    tp.add_argument("--strict", action="store_true")
    args = ap.parse_args(argv)
    try:
        words = load_words(args.words)
    except WordListError as e:
        print(f"copylint: {e}")
        return 2
    if args.cmd == "words":
        return cmd_words(words)
    problems = word_problems(words)
    if problems:
        print("copylint: the word list has problems; run `copylint.py words`")
        return 2
    return cmd_scan(args, words) if args.cmd == "scan" else cmd_text(args, words)


if __name__ == "__main__":
    sys.exit(main())

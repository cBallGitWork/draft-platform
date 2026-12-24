"""The pull-request body check, for guard_bash.py: denies a gh pr create or gh pr edit whose body
(--body, or the file --body-file names) holds a local path or a closing word near an issue number
anywhere but a bare "Closes #n" line. On gh pr create it also denies a body that lacks the
template's "## What" or its "Part of #n" / "Closes #n" line, and, where the branch changes a file that renders
a screen with an approved picture (screen_routes.py), one without ui-verifier's signature and an
"Approved vs built" section that says it "matches the approved picture" or numbers each difference
(#947; approval_gate.py lists its layout differences for the UI reskin). A body the guard can't read is denied too.
pr-reviewer's verdict is no longer asked for here: review.yml posts it as a comment on every pull request
(Craig, 4 Nov 2026: the builder only builds, and the review is a job of its own).
A title past TITLE_HARD characters is denied; one past TITLE_SOFT gets a note, not a denial
(pr_title_note; Craig, 22 Oct 2026).
Stdlib only, Python 3.9+.
"""

from __future__ import annotations

import os
import re

from parsing import MARKED
from run_command import call as run
from screen_routes import screens_changed
from where import TEXT_FILE_OPTS, arguments, runs_at, text_files

PR_CALLS = (["pr", "create"], ["pr", "edit"])
BODY_OPTS = {"-b", "--body"}
TITLE_OPTS = {"-t", "--title"}
TEXT_OPTS = BODY_OPTS | TITLE_OPTS | TEXT_FILE_OPTS  # the options read here that take a value
REPO_OPTS = {"-R", "--repo"}
REMOTE = re.compile(r"([^/:]+/[^/:]+?)(?:\.git)?/?$")  # the owner/repo ending an origin's address
TITLE_SOFT, TITLE_HARD = 100, 120  # characters
REQUIRED = ("## What",)  # the template's headings
ISSUE_LINE = re.compile(r"^(Part of|Closes) #\d+", re.M)  # the template's last line, filled in
LOCAL_PATHS = ("/Users/", "/private/tmp/")  # a Mac home folder, the session scratchpad
# One line at a time, by design: "Closes" at a line's end with "#12" starting the next, and
# "Closes https://…/issues/5", both get through. A known limit, not a promise.
CLOSING = re.compile(r"(?i)\b(close[sd]?|fix(e[sd])?|resolve[sd]?)\b[^\n#]{0,40}#\d+")
BARE_CLOSES = re.compile(r"^Closes #\d+\s*$")
USE_A_FILE = "Write the body to a file and pass it with --body-file <file>."
# ui-verifier's block for a screen with an approved picture (.claude/agents/ui-verifier.md, Output)
APPROVED_VS_BUILT = "## Approved vs built"
MATCHES = "matches the approved picture"
# ui-verifier shot the screen on main too and the two 1440 PNGs are identical: an import reached it, nothing it draws
# changed, so the differences main already has aren't this branch's (Craig, 4 Nov 2026, on #1128)
UNCHANGED = "unchanged from main"
VERIFIER_SIGNATURE = "*Verifier: ui-verifier ("  # starts the last line of ui-verifier's block
VERIFIER_SIGNED = re.compile("^" + re.escape(VERIFIER_SIGNATURE), re.M)
COMMENT = re.compile(r"<!--.*?-->", re.S)
# the section ends at the next heading but its own, as ui-verifier's pasted block repeats it
NEXT_HEADING = re.compile(r"^## (?!" + re.escape(APPROVED_VS_BUILT[3:]) + ")", re.M)
DIFFERENCE = re.compile(r"^\s*\d+\.\s+\S.*$", re.M)  # "1. Columns: …"
# ui-verifier's kinds (.claude/agents/ui-verifier.md, step 2b) that are a look detail, not the layout: a
# difference of another kind (Structure, Columns, Missing, or none named) is layout, which approval_gate.py
# lists for the UI reskin (Craig, 7 Nov 2026)
DETAIL_KINDS = ("Density", "Type", "Colour")
DETAIL = re.compile(r"^\s*\d+\.\s+(" + "|".join(DETAIL_KINDS) + r")\s*:", re.I)


def pr_call(words):
    """'create' or 'edit' and the args after it, if this simple command runs gh pr create or edit."""
    i = runs_at(words, "gh")
    if i is None or words[i + 1 : i + 3] not in PR_CALLS:
        return None
    return words[i + 2], words[i + 3 :]


def repo_of(folder):
    """The owner/repo a folder's origin points at, in lower case, or None if it has none."""
    code, out = run(folder, "git", "remote", "get-url", "origin")
    found = REMOTE.search(out.strip()) if code == 0 else None
    return found.group(1).lower() if found else None


def for_another_repo(args, folder):
    """Whether these gh pr create args open a pull request on a repository known not to be this hook's own: its
    screens and pictures are judged by its own rules (18 Nov 2026: Flol's was refused by ours, #2614). One it
    can't tell is checked as ours."""
    named = [value for opt, value in arguments(args, TEXT_OPTS | REPO_OPTS)[0] if opt in REPO_OPTS]
    target = "/".join(named[-1].lower().split("/")[-2:]) if named else repo_of(folder)
    own = repo_of(os.path.dirname(os.path.abspath(__file__)))
    return bool(target and own and target != own)


def bodies(args, cwd):
    """Each body these gh args give, as text; raises ValueError saying why one can't be read."""
    found, _ = arguments(args, TEXT_OPTS | REPO_OPTS)
    out = []
    for opt, value in found:
        if opt in BODY_OPTS:
            if MARKED.search(value):
                raise ValueError("its --body is filled in by the shell ($(…) or backticks). " + USE_A_FILE)
            out.append(value)
    return out + [_read(path, cwd) for path in text_files(args, TEXT_OPTS)]


def titles(args):
    """Each title these gh args give; one the shell fills in ($(…)) can't be measured, so is skipped."""
    found, _ = arguments(args, TEXT_OPTS)
    return [value for opt, value in found if opt in TITLE_OPTS and not MARKED.search(value)]


def long_titles(cmds, limit):
    """The titles of gh pr create or edit calls among cmds longer than limit characters."""
    calls = (pr_call(words) for words, _ in cmds)
    return [title for call in calls if call for title in titles(call[1]) if len(title) > limit]


def pr_title_note(cmds):
    """A note, never a denial, for a pull request title past the soft limit, else None."""
    long = long_titles(cmds, TITLE_SOFT)
    if not long:
        return None
    return (f"That pull request title is {len(long[0])} characters, past the soft limit of {TITLE_SOFT} "
            f"(denied past {TITLE_HARD}). Say what was wrong and what is now true in fewer words.")


def _read(path, cwd):
    if path == "-" or MARKED.search(path):
        raise ValueError(f"its --body-file ({path}) is stdin or filled in by the shell. Name a file.")
    try:
        with open(os.path.join(cwd, path), encoding="utf-8") as f:
            return f.read()
    except OSError as error:
        raise ValueError(f"its --body-file can't be read ({error.strerror}: {path}).") from None


def approved_vs_built(body):
    """The body's Approved vs built section, its HTML comments taken out, or None if it has none."""
    text = COMMENT.sub("", body)
    start = text.find(APPROVED_VS_BUILT)
    if start < 0:
        return None
    rest = text[start + len(APPROVED_VS_BUILT):]
    end = NEXT_HEADING.search(rest)
    return rest[: end.start()] if end else rest


def differences(body):
    """Each numbered difference the body's Approved vs built section lists."""
    section = approved_vs_built(body) or ""
    return [m.group(0).strip() for m in DIFFERENCE.finditer(section)]


def layout_differences(body):
    """The numbered differences that change the layout: every one but a look detail (DETAIL_KINDS)."""
    return [d for d in differences(body) if not DETAIL.match(d)]


def screen_problem(body, screens):
    """What a body for a branch that changes these screens ({route: files}) lacks, or None."""
    if not screens:
        return None
    named = ", ".join(f"{route} ({', '.join(files[:3])}{', …' if len(files) > 3 else ''})"
                      for route, files in screens.items())
    section = approved_vs_built(body)
    if not VERIFIER_SIGNED.search(body) or section is None or not (MATCHES in section or UNCHANGED in section or differences(body)):
        return (f"This branch changes a screen with an approved picture: {named}. Run the ui-verifier agent "
                f"and paste its block: a '{APPROVED_VS_BUILT}' section that says it '{MATCHES}', or '{UNCHANGED}', or numbers "
                f"each difference (1. …), and its line starting '{VERIFIER_SIGNATURE}…'.")
    return None


def body_problem(body, creating):
    """What breaks the rules in this body, with the fix, or None."""
    if creating:
        missing = [heading for heading in REQUIRED if heading not in body]
        if missing:
            return (f"The body lacks {', '.join(missing)}. Fill in the whole template "
                    "(.github/pull_request_template.md).")
        if not ISSUE_LINE.search(body):
            return "The body names no issue. Add a line 'Part of #n', or 'Closes #n' for an issue this PR finishes."
    local = next((path for path in LOCAL_PATHS if path in body), None)
    if local:
        return f"The body names a local path ({local}…). Name the file by its path in the repo."
    for line in body.splitlines():
        if CLOSING.search(line) and not BARE_CLOSES.match(line):
            return (f"A closing word sits next to an issue number ({line.strip()!r}), so merging shuts "
                    "that issue. Only a line holding just 'Closes #n' (no comment after it) may close one, "
                    "for an issue this PR finishes; elsewhere write 'Part of #n' or 'Refs #n'.")
    return None


def pr_body_problem(cmds, cwd):
    """A deny reason if a gh pr create or edit among cmds (every simple command, with its folder:
    commands.py) breaks the body rules or can't be checked, or has a title past the hard limit, else None."""
    long = long_titles(cmds, TITLE_HARD)
    if long:
        return (f"Pull request title: it is {len(long[0])} characters, past the limit of {TITLE_HARD}. "
                f"Keep it under {TITLE_SOFT}: what was wrong, and what is now true.")
    for words, here in cmds:
        call = pr_call(words)
        if not call:
            continue
        sub, args = call
        try:
            texts = bodies(args, here or cwd)
        except ValueError as error:
            return f"Can't check that pull request's body: {error}"
        if sub == "create" and not texts:
            return "gh pr create needs its body given, so the guard can check it. " + USE_A_FILE
        screens = {}
        if sub == "create" and not for_another_repo(args, here or cwd):
            try:
                screens = screens_changed(here or cwd)
            except ValueError as error:
                return f"Can't tell whether this branch changes a screen with an approved picture: {error}."
        for text in texts:
            problem = body_problem(text, sub == "create") or screen_problem(text, screens)
            if problem:
                return "Pull request body: " + problem
    return None

#!/usr/bin/env python3
"""Stop hook: a reply to Craig never names an issue or pull request by a bare number. Craig, 14 Nov 2026: "You keep
saying 1423 and NEVER say what it is"; CLAUDE.md asks for its link and what it is, and Craig wanted a check
(17 Nov 2026, #2090). It reads the turn's last reply (the payload's last_assistant_message, else the newest one in the
transcript's tail) and, on a "#" and three to five digits outside a link's address, code or owner/repo#n, exits 2 with
what to fix, which Claude Code hands back to Claude. stop_hook_active (Claude is already fixing it) lets the turn end,
so it asks once and never loops. Silent on GitHub's runners, where nobody reads the chat, and where there is no reply
to read. A payload that isn't JSON exits 1 with one line on stderr (hook_payload.py). Stdlib only, Python 3.9+.
"""

from __future__ import annotations

import json
import os
import re
import sys

from hook_payload import BadPayload, field, read_payload, report

TAIL_BYTES = 400_000  # the end of the transcript read: far more than the last reply
BLOCKED = 2  # Claude Code's exit code for "don't stop yet": stderr goes back to Claude
CODE = re.compile(r"```.*?```|`[^`\n]*`", re.S)
ADDRESS = re.compile(r"https?://\S+")
BARE = re.compile(r"(?<![\w/&#])#\d{3,5}\b")  # never o/r#12, a colour's six digits or a rank such as #1


def text_of(message):
    content = message.get("content") if isinstance(message, dict) else None
    if isinstance(content, str):
        return content
    parts = content if isinstance(content, list) else []
    return "\n".join(p.get("text") or "" for p in parts if isinstance(p, dict) and p.get("type") == "text")


def last_reply(transcript):
    """The newest assistant message with words in the transcript's tail, or ""."""
    try:
        with open(transcript, "rb") as handle:
            handle.seek(0, 2)
            handle.seek(max(0, handle.tell() - TAIL_BYTES))
            lines = handle.read().decode("utf-8", errors="ignore").splitlines()
    except OSError:
        return ""
    for line in reversed(lines):
        try:
            entry = json.loads(line)
        except json.JSONDecodeError:
            continue  # the first line of a tail is cut mid-way
        if isinstance(entry, dict) and entry.get("type") == "assistant" and text_of(entry.get("message")).strip():
            return text_of(entry["message"])
    return ""


def bare_numbers(reply):
    """Each bare number in the reply, once, in order."""
    return list(dict.fromkeys(BARE.findall(ADDRESS.sub(" ", CODE.sub(" ", reply)))))


def main():
    try:
        payload = read_payload()
        active = field(payload, "stop_hook_active", bool, False)
        reply = field(payload, "last_assistant_message", str, "") or last_reply(field(payload, "transcript_path", str, ""))
    except BadPayload as error:
        return report(error, "the reply wasn't checked for bare numbers")
    found = [] if active or os.environ.get("GITHUB_ACTIONS") else bare_numbers(reply)
    if not found:
        return 0
    print(f"Your reply names {', '.join(found)} by number alone, and Craig can't tell what that is. Say it again in one "
          "short line each: its full GitHub link and what it is. Don't repeat the rest of the reply.", file=sys.stderr)
    return BLOCKED


if __name__ == "__main__":
    sys.exit(main())

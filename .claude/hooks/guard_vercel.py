#!/usr/bin/env python3
"""PreToolUse guard: no session puts code on the live site around the merge to main (forge#56). settings.json's
deny list names the Vercel connector's deploying tools by the id the connector has today, and a connector added
again gets a new one, so the list would go quiet with nothing saying so (#2550; Craig, 17 Nov 2026: "Add a check").
This denies the same tools whatever id they come under, and says so when the id isn't one the list holds. A payload
it can't read is denied (guard_run.run_guard). Stdlib only, Python 3.9+.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from guard_run import run_guard
from hook_payload import field

DEPLOYING = ("create_deployment", "request_promote", "request_rollback", "assign_alias")
TOOL = re.compile(r"^mcp__.+__(" + "|".join(DEPLOYING) + r")$")
SETTINGS = Path(__file__).resolve().parent.parent / "settings.json"
DENIED = "{tool} puts code on the live site around the merge to main, which no session does: live moves up once a day."
STALE = (" settings.json's deny list doesn't name it: the Vercel connector's id has changed, so put the new one there.")


def listed(tool):
    try:
        return tool in json.loads(SETTINGS.read_text(encoding="utf-8"))["permissions"]["deny"]
    except (OSError, ValueError, KeyError, TypeError):
        return False


def decide(payload):
    """(deny reason, note): the note is never used."""
    tool = field(payload, "tool_name", str, "")
    if not TOOL.match(tool):
        return None, None
    return DENIED.format(tool=tool) + ("" if listed(tool) else STALE), None


if __name__ == "__main__":
    sys.exit(run_guard("Vercel", decide))

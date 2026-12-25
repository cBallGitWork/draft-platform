#!/usr/bin/env python3
"""PreToolUse guard: one session per project, and sessions don't talk to each other. Craig, 5 Nov
2026: "sessions bleed into each other", after three sessions on this repo messaged one another and
he moved work between them himself. Denies a message to another session (SendMessage to a local_…
id, or the session tools' send_message) and starting a session from this one (start_session,
hand_off_to_session). A message to a subagent this session spawned (an agent id, a name) is the
session's own and goes through. One hub may talk to its spokes and they to it, nobody else (Craig,
9 Dec 2026: "use this as a hub for controlling them"): ~/.claude/hub-sessions.json names them,
{"hub": "local_…", "spokes": ["local_…"]}, and the sender is the app's CLAUDE_CODE_HOST_SESSION_ID.
Builds report through GitHub and the PM dashboard, never to a
session. A payload it can't read is denied (guard_run.run_guard). Stdlib only, Python 3.9+.
"""

from __future__ import annotations

import json
import os
import sys

from guard_run import run_guard
from hook_payload import field

SESSION_ID = "local_"
STARTS = {"mcp__ccd_session__start_session", "mcp__ccd_session__hand_off_to_session"}
SENDS = {"mcp__ccd_session_mgmt__send_message"}
HUB_FILE = os.path.join(".claude", "hub-sessions.json")  # under the home folder: sessions span checkouts
SENDER_VAR = "CLAUDE_CODE_HOST_SESSION_ID"
ONE_SESSION = ("One session per project, and sessions don't message each other (Craig, 5 Nov 2026: \"sessions "
               "bleed into each other\"). {what}. Do the work here, or leave it on GitHub for the lead and the "
               "PM dashboard.")


def hub_pair(target):
    """Whether this session and target are the hub and one of its spokes, either way round."""
    try:
        with open(os.path.join(os.path.expanduser("~"), HUB_FILE)) as hub_file:
            hub = json.load(hub_file)
    except FileNotFoundError:
        return False
    sender = os.environ.get(SENDER_VAR, "")
    spokes = hub.get("spokes", [])
    return (sender == hub.get("hub") and target in spokes) or (sender in spokes and target == hub.get("hub"))


def decide(payload):
    tool = field(payload, "tool_name", str, "")
    tool_input = field(payload, "tool_input", dict, {})
    if tool in STARTS:
        return ONE_SESSION.format(what="Don't start or hand off to another session")
    target = field(tool_input, "session_id" if tool in SENDS else "to", str, "")
    if (tool in SENDS or (tool == "SendMessage" and target.startswith(SESSION_ID))) and not hub_pair(target):
        return ONE_SESSION.format(what="Don't message another session, beyond a hub and its spokes")
    return None


def main():
    return run_guard("one-session", lambda payload: (decide(payload), None))


if __name__ == "__main__":
    sys.exit(main())

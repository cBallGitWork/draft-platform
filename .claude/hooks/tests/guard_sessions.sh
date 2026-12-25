#!/bin/bash
# guard_sessions.py's checks: a message to another session, or starting one, is denied; a message to
# a subagent goes through; an unreadable payload is denied, never let through.
. "$(dirname "$0")/helpers.sh"


check deny guard_sessions.py "$(tool_call SendMessage '{"to":"local_1f4cec5a-0e7c-488f-b2a4-169cfc70fc31","message":"stop the draft work"}')"
check deny guard_sessions.py "$(tool_call mcp__ccd_session_mgmt__send_message '{"session_id":"local_x","message":"hi"}')"
check deny guard_sessions.py "$(tool_call mcp__ccd_session__start_session '{"title":"draft room","prompt":"x"}')"
check deny guard_sessions.py "$(tool_call mcp__ccd_session__hand_off_to_session '{"title":"x","remaining_plan":"y"}')"
says "sessions bleed into each other" guard_sessions.py "$(tool_call SendMessage '{"to":"local_abc","message":"x"}')"
check allow guard_sessions.py "$(tool_call SendMessage '{"to":"af82db1e2c4ec848a","message":"add this to the PR"}')"  # a subagent
check allow guard_sessions.py "$(tool_call SendMessage '{"to":"researcher","message":"x"}')"
check allow guard_sessions.py "$(tool_call mcp__ccd_session__mark_chapter '{"title":"x"}')"  # not a message or a start
check allow guard_sessions.py "$(tool_call mcp__ccd_session_mgmt__list_sessions '{}')"
silent guard_sessions.py "$(tool_call SendMessage '{"to":"researcher","message":"x"}')"

# The hub and its spokes, from the hub file under the throwaway home; the sender is the app's id.
mkdir -p "$HOME/.claude"
echo '{"hub":"local_hub","spokes":["local_plan","local_test"]}' >"$HOME/.claude/hub-sessions.json"
CLAUDE_CODE_HOST_SESSION_ID=local_hub check allow guard_sessions.py "$(tool_call SendMessage '{"to":"local_plan","message":"x"}')"
CLAUDE_CODE_HOST_SESSION_ID=local_hub check allow guard_sessions.py "$(tool_call mcp__ccd_session_mgmt__send_message '{"session_id":"local_test","message":"x"}')"
CLAUDE_CODE_HOST_SESSION_ID=local_test check allow guard_sessions.py "$(tool_call SendMessage '{"to":"local_hub","message":"done"}')"
CLAUDE_CODE_HOST_SESSION_ID=local_test check deny guard_sessions.py "$(tool_call SendMessage '{"to":"local_plan","message":"x"}')"  # spoke to spoke
CLAUDE_CODE_HOST_SESSION_ID=local_other check deny guard_sessions.py "$(tool_call SendMessage '{"to":"local_hub","message":"x"}')"
CLAUDE_CODE_HOST_SESSION_ID=local_hub check deny guard_sessions.py "$(tool_call SendMessage '{"to":"local_other","message":"x"}')"
CLAUDE_CODE_HOST_SESSION_ID=local_hub check deny guard_sessions.py "$(tool_call mcp__ccd_session__start_session '{"title":"x","prompt":"x"}')"

denies_unreadable guard_sessions.py
says "tool_name is int where str was expected" guard_sessions.py '{"tool_name":5}'

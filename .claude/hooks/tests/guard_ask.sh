#!/bin/bash
# guard_ask.py's checks, most of them on questions sessions really asked Craig on 5 Nov 2026: one his
# standing answers settle (merge, alpha data, the phone, a small look detail, a fix) is denied,
# in AskUserQuestion and in the next-step box's ask; a product rule or a look call is let through;
# an unreadable payload is reported, never a denial.
. "$(dirname "$0")/helpers.sh"

ask() { "$jq" -nc --arg q "$1" '{tool_name:"AskUserQuestion",tool_input:{questions:[{header:"H",question:$q,options:[]}]}}'; }
box() { "$jq" -nc --arg q "$1" '{tool_name:"mcp__ccd_turn__wrap_up",tool_input:{recap:"r",ask:$q}}'; }

# settled by a standing answer
check deny guard_ask.py "$(ask "Saved lineups (#1040): it writes saved league data (alpha only). OK to merge once green?")"
check deny guard_ask.py "$(ask "The pipeline PR #1172 is green. Shall I merge it?")"
check deny guard_ask.py "$(ask "Last season's points are worked out on dev but not on live. Shall I run the reprice on live now?")"
check deny guard_ask.py "$(ask "Alpha teams already drafted have no lineup. OK to backfill them?")"
check deny guard_ask.py "$(ask "Should I set the two-line role closer together on the phone so it fits its row?")"
check deny guard_ask.py "$(ask "Shall I make the tile's padding 12px?")"
check deny guard_ask.py "$(ask "The Sonnet reviewer fails on every PR the build bot opens. Shall I let it review the bot's PRs?")"
check deny guard_ask.py "$(ask "The gate is only a check on my side. Shall I make it a real GitHub check?")"
check deny guard_ask.py "$(ask "Want me to rerun the failed build?")"
check deny guard_ask.py "$(box "Merge #1177 now?  Is it ok to merge?")"
check deny guard_ask.py "$(box "Shall I fix the red check on #1176?")"
# one settled question among real ones denies the call, so the rest are asked again without it
check deny guard_ask.py '{"tool_name":"AskUserQuestion","tool_input":{"questions":[
  {"header":"Cameos","question":"Do a role'"'"'s points count in a cameo?"},{"header":"Merge","question":"OK to merge #1179?"}]}}'
says "Merge on green yourself" guard_ask.py "$(ask "OK to merge #1179?")"
says "alpha" guard_ask.py "$(ask "Shall I run the reprice on live now?")"

# Craig's to answer: product rules and look calls ask what should happen
check allow guard_ask.py "$(ask "Role scoring (#10): do a role's points count in a cameo? Example: a poacher comes on for 4 minutes.")"
check allow guard_ask.py "$(ask "Draft rounds (#1088): rounds = the league's maximum squad size, but the rules allow no maximum. How many rounds then?")"
check allow guard_ask.py "$(ask "Draft start (#1130): can a team whose manager left still be handed to a new manager after the start?")"
check allow guard_ask.py "$(ask "Draft ending mid-season (#1097): there's no 'starting gameweek' league rule yet. Add one?")"
check allow guard_ask.py "$(ask "Formation window (#1170): what goes in the subtitle line?")"
check allow guard_ask.py "$(ask "Should the draft also check the players left can still finish a legal squad?")"
check allow guard_ask.py "$(box "Which change first?")"
silent guard_ask.py "$(ask "How should the balance check run?")"
silent guard_ask.py "$("$jq" -nc '{tool_name:"mcp__ccd_turn__wrap_up",tool_input:{recap:"r"}}')"  # no ask
silent guard_ask.py "$("$jq" -nc '{tool_name:"Bash",tool_input:{command:"echo shall I merge"}}')"  # not a question

# an unreadable payload is said, and the question goes ahead
rejects_bad_payloads guard_ask.py
fails_loudly "questions is str" guard_ask.py '{"tool_name":"AskUserQuestion","tool_input":{"questions":"x"}}'

# at most five questions in one batch
six='{"tool_name":"AskUserQuestion","tool_input":{"questions":[{"header":"A","question":"Which day does the draft open?"},{"header":"B","question":"How many rounds with no maximum?"},{"header":"C","question":"Who picks for a team that left?"},{"header":"D","question":"Does a cameo count?"},{"header":"E","question":"What goes in the subtitle?"},{"header":"F","question":"Which crest set?"}]}}'
check deny guard_ask.py "$six"
says "at most 5 in one batch" guard_ask.py "$six"
# a question is asked once Craig answers it: the same words again within a week are refused, a new one isn't
answered() { # question answer: the PostToolUse payload of an AskUserQuestion Craig answered ("" for no answer)
  "$jq" -nc --arg q "$1" --arg a "$2" '{hook_event_name:"PostToolUse",tool_name:"AskUserQuestion",
    tool_input:{questions:[{header:"H",question:$q,options:[]}]},tool_response:{answers:{($q):$a}}}'; }
order="Draft order (#1130): where does the Draw at random button sit?"
check allow guard_ask.py "$(ask "$order")"
check allow guard_ask.py "$(ask "$order")"  # asked but not answered (refused, or met with a message): not a repeat
silent guard_ask.py "$(answered "$order" "Under the list")"
check deny guard_ask.py "$(ask "$order")"
says "Already asked" guard_ask.py "$(ask "draft order (#1130): where does the draw at random button sit")"  # words, not case or marks
check allow guard_ask.py "$(ask "Draft order (#1130): can the commissioner redraw it?")"
# a result with no answer, or no answers at all, records nothing
lineup="Lineup check (#23): does it list each out-of-position starter?"
silent guard_ask.py "$(answered "$lineup" "")"
silent guard_ask.py "$("$jq" -nc --arg q "$lineup" '{hook_event_name:"PostToolUse",tool_name:"AskUserQuestion",
  tool_input:{questions:[{header:"H",question:$q}]},tool_response:"The user sent a message instead"}')"
check allow guard_ask.py "$(ask "$lineup")"
check allow guard_ask.py "$(ask "$lineup")"  # one call's hooks can run twice: still not a repeat
# the full shape Claude Code sends (tool_response as a session transcript recorded an answered
# AskUserQuestion's result, 9 Nov 2026: {questions, answers}, answers keyed on each question's words)
crests="Crest set (#1035): club crests or plain shirts?"
real=$("$jq" -nc --arg q "$crests" '{session_id:"s",transcript_path:"/t.jsonl",cwd:"/p",permission_mode:"default",
  hook_event_name:"PostToolUse",tool_name:"AskUserQuestion",tool_use_id:"toolu_1",
  tool_input:{questions:[{question:$q,header:"Crests",multiSelect:false,
    options:[{label:"Crests",description:"Real club crests"},{label:"Shirts",description:"Plain shirts"}]}]},
  tool_response:{questions:[{question:$q,header:"Crests",multiSelect:false,
    options:[{label:"Crests",description:"Real club crests"},{label:"Shirts",description:"Plain shirts"}]}],
    answers:{($q):"Crests"}}}')
silent guard_ask.py "$real"
check deny guard_ask.py "$(ask "$crests")"
# the desktop app's shape (#2388, 15 Nov 2026): the picked answers sit in the call's input, the result is text
pitch="Pitch colour (#2388): striped or plain?"
silent guard_ask.py "$("$jq" -nc --arg q "$pitch" '{hook_event_name:"PostToolUse",tool_name:"AskUserQuestion",
  tool_input:{questions:[{header:"H",question:$q}],answers:{($q):"Plain"}},tool_response:"User has answered your questions"}')"
check deny guard_ask.py "$(ask "$pitch")"
# a result whose shape changed (no answers dict) is said on stderr, never recorded in silence
odd=$("$jq" -nc --arg q "Which kit colour?" '{hook_event_name:"PostToolUse",tool_name:"AskUserQuestion",
  tool_input:{questions:[{header:"H",question:$q}]},tool_response:{questions:[],replies:{($q):"Red"}}}')
fails_loudly "no answers dict" guard_ask.py "$odd"
# so is an answer that can't be written down
mkdir "$tmp/blocked" && touch "$tmp/blocked/draft-asked"  # a file where the hook keeps its folder
fails_loudly "it can be asked again" guard_ask.py "$(answered "Which away kit?" "Blue")" TMPDIR="$tmp/blocked"
check allow guard_ask.py "$(ask "Which kit colour?")"

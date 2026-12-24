#!/bin/bash
# bare_numbers.py's checks: a reply naming an issue by a bare number is handed back once, and a link, code, a colour,
# a rank or another repository's number never is; it reads the payload's reply, else the transcript's newest.
. "$(dirname "$0")/helpers.sh"
unset GITHUB_ACTIONS  # set on CI's runner, where the hook is silent

stop() { "$jq" -nc --arg m "$1" --argjson a "${2:-false}" '{hook_event_name:"Stop", last_assistant_message:$m, stop_hook_active:$a}'; }
hands_back() { # text payload: exit 2, with text on stderr
  local out code; out=$(printf '%s' "$2" | "$hooks/bare_numbers.py" 2>&1); code=$?
  { [ "$code" -eq 2 ] && [[ "$out" == *"$1"* ]]; } || fail "bare_numbers.py: expected exit 2 and \"$1\", got $code: $out"
}

hands_back "#1423" "$(stop 'It waits on #1423.')"
hands_back "#1423, #1424" "$(stop 'Both (#1423 and #1424), then #1423 again')"
for fine in 'https://github.com/o/r/issues/1423, keying the site on Sportmonks' '[the rename](https://github.com/o/r/pull/9#issuecomment-1423)' \
  'cBallGitWork/draft-platform#1423' 'Run `git log --grep "#1423"`' $'```\nCloses #1423\n```' 'ink #000000 on #57e08a' 'he is #1 and #12' 'nothing here'; do
  silent bare_numbers.py "$(stop "$fine")"
done
silent bare_numbers.py "$(stop 'It waits on #1423.' true)"
silent bare_numbers.py "$(stop 'It waits on #1423.')" GITHUB_ACTIONS=true
{ echo 'cut mid-way'; echo '{"type":"assistant","message":{"content":[{"type":"text","text":"old #1111"}]}}'
  echo '{"type":"assistant","message":{"content":[{"type":"text","text":"new #2222"}]}}'
  echo '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Bash"}]}}'; } > "$tmp/chat.jsonl"
hands_back "names #2222 by" "$("$jq" -nc --arg t "$tmp/chat.jsonl" '{transcript_path:$t}')"
silent bare_numbers.py '{"transcript_path":"/nowhere"}'
rejects_bad_payloads bare_numbers.py

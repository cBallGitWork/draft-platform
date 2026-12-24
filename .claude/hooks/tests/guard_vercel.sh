#!/bin/bash
# guard_vercel.py's checks: the Vercel connector's deploying tools are denied under any connector id, an id the
# deny list lacks is named as changed, and its reads and other tools go through.
. "$(dirname "$0")/helpers.sh"

now=mcp__84f42f52-2732-4528-ab6f-b9eb615d85ea  # the id settings.json's deny list holds
for tool in create_deployment request_promote request_rollback assign_alias; do
  check deny guard_vercel.py "$(tool_call "${now}__$tool" '{}')"
  says "the Vercel connector's id has changed" guard_vercel.py "$(tool_call "mcp__0000-new__$tool" '{}')"
done
out=$(tool_call "${now}__request_promote" '{}' | "$hooks/guard_vercel.py")
[[ "$out" != *"has changed"* ]] || fail "guard_vercel.py: called the listed id changed: $out"
for tool in "${now}__get_deployment" "${now}__list_deployments" mcp__github__create_branch Bash; do
  silent guard_vercel.py "$(tool_call "$tool" '{}')"
done
denies_unreadable guard_vercel.py

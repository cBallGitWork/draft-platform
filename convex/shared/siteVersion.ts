/** The version of the server's public functions an open tab's code was built to work with
 *  (spec/12, The frame, S12.13). The site and the server release together, so a tab built now
 *  holds this number, and `release/version:current` answers with the number the server holds
 *  now: a tab whose number is behind shows the "A new version is out" bar and sends no saves.
 *
 *  Add one in the release that changes a public function so an open tab's code can't work with
 *  it: the function removed, its arguments changed (scripts/function-inputs.mjs fails without the
 *  raise), a query's answer reshaped, or a save's meaning changed. On the live site this number is
 *  the only sign: its server hides a call refused for its shape behind "Server Error" (checked 25
 *  Dec 2026, #2205), so the words src/shared/newVersion.ts looks for reach a page only elsewhere. */
export const SITE_VERSION = 12;

#!/usr/bin/env node
// The production bundle holds none of the preview's made-up data (#218): main.tsx loads the
// preview modules with a dynamic import() behind import.meta.env.DEV, which `vite build` drops.
// Fails when a file in dist/ holds a string only a preview module has. Each preview module (a .ts
// file named preview*.ts or *Preview.ts, PREVIEW_FILE below) names one string in NEEDLES, and the
// check fails first if a preview module names none, its string is no longer in it, or another
// source file holds it too, so a renamed string or a new preview module can't leave it blind and a
// shared one can't fail it for nothing.
// Run from the repo after `vite build`: `npm run build` runs both, so CI does. An argument names
// another built folder than dist/, and PREVIEW_CHECK_SOURCES (comma-separated) other source
// folders than src and convex (its tests do both).

import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { PREVIEW_FILE } from "./previewFile.mjs";

const DIST = process.argv[2] ?? "dist";
const SOURCES = (process.env.PREVIEW_CHECK_SOURCES ?? "src,convex").split(",");

/** A string only that preview module holds, by its path; null for one that holds no data of its
 *  own (its words are the app's, its match page src/competition/matchPreview.ts's, its rules row src/rules/preview.ts's, its teams
 *  src/shared/preview.ts's, its players Scouting's). */
const NEEDLES = {
  "src/app/preview.ts": "preview-sunday-league",
  "src/app/previewScoutingBeside.ts": null,
  "src/app/previewFinishedMatch.ts": "Arokodare",
  "src/admin/preview.ts": "Nick Woltemade",
  "src/admin/dubiousGoalsTab/preview.ts": "no goal was settled",
  "src/admin/testLeague/preview.ts": "preview-bot-",
  "src/admin/testGameweek/preview.ts": "no gameweek was played",
  "src/draft/preview.ts": "preview-draft-team-",
  "src/draft/previewLists.ts": "Marcos Senesi",
  "src/feedback/preview.ts": "preview-feedback-",
  "src/guide/preview.ts": "preview-section-",
  "src/gameweeks/preview.ts": "no gameweek was changed",
  "src/joining/preview.ts": "dan@example.com",
  "src/leagueSettings/preview.ts": null,
  "src/mail/preview.ts": "The league now holds up to 12 teams",
  "src/matchup/preview.ts": null,
  "src/matchup/previewMatches.ts": "' GOAL ${",
  "src/matchup/previewMen.ts": null,
  "src/home/preview.ts": "The trophy is up for grabs",
  "src/home/calendarPreview.ts": null,
  "src/myTeam/preview.ts": null,
  "src/myTeam/claims/preview.ts": "preview-claim-",
  "src/myTeam/tactics/preview.ts": "Herrington",
  "src/patches/preview.ts": "preview-patch-",
  "src/playerCard/preview.ts": "The feed gave his assist to Odegaard",
  "src/competition/matchPreview.ts": "41' GOAL Enciso",
  "src/competition/preview.ts": null,
  "src/rules/preview.ts": "preview-rules",
  "src/scoring/preview.ts": null,
  "src/scouting/movedMen/preview.ts": "add him to MOVED_MEN",
  "src/scouting/preview.ts": "Vicario",
  "src/scouting/scouts/preview.ts": "Two kind ones in three",
  "src/scouting/shortlist/preview.ts": null,
  "src/shared/preview.ts": "preview-pro-league",
  "src/shared/previewDraw.ts": "preview-league",
  "src/squads/preview.ts": "preview-team-1",
  "src/table/preview.ts": null,
  "src/table/previewDraft.ts": "K.Lewis-Potter",
  "src/trades/preview.ts": "Rogers is a better fit",
};

function fail(message) {
  console.error(`preview bundle check: ${message}`);
  process.exit(1);
}

/** Every file under `dir`, as a path from the repo. */
function filesUnder(dir) {
  return readdirSync(dir, { recursive: true })
    .map((name) => join(dir, name))
    .filter((path) => statSync(path).isFile());
}

const sources = new Map(SOURCES.flatMap(filesUnder).map((path) => [path, readFileSync(path, "utf8")]));
const previewFiles = [...sources.keys()].filter((path) => PREVIEW_FILE.test(basename(path)));
const unnamed = previewFiles.filter((path) => !Object.hasOwn(NEEDLES, path));
if (unnamed.length > 0) fail(`${unnamed.join(", ")} has no entry in NEEDLES; name a string only it holds.`);
for (const path of Object.keys(NEEDLES)) {
  if (!previewFiles.includes(path)) fail(`${path} is in NEEDLES but isn't there; take it out.`);
}
const named = Object.entries(NEEDLES).filter(([, needle]) => needle !== null);
for (const [path, needle] of named) {
  if (!sources.get(path).includes(needle)) fail(`${path} no longer holds "${needle}"; name a string it does hold.`);
  const shared = [...sources].filter(([file, text]) => file !== path && text.includes(needle)).map(([file]) => file);
  if (shared.length > 0) fail(`"${needle}" (${path}) is in ${shared.join(", ")} too; name a string only ${path} holds.`);
}

let built;
try {
  built = filesUnder(DIST);
} catch (error) {
  fail(`can't read ${DIST}/ (${error.code ?? error.message}); run vite build first.`);
}
const leaks = built.flatMap((file) => {
  const text = readFileSync(file, "utf8");
  return named.filter(([, needle]) => text.includes(needle)).map(([path, needle]) => `${file} holds "${needle}" (${path})`);
});
if (leaks.length > 0) fail(`the bundle ships preview data:\n  ${leaks.join("\n  ")}`);
console.log(`preview bundle check: none of the ${built.length} files in ${DIST}/ holds a preview module's string.`);

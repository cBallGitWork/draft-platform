// A second scorer: works every final gameweek of a site's leagues out again from the rules in spec/, with
// none of the site's own code (scripts/score-checker/), and names each team whose saved score differs,
// man by man. It then prints the table those scores make, to hold beside the site's. It only reads.
//
//   node scripts/score-checker.mjs                          staging's leagues (the deployment this checkout uses)
//   node scripts/score-checker.mjs --prod                   the live site's
//   node scripts/score-checker.mjs --league "7.54pm"        only leagues with this in their name
//   node scripts/score-checker.mjs --gameweek 17            only this gameweek, and no table
//   node scripts/score-checker.mjs --workings               every man's points, not only where a score differs
//
// It ends with 1 when anything differs. Where spec/ leaves something open the checker plays it as the site
// does and says so in its code; both scorers sharing a wrong reading is the one thing it can't show.

import { parseArgs } from "node:util";
import { bin, captured, cli } from "./live-setup/tools.mjs";
import { checkGameweek, classicStarters, tableAfter } from "./score-checker/check.mjs";
import { PREMIER_LEAGUE } from "./score-checker/values.mjs";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";

/** How many gameweeks are read at once: each is one `convex run`, which takes a second or two. */
const READS_AT_ONCE = 6;

/** Every league, and what the whole site shares. No email is read. */
const SITE_QUERY = `
const all = (table) => ctx.db.query(table).collect();
return {
  leagues: (await all("leagues")).map(({ _id, name, scoringStart, competition }) => ({ _id, name, scoringStart, competition })),
  siteScoring: (await all("siteScoring")).map(({ kind, takesEffectAt, scoring }) => ({ kind, takesEffectAt, scoring })),
  abandonedMatches: (await all("abandonedMatches")).map(({ fixtureCode }) => ({ fixtureCode })),
  gameweekStarts: await all("gameweekStarts"),
};`;

const leagueQuery = (leagueId) => `
const leagueId = ${JSON.stringify(leagueId)};
const of = (table, index) => ctx.db.query(table).withIndex(index, (q) => q.eq("leagueId", leagueId)).collect();
return {
  teams: (await of("teams", "by_leagueId_and_number")).map(({ _id, name }) => ({ _id, name })),
  leagueRules: await of("leagueRules", "by_leagueId_and_fromGameweek"),
  lineups: await of("lineups", "by_leagueId_and_teamId_and_fromGameweek"),
  finalScores: await of("finalScores", "by_leagueId_and_gameweek"),
  playedFixtures: await of("playedFixtures", "by_leagueId_and_gameweek"),
  pointsOverrides: (await of("pointsOverrides", "by_leagueId_and_playerCode")).map(({ fixtureCode, playerCode, points }) => ({ fixtureCode, playerCode, points })),
  teamOverrides: (await of("teamOverrides", "by_leagueId_and_gameweek_and_teamId")).map(({ gameweek, teamId, points }) => ({ gameweek, teamId, points })),
};`;

/** `starters` is a classic league's by team: one who left his squad before the deadline isn't kept with it, so
 *  his line is another team's kept one, or the one set by hand. */
const weekQuery = (leagueId, competition, gameweek, starters) => `
const deadlineStars = await ctx.db.query("deadlineStars")
  .withIndex("by_leagueId_and_gameweek_and_teamId", (q) => q.eq("leagueId", ${JSON.stringify(leagueId)}).eq("gameweek", ${gameweek})).collect();
const matches = (await ctx.db.query("fixtures")
  .withIndex("by_gameweek_and_droppedAt", (q) => q.eq("gameweek", ${gameweek}).eq("droppedAt", undefined)).collect())
  .filter((match) => (match.competition ?? ${competition}) === ${competition});
const men = new Set(deadlineStars.flatMap(({ players = [] }) => players.map(({ playerCode }) => playerCode)));
const records = [];
for (const { code } of matches) {
  const rows = await ctx.db.query("playerMatchStats").withIndex("by_fixtureCode_and_playerCode", (q) => q.eq("fixtureCode", code)).collect();
  for (const { fixtureCode, playerCode, played, started, stats } of rows) if (men.has(playerCode)) records.push({ fixtureCode, playerCode, played, started, stats });
}
const leftLines = [];
for (const { teamId, codes } of ${JSON.stringify(starters)}) {
  const his = new Set((deadlineStars.find((row) => row.teamId === teamId)?.players ?? []).map(({ playerCode }) => playerCode));
  for (const code of codes.filter((each) => !his.has(each))) {
    const kept = deadlineStars.flatMap(({ players = [] }) => players).find(({ playerCode }) => playerCode === code)?.line;
    const line = kept ?? (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", code)).first())?.line;
    if (line !== undefined) leftLines.push([code, line]);
  }
}
const codes = [...men];
const players = await Promise.all(codes.map((code) => ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", code)).first()));
return { deadlineStars, leftLines, matches: matches.map(({ code }) => ({ code })), records, names: codes.map((code, at) => [code, players[at]?.name ?? String(code)]) };`;

/** `work` on each item, a few at a time, its answers in the items' order. */
async function each(items, work) {
  const answers = [];
  for (let at = 0; at < items.length; at += READS_AT_ONCE) answers.push(...(await Promise.all(items.slice(at, at + READS_AT_ONCE).map(work))));
  return answers;
}

const manLine = (names) => (man) => {
  if (man.playerCode === null) return `      ${man.slot.area}/${man.slot.lane}: nobody, 0`;
  return `      ${man.slot.area}/${man.slot.lane}: ${names.get(man.playerCode)}${man.cameOn ? " (came on)" : ""}, ${man.points}`;
};

function report({ gameweek, teams, wrong, unknown, faults, worked }, names, { workings }) {
  const lines = [];
  const right = teams - wrong.length - unknown.length;
  lines.push(`  Gameweek ${gameweek}: ${right} of ${teams} scores right`);
  for (const { name, why } of unknown) lines.push(`    ${name}: can't be worked out, ${why}`);
  for (const fault of faults) lines.push(`    Wrong: ${fault}`);
  for (const { name, saved, total, men } of wrong) lines.push(`    Wrong: ${name} has ${saved} on the site and ${total} by the rules`, ...men.map(manLine(names)));
  if (workings) for (const { name, total, men } of worked) lines.push(`    ${name}: ${total}`, ...men.map(manLine(names)));
  return lines;
}

const tableLine = ({ place, name, points, won, drawn, lost, pointsFor }) =>
  `    ${place}. ${name}: ${points}${won === undefined ? "" : ` (won ${won}, drew ${drawn}, lost ${lost}, ${pointsFor} for)`}`;

/** Checks the deployment's leagues; whether everything saved is what the rules give. `exec` and `print` are
 *  swapped in tests. */
export async function checkScores({ prod = false, league: named, gameweek: only, workings = false, cwd = CHECKOUT, exec = captured, print = console.log }) {
  const read = async (query) => JSON.parse(await cli(exec, "convex", bin(cwd, "convex"), ["run", ...(prod ? ["--prod"] : []), "--inline-query", query], { cwd }));
  const { leagues, ...site } = await read(SITE_QUERY);
  const chosen = leagues.filter(({ name }) => named === undefined || name.includes(named));
  if (chosen.length === 0) throw new Error(named === undefined ? "there are no leagues to check" : `no league has "${named}" in its name`);
  let clean = true;
  let checkedAny = false;
  for (const { _id, name, scoringStart = 1, competition = PREMIER_LEAGUE } of chosen) {
    const league = { ...site, ...(await read(leagueQuery(_id))) };
    const final = [...new Set(league.finalScores.map(({ gameweek }) => gameweek))]
      .filter((gameweek) => gameweek >= scoringStart && (only === undefined || gameweek === only))
      .sort((one, other) => one - other);
    print(name);
    if (final.length === 0) {
      print("  No final gameweek to check");
      continue;
    }
    const weeks = await each(final, async (gameweek) => ({
      gameweek,
      ...(await read(weekQuery(_id, competition, gameweek, classicStarters(league, gameweek)))),
      finalScores: league.finalScores.filter((row) => row.gameweek === gameweek),
      fixtures: league.playedFixtures.find((row) => row.gameweek === gameweek)?.fixtures,
      start: startOf(site.gameweekStarts, competition, gameweek),
    }));
    const checked = weeks.map((week) => checkGameweek(league, week));
    checked.forEach((each, at) => report(each, new Map(weeks[at].names), { workings }).forEach((line) => print(line)));
    checkedAny = true;
    if (checked.some(({ wrong, unknown, faults }) => wrong.length + unknown.length + faults.length > 0)) clean = false;
    if (only === undefined) {
      print(`  Table after gameweek ${final.at(-1)}, by the rules:`);
      tableAfter(league, weeks, checked).forEach((row) => print(tableLine(row)));
    }
  }
  return clean && checkedAny;
}

/** When the gameweek began and went final, this season's: the newest row for it, if any is saved. */
const startOf = (rows, competition, gameweek) =>
  rows.filter((each) => each.gameweek === gameweek && each.competition === competition).toSorted((one, other) => one.season - other.season).at(-1);

if (ranDirectly(import.meta.url)) {
  const { values } = parseArgs({
    options: { prod: { type: "boolean" }, league: { type: "string" }, gameweek: { type: "string" }, workings: { type: "boolean" } },
  });
  const gameweek = values.gameweek === undefined ? undefined : Number(values.gameweek);
  process.exitCode = (await checkScores({ ...values, gameweek })) ? 0 : 1;
}

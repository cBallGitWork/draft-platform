import { v, type Validator } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { areaMinimumsOf, classicFormationsOf, draftRulesOf, FIRST_RULES, instructionsOf, lineLimitsOf, tieBreaksOf, tradeRulesOf } from "./firstRules";
import { getLeague, memberOf, refuse, runnerOf } from "../shared/leagueAccess";
import { recordEvent } from "../mail/letters";
import { bylineNow } from "../shared/displayNames";
import { checkSoon } from "../leagues/leagueChecks";
import { deadlineAlarmBy } from "../gameweeks/deadlineAlarm";
import { checkGamesFor, checkLeagueRules, gamesWords, UnsoundRules, whyMostGames } from "./leagueRulesCheck";
import { roundsInARoundRobin } from "../table/roundRobin";
import { heldRules, leagueRulesShape, type LeagueRules } from "./leagueRulesShape";
import { sortedJson } from "../shared/sortedJson";
import { changesFromAt, changesFromTimes, changesFromTimesWith, deadlinesOf, leavesNoGameweek, type ChangesFromTimes } from "../gameweeks/nextGameweek";
import { fixedDeadlinesOf, ofSeasonsItPlays } from "../gameweeks/passedDeadlines";
import { FIRST_GAMEWEEK, seasonGameweeks } from "../gameweeks/usedGameweeks";
import { formatChangeFrom, refuseClassicChange, savedFromOf, type SavedFrom } from "./formatLock";
import { momentIn } from "../shared/moments";
import { zoneOf } from "../signIn/timeZone";
import { isClassic, squadAsPlayed } from "./gameMode";
import { checkSquadMaximums, squadMaximumBandShape, squadMaximumFor, STARTING_SQUAD_MAXIMUMS, withSquadMaximum, type SquadMaximumBand } from "./squadMaximums";
import { historyOf, inForce, latestRules, newestRow, RULES_CHANGES_MOST, savedForm, type RulesRow } from "./rulesHistory";
import { scheduledMatches } from "../gameweeks/leagueDeadlines";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { pickTimeChanging } from "../draft/draftPickTime";
import { savedWithoutCommissioner } from "../trades/tradeReviewers";
import { draftPartsAt, forDraftOf, settingsChanged } from "./leagueSettingsPart";
import { draftStageOf } from "../draft/draftRow";

// A league's rules, held as data (spec/03; #25): a new league copies the admin's default rules, and
// its commissioner changes them from the next gameweek, so a past gameweek keeps the rules it had.
// The scoring is not among them: every league plays on the site's (../scoring/siteScoring.ts).
// Its squad maximum is the site's for its size instead (squadMaximums.ts). Until the admin has a
// screen, the defaults are set from the dashboard or the command line:
// `npx convex run rules/leagueRules:setDefaults '{"rules": {…}}'`, checked as a commissioner's are,
// and the squad maximums by size likewise:
// `npx convex run rules/leagueRules:setSquadMaximums '{"bands": [{"fromTeams": 2, "maximum": 20}, …]}'`.

/** How many of a league's newest events a stale save looks through for the letter naming who saved
 *  over it. That save came after the screen opened, so its letter is among the few filed since;
 *  past them the refusal still refuses, at the time the rules were saved, without the name. */
export const EVENTS_SEARCHED_FOR_SAVER = 100;

/** Why a change to the rules is refused besides unsound rules, in the words the person is shown. */
export const rulesRefusals = {
  tooManyChanges: `This league's rules have been changed ${RULES_CHANGES_MOST} times, the most a league can hold, so this change wasn't saved.`,
  /** Someone saved the rules after these were loaded (Craig, 22 Oct 2026: a second save warns,
   *  never silently replaces the first). `who` is their display name, or `adminByline`; null when no letter
   *  names them. */
  changedSince: (who: string | null, at: number, zone: string | undefined) =>
    `${who ?? "Someone"} saved the league's rules on ${momentIn(at, zone)}, after you opened them, so yours weren't saved.`,
  /** A deadline so long before kickoff it has passed for every gameweek left, while the old one
   *  still leaves one: saved, it would start from no gameweek and hold up every change after it
   *  (#4151). */
  deadlineTooEarly: (minutes: number) =>
    `A deadline ${minutes} minutes before kickoff has already gone for every gameweek left this season, so the change wasn't saved. Try a shorter one.`,
  /** A new league too small for the admin's default games a gameweek: the defaults are the cause. */
  defaultGamesTooMany: (games: number, maxTeams: number) =>
    `The admin's default rules play ${gamesWords(games)} a gameweek, but with ${maxTeams} teams a team can play at most ` +
    `${gamesWords(roundsInARoundRobin(maxTeams))}: ${whyMostGames(maxTeams)}.`,
  /** A new league whose defaults, with the squad maximum for its size, are unsound: the defaults
   *  or the squad maximums are the cause, not the person making the league. */
  defaultsUnsound: (maxTeams: number, reason: string) =>
    `The admin's default rules, with the squad maximum for ${maxTeams} teams, can't make this league: ${reason}`,
};

/** The rules row a screen loaded, carried with its change so a save over someone else's is
 *  refused: the latest row's id, or null for a league that had none. */
export const revisionShape = v.union(v.null(), v.id("leagueRules"));
type Revision = Id<"leagueRules"> | null;

/** Refuses a change made from rules older than the league's latest, naming who saved those and
 *  when, from the letter that said so, in the zone of `email`, who made it. */
async function refuseStale(ctx: QueryCtx, leagueId: Id<"leagues">, email: string, latestRow: RulesRow | undefined, loaded: Revision): Promise<void> {
  if ((latestRow?._id ?? null) === loaded) return;
  const zone = await zoneOf(ctx, email);
  const events = await ctx.db
    .query("leagueEvents")
    .withIndex("by_leagueId_and_at", (q) => q.eq("leagueId", leagueId))
    .order("desc")
    .take(EVENTS_SEARCHED_FOR_SAVER);
  for (const { by, at, event } of events) {
    if (event.kind === "rulesChanged") refuse(rulesRefusals.changedSince(await bylineNow(ctx, by), at, zone));
  }
  refuse(rulesRefusals.changedSince(null, latestRow?._creationTime ?? Date.now(), zone));
}

/** Refuses unsound rules, telling the commissioner or admin why: a league's, of `maxTeams` teams,
 *  or the admin's defaults, which belong to no league. */
async function refuseUnsound(ctx: QueryCtx, rules: LeagueRules, maxTeams?: number): Promise<void> {
  const gameweeks = await seasonGameweekCount(ctx);
  asRefusal(() => checkLeagueRules(rules, gameweeks, maxTeams));
}

/** Runs a check of the rules, its UnsoundRules a refusal (in `reworded`'s words, when given) and
 *  anything else the bug it is. */
function asRefusal(check: () => void, reworded: (reason: string) => string = (reason) => reason): void {
  try {
    check();
  } catch (error) {
    if (error instanceof UnsoundRules) refuse(reworded(error.message));
    throw error;
  }
}

function defaultsRow(ctx: QueryCtx) {
  return ctx.db.query("defaultLeagueRules").unique();
}

async function writeDefaults(ctx: MutationCtx, rules: LeagueRules): Promise<void> {
  const row = await defaultsRow(ctx);
  if (row === null) await ctx.db.insert("defaultLeagueRules", { rules });
  else await ctx.db.patch("defaultLeagueRules", row._id, { rules });
}

function squadMaximumsRow(ctx: QueryCtx) {
  return ctx.db.query("squadMaximums").unique();
}

/** The site's squad maximums by size; the first league a deployment makes writes the starting
 *  data (squadMaximums.ts) as them. */
async function squadMaximumBands(ctx: MutationCtx): Promise<readonly SquadMaximumBand[]> {
  const row = await squadMaximumsRow(ctx);
  if (row !== null) return row.bands;
  await ctx.db.insert("squadMaximums", { bands: [...STARTING_SQUAD_MAXIMUMS] });
  return STARTING_SQUAD_MAXIMUMS;
}

/** Gives a new league of `maxTeams` the admin's default rules from gameweek 1, every tie-break
 *  among them (`tieBreaksOf`) and its area minimums (`areaMinimumsOf`), its squad maximum the site's for that many teams. Refused if that
 *  many teams can't play their games a gameweek, or if that maximum leaves the rules unsound. The
 *  first league a deployment makes writes the first rules (firstRules.ts) as those defaults. A
 *  classic league's rules say so (spec/22, `S22.2`), with no area minimums (`S22.10`); no other's carry it. */
export async function giveDefaultRules(ctx: MutationCtx, leagueId: Id<"leagues">, maxTeams: number, classic = false): Promise<void> {
  const row = await defaultsRow(ctx);
  const held = row === null ? undefined : heldRules(row.rules);
  const defaults = held && { ...held, tieBreaks: tieBreaksOf(held), squad: { ...held.squad, minimumByArea: areaMinimumsOf(held) } };
  if (defaults === undefined) await writeDefaults(ctx, FIRST_RULES);
  const { classic: _classic, ...base } = withSquadMaximum(defaults ?? FIRST_RULES, squadMaximumFor(await squadMaximumBands(ctx), maxTeams));
  const rules: LeagueRules = classic ? { ...base, classic, squad: squadAsPlayed({ classic }, base.squad) } : base;
  const games = rules.gamesPerGameweek;
  if (games > roundsInARoundRobin(maxTeams)) refuse(rulesRefusals.defaultGamesTooMany(games, maxTeams));
  const gameweeks = await seasonGameweekCount(ctx);
  asRefusal(() => checkLeagueRules(rules, gameweeks, maxTeams), (reason) => rulesRefusals.defaultsUnsound(maxTeams, reason));
  const saved = savedWithoutCommissioner(await getLeague(ctx, leagueId), rules);
  await ctx.db.insert("leagueRules", { leagueId, fromGameweek: FIRST_GAMEWEEK, rules: saved });
}

/** Refuses `maxTeams` for a league whose `rules` play more games a gameweek than that many teams
 *  can: when its maximum is lowered. A team joining can't change it. */
export function refuseTooFewForGames(rules: LeagueRules, maxTeams: number): void {
  asRefusal(() => checkGamesFor(rules.gamesPerGameweek, maxTeams));
}

/** The parts of the rules that differ, by name: all of them, from a league that had none. Each
 *  side is read as it plays (firstRules.ts's fallbacks), so rules saved before the draft, the
 *  trades, the team instructions, the classic formations or a classic league's limits were rules
 *  differ from the first rules' values in none (#147, #1742). */
export function changedParts(from: LeagueRules | undefined, to: LeagueRules): (keyof LeagueRules)[] {
  const parts = Object.keys(leagueRulesShape.fields) as (keyof LeagueRules)[];
  if (from === undefined) return parts;
  const asPlayed = (rules: LeagueRules): LeagueRules => ({
    ...rules,
    draft: draftRulesOf(rules),
    trades: tradeRulesOf(rules),
    instructions: [...instructionsOf(rules)],
    classics: classicFormationsOf(rules),
    ...(isClassic(rules) && { lineLimits: lineLimitsOf(rules) }),
  });
  const [before, after] = [asPlayed(from), asPlayed(to)];
  return parts.filter((part) => sortedJson(before[part]) !== sortedJson(after[part]));
}

/** What the gameweek a change to `rules` takes effect from is judged on, at any minute
 *  (nextGameweek.ts's `changesFromAt`): the next not begun under the rules it replaces nor under
 *  its own deadline, and never earlier than a change already waiting. A later deadline must not
 *  reopen a gameweek the old one locked, nor an earlier one lock a gameweek the moment it is saved;
 *  and a row from before a waiting one would be overridden by it. */
export async function changesFromTimesOf(ctx: QueryCtx, leagueId: Id<"leagues">, history: readonly RulesRow[], rules: LeagueRules): Promise<ChangesFromTimes> {
  // The season's gameweeks by count, as leagueDeadlines and siteVersions walk them (#1764).
  const season = seasonGameweeks(await seasonGameweekCount(ctx)).map((number) => ({ number }));
  const matches = await scheduledMatches(ctx);
  const passed = await fixedDeadlinesOf(ctx, leagueId);
  // So a league made between seasons changes its rules from next season's gameweek 1 (#4836).
  const inForceDeadlines = await ofSeasonsItPlays(ctx, leagueId, deadlinesOf(season, matches, (gameweek) => (inForce(history, gameweek)?.rules ?? rules).deadline, passed));
  const gameweeks = inForceDeadlines.map(({ gameweek }) => ({ number: gameweek }));
  return changesFromTimesWith({ inForce: inForceDeadlines, waiting: history.at(-1)?.fromGameweek ?? FIRST_GAMEWEEK, gameweeks, matches, passed }, rules.deadline);
}

/** Saves `rules` as the league's from the gameweek they can take effect, a new format first from earlier ones
 *  (`formatChangeFrom`); a second change from one gameweek is a newer row, which wins. Files the letter saying
 *  what changed and from when; the same rules again change nothing and file nothing. Returns that gameweek, and the format's own (`savedFromOf`).
 *  Refused, with the reason, if someone saved the rules since `loaded` was the latest, if unsound, or if it
 *  changes the format once the season has begun. A league with no commissioner saves a veto as a vote (`savedWithoutCommissioner`). */
async function changeRules(ctx: MutationCtx, leagueId: Id<"leagues">, email: string, asked: LeagueRules, loaded: Revision): Promise<SavedFrom> {
  const history = await historyOf(ctx, leagueId);
  const latestRow = history.at(-1);
  await refuseStale(ctx, leagueId, email, latestRow, loaded);
  const league = await getLeague(ctx, leagueId);
  const rules = savedWithoutCommissioner(league, asked);
  await refuseUnsound(ctx, rules, league.maxTeams);
  const times = await changesFromTimesOf(ctx, leagueId, history, rules);
  const now = Date.now();
  if (leavesNoGameweek(times, now)) refuse(rulesRefusals.deadlineTooEarly(rules.deadline.minutesBeforeFirstKickoff));
  const fromGameweek = changesFromAt(times, now);
  if (latestRow !== undefined) refuseClassicChange(latestRow.rules, rules);
  const formatFrom = latestRow === undefined ? [] : await formatChangeFrom(ctx, league, { history, times, now, fromGameweek }, latestRow.rules, rules);
  const changed = changedParts(latestRow?.rules, rules);
  if (latestRow !== undefined && changed.length === 0) return { fromGameweek: latestRow.fromGameweek };
  if (history.length + formatFrom.length >= RULES_CHANGES_MOST) refuse(rulesRefusals.tooManyChanges);
  const pickSeconds = draftRulesOf(rules).pickSeconds;
  if (latestRow !== undefined && draftRulesOf(latestRow.rules).pickSeconds !== pickSeconds) await pickTimeChanging(ctx, leagueId, pickSeconds);
  const rows = [...formatFrom.map((gameweek) => ({ fromGameweek: gameweek, changes: { format: rules.format } })), { fromGameweek, ...savedForm(rules, latestRow === undefined ? undefined : changed) }];
  for (const row of rows) await ctx.db.insert("leagueRules", { leagueId, ...row });
  // New run times or deadlines can bring the league's next waiver or offer check sooner (#1998).
  await checkSoon(ctx, leagueId);
  // An earlier deadline brings forward the alarm that runs the auto team at it (#4143).
  if (changed.includes("deadline")) await deadlineAlarmBy(ctx, leagueId);
  const told = latestRow === undefined ? {} : settingsChanged(latestRow.rules, rules);
  const forDraft = forDraftOf(changed, draftPartsAt(await draftStageOf(ctx, leagueId)), fromGameweek, history[0]?.fromGameweek ?? fromGameweek);
  const saved = savedFromOf(fromGameweek, formatFrom);
  await recordEvent(ctx, leagueId, email, { kind: "rulesChanged", ...saved, changed, ...forDraft, ...told });
  return saved;
}

/** The commissioner's change, whole, made from the rules `revision` names: it takes effect from
 *  the gameweek `changesFromAt` gives of `changesFromTimesOf`. Returns that gameweek. Refused, with the reason, if the
 *  rules changed since or if unsound. Internal: no screen saves the rules whole, each saves its part
 *  (`changeLatest`), so a commissioner changes only what a screen offers (#1437). It still checks
 *  its caller runs the league, as the tests that call it act as one. */
export const change = internalMutation({
  args: { leagueId: v.id("leagues"), rules: leagueRulesShape, revision: revisionShape },
  returns: v.number(),
  handler: async (ctx, { leagueId, rules, revision }) => {
    const { email } = await runnerOf(ctx, leagueId);
    return (await changeRules(ctx, leagueId, email, rules, revision)).fromGameweek;
  },
});

/** What a screen editing part of the rules reads (`editorViewOf` validates it): the part as the
 *  latest rules have it, a waiting change's among them, the rules row it is from (for the save to
 *  carry), and what the gameweek a change would take effect from is judged on, which the screen
 *  judges at its own minute (nextGameweek.ts's `changesFromAt`): it takes no minute, so it isn't
 *  asked again every minute (#2008). For anyone in the league: a manager who doesn't run it reads
 *  them without editing (S03.12); saving is still for whoever runs it (`changeLatest`). */
export async function editorView<Part>(ctx: QueryCtx, leagueId: Id<"leagues">, partOf: (rules: LeagueRules) => Part) {
  await memberOf(ctx, leagueId);
  const history = await historyOf(ctx, leagueId);
  const latestRow = newestRow(history, leagueId);
  return { part: partOf(latestRow.rules), revision: latestRow._id, changesFrom: await changesFromTimesOf(ctx, leagueId, history, latestRow.rules) };
}

/** `editorView`'s returns validator, for a part shaped as `part`. */
export const editorViewOf = <Part extends Validator<unknown, "required", string>>(part: Part) =>
  v.object({ part, revision: v.id("leagueRules"), changesFrom: changesFromTimes });

/** A screen's change to part of the rules: the league's latest, with every tie-break, with `changed` applied, saved as
 *  `change` saves them, made from the rules `revision` names, so a change to the rest made
 *  meanwhile is neither undone nor saved over. Returns the gameweek it takes effect from, and the format's. Refused,
 *  with the reason, if they changed since, or if unsound. */
export async function changeLatest(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  revision: Revision,
  changed: (latest: LeagueRules) => LeagueRules,
): Promise<SavedFrom> {
  const { email } = await runnerOf(ctx, leagueId);
  const latest = await latestRules(ctx, leagueId);
  // Every tie-break (`tieBreaksOf`), so a league saved with fewer isn't refused a save of another
  // part, but gets them with it (S03.8; #2266).
  return await changeRules(ctx, leagueId, email, changed({ ...latest, tieBreaks: tieBreaksOf(latest) }), revision);
}

/** The admin changes the rules new leagues get. Leagues already made keep their own. */
export const setDefaults = internalMutation({
  args: { rules: leagueRulesShape },
  returns: v.null(),
  handler: async (ctx, { rules }) => {
    await refuseUnsound(ctx, rules);
    await writeDefaults(ctx, rules);
    return null;
  },
});

/** Craig changes the squad maximums by size that new leagues take theirs from (#316). Leagues
 *  already made keep their own. Refused, with the reason, if unsound. */
export const setSquadMaximums = internalMutation({
  args: { bands: v.array(squadMaximumBandShape) },
  returns: v.null(),
  handler: async (ctx, { bands }) => {
    asRefusal(() => checkSquadMaximums(bands));
    const row = await squadMaximumsRow(ctx);
    if (row === null) await ctx.db.insert("squadMaximums", { bands });
    else await ctx.db.patch("squadMaximums", row._id, { bands });
    return null;
  },
});

import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { availabilityOf } from "../shared/playerAvailability";
import { passedDeadlineOf } from "../gameweeks/passedDeadlines";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { isGameweekUsed, usedGameweeksOf } from "../gameweeks/usedGameweeks";
import { fileDaily, fileLetter, recordEvent, wholeLeague } from "../mail/letters";
import { gameModeOf, type GameMode } from "../rules/gameMode";
import { seasonRules } from "../rules/rulesHistory";
import { everyLeague } from "../shared/cappedRead";
import { leagueLabel, logFailure } from "../shared/errors";
import { callerEmail, getLeague, managerOf, powersIn, refuse, teamIn, teamsOf } from "../shared/leagueAccess";
import { eachTeam, emailFailures } from "../shared/leagueJobFailures";
import { squadMovesFrom } from "../squads/squadPlace";
import { starsLookupIn } from "../stars/playerStars";
import { closeOffersOfTeam } from "../trades/tradeClose";
import { draftIsLive } from "../draft/draftRow";
import type { RoleStars } from "../shared/starsShape";
import { autoSubs, type GameweekPlay } from "./autoSubs";
import { standingProblems, withLinesStoodOn } from "./standing";
import { firstLineup, withDroppedRoles, type FirstLineup, type FirstLineupRules } from "./firstLineup";
import { namedCodes, type Lineup, type LineupProblem, type Placement, type PlayerPositions, type RulesInMode } from "./lineup";
import { classicGapsFilled, gapFillable, onlyEmptySlots } from "./emptySlots";
import { lineupsInGameweek, type HeldLineup } from "./lineups";
import { asManagerLeftIt, storeAutoTeamLineup } from "./lineupRows";
import { lineupPlayersIn } from "../shared/lineupPlayers";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { saveGameweekOf } from "../gameweeks/saveGameweek";
import { heldCell } from "./pitch";
import { autoTeamLetters, autoTeamRefusals } from "./autoTeamWords";
import { onAutoTeam } from "./autoTeamSwitch";
import { askLateVoters } from "../leagues/askVoters";

// The auto team (spec/09, The auto team; #1207), for a manager who stops playing: it sets the
// lineup only, never dropping or adding a player. At each league deadline (deadlineRecorder.ts
// schedules `atDeadline`) it starts from the lineup its manager left and swaps any starter who is out
// (spec/06, Availability; a doubtful one stays) for the first bench player who fits, as an auto-sub
// comes on (autoSubs.ts). The swapped lineup is saved from that gameweek, so it rolls over, with the
// one he left beside it (schema/lineup.ts `asLeft`), so a man swapped out goes back in once he is
// fit (`S09.16`).
//
// A team is on it while a person has switched it on (`set`), until switched off or, if its manager
// named one, until the gameweek it ends after is over (`endAfterGameweek`, `S09.17`), or the next
// deadline if that comes first; while it has no manager, until it is
// handed on (leagues/teams.ts clears the switch); and, for one gameweek, when its lineup can't
// stand at the deadline. Fixing that lineup takes the auto-subs' way, and a slot left by one who
// left the squad that no bench player fits stays empty (#1437), and stays known as his, so the next
// deadline keeps the rest again (`S09.2`). A slot empty since the first lineup never makes it illegal
// (spec/05 `S05.49`). Only a lineup that couldn't stand as saved, and still can't, or one with such a
// slot that can now field more men, is picked from the squad as a first lineup is (firstLineup.ts),
// anyone out kept on the bench. While the league's draft is live its lineups are still filling, so
// the auto team leaves them alone, as it does in a gameweek the league doesn't play (spec/13,
// Gameweeks); a switch set to end then still goes off after it (`S09.15`). Switching on or off files a Mail letter to the whole league (spec/16).

/** The auto team's lineup, with the slots still empty for who left the squad. */
type AutoTeamLineup = FirstLineup & Pick<HeldLineup, "vacated">;

/** The auto team's lineup for the gameweek: `held` with each starter who is out, and each slot
 *  `vacated` by one who left the squad, filled as auto-subs fill them, a slot no one fits left
 *  empty; only when the lineup as saved couldn't stand either, and the subs don't make it, the
 *  squad's first lineup with anyone out kept on the bench. Pure. */
function autoTeamLineup(
  held: Pick<HeldLineup, "starters" | "bench" | "vacated">,
  positions: PlayerPositions,
  isOut: (playerCode: number) => boolean,
  rules: FirstLineupRules,
  ratingsOf: (playerCode: number) => readonly RoleStars[],
): AutoTeamLineup {
  const squad = namedCodes(held);
  const plays = new Map<number, GameweekPlay>(squad.map((playerCode) => [playerCode, isOut(playerCode) ? "didNotPlay" : "played"]));
  const { lineup: afterSubs, unfilled } = autoSubs(held, positions, plays, rules, held.vacated, ratingsOf);
  const vacated = held.vacated.filter(({ playerCode }) => unfilled.includes(playerCode));
  // In a classic league, a man who isn't out and fits goes into a slot the subs left empty (`S22.30`).
  const filling = classicGapsFilled(withGaps({ ...afterSubs, vacated, bench: afterSubs.bench.filter((code) => !isOut(code)) }), positions, rules);
  const subbed = { starters: [...afterSubs.starters, ...filling], bench: afterSubs.bench.filter((code) => !filling.some((each) => each.playerCode === code)) };
  const kept = { starters: subbed.starters.map(onThePitch), bench: [...subbed.bench], vacated };
  const saved = problemsAsSaved(held, positions, rules);
  // A slot no bench player can fill is left empty, as auto-subs leave it, and the rest of the
  // lineup stays (spec/05, Auto-subs; Craig, 12 Nov 2026, on #1437: "Leave the slot empty").
  if (saved.length === 0 || standingProblems(subbed, positions, rules).length === 0) return kept;
  const outs = new Set(squad.filter(isOut));
  const picked = firstLineup(squad, positions, rules, outs);
  // With only a slot already empty against it, it stood: picked again only to field more men.
  if (onlyEmptySlots(saved) && picked.starters.length <= kept.starters.length) return kept;
  return { ...withDroppedRoles(picked, ratingsOf, positions, held.starters), vacated: [] };
}

/** `held` with each slot `vacated` by one who left among its starters, as still held. */
const withGaps = ({ starters, bench, vacated }: Lineup & Pick<HeldLineup, "vacated">): Lineup => ({ starters: [...starters, ...vacated], bench });

/** What keeps the lineup as saved from standing, each who left the squad back in the slot he left,
 *  as auto-subs weigh it: with nothing, only a gap no bench player fits keeps it from standing now. */
function problemsAsSaved(held: Pick<HeldLineup, "starters" | "bench" | "vacated">, positions: PlayerPositions, rules: RulesInMode): LineupProblem[] {
  const asSaved = { starters: [...held.starters, ...held.vacated], bench: held.bench };
  const weighed: PlayerPositions = new Map([...positions, ...held.vacated.map(({ playerCode }) => [playerCode, []] as const)]);
  return standingProblems(asSaved, weighed, rules);
}

/** A starter auto-subs placed: every cell they hand back is on the pitch (lineupProblems refused
 *  any other before a sub). One left in place keeps the line he was set on (`S22.6`). */
const onThePitch = ({ playerCode, area, lane, role, line }: Placement) => ({
  playerCode,
  ...heldCell({ area, lane }),
  ...(role === undefined ? {} : { role }),
  ...(line === undefined ? {} : { line }),
});

/** Whether two lineups field the same starters in the same cells and roles, and the same bench. */
const sameLineup = (one: FirstLineup, other: Pick<HeldLineup, "starters" | "bench">) =>
  JSON.stringify([one.starters.map(onThePitch), one.bench]) === JSON.stringify([other.starters.map(onThePitch), other.bench]);

/** What the log says when one team's step at the deadline throws. A throw while working it out
 *  leaves the team as it was; one from a write (a letter's insert, say) can leave its new lineup
 *  saved or its switch off, so the log names both to check. */
export const autoTeamFailedLog = (teamName: string, teamId: string, gameweek: number) =>
  `The auto team's step for ${teamName} (team ${teamId}) at gameweek ${gameweek}'s deadline failed, maybe part-way; check its lineup and switch`;

/** Each team on the auto team at the league's deadline for `gameweek` has its lineup set, and a
 *  manager's switch that ends after a gameweek before this one, still on as that one never went
 *  final, goes off; then the league's
 *  stars at the deadline, and its deadline letters' lineups, are asked for. A step that fails emails
 *  the admin (S15.15), and is never tried again: a later run would read each player's availability
 *  as it is then, and change a lineup already locked. */
export const atDeadline = internalMutation({
  args: { leagueId: v.id("leagues"), gameweek: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, gameweek }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null) return null;
    await emailFailures(ctx, "autoTeam", league, await runTeams(ctx, league, gameweek));
    // Only then are the league's benches kept with their stars (#11), and its deadline letters with
    // how each lineup locked (mail/deadlineLetter.ts, `S16.15`), so both read the lineups the auto
    // team set (#2041): a job scheduled here runs once this one has committed.
    await ctx.scheduler.runAfter(0, internal.stars.deadlineStars.storeLeague, { leagueId, gameweek });
    await ctx.scheduler.runAfter(0, internal.mail.deadlineLetter.keepStood, { leagueId, gameweek });
    return null;
  },
});

/** Runs each team's step, its own lineup read inside it, so one that throws is logged and the
 *  others carry on. Returns what failed and why, for the admin's email: a line for each team, or
 *  one for the league where what every step needs can't be read. */
async function runTeams(ctx: MutationCtx, league: Doc<"leagues">, gameweek: number): Promise<string[]> {
  try {
    const rules = (await seasonRules(ctx, league._id)).inGameweek(gameweek);
    // Drafting, no lineup is set, but a switch whose gameweek has gone goes off (Craig, 24 Dec 2026, on #3491).
    const drafting = await draftIsLive(ctx, league._id);
    const teams = (await teamsOf(ctx, league._id)).filter((team) => !drafting || (team.autoTeam?.endsAfter ?? Infinity) < gameweek);
    const played = !drafting && isGameweekUsed(league, gameweek, await seasonGameweekCount(ctx));
    const deadline = await passedDeadlineOf(ctx, league._id, gameweek);
    // The league's moves since the deadline, read once for every team.
    const movesSinceOf = deadline === null ? undefined : squadMovesFrom(ctx, league._id, deadline);
    return await eachTeam(gameweek, teams, (team) => autoTeamFailedLog(team.name, team._id, gameweek), async (team) => {
      const held = (await lineupsInGameweek(ctx, league._id, [team._id], gameweek, movesSinceOf)).get(team._id)!;
      const left = (await lineupsInGameweek(ctx, league._id, [team._id], gameweek, movesSinceOf, asManagerLeftIt)).get(team._id)!;
      await runTeam(ctx, league, team, { held, left }, rules, gameModeOf(rules), gameweek, played);
    });
  } catch (error: unknown) {
    return [`Gameweek ${gameweek}: ${logFailure(`${leagueLabel(league)}'s auto team couldn't run at gameweek ${gameweek}'s deadline`, error)}`];
  }
}

/** One team's step at the deadline: its lineup set only in a gameweek the league `played`, from the
 *  one its manager `left` while a person has it on or it has no manager, else the one `held`, and
 *  its switch off once it has ended. Every read, the letters' readers among them, is done before
 *  the first write, so a throw while working it out leaves the team as it was; only a write's own
 *  throw can stop it part-way. */
async function runTeam(
  ctx: MutationCtx,
  league: Doc<"leagues">,
  team: Doc<"teams">,
  { held, left }: { held: HeldLineup; left: HeldLineup },
  rules: LeagueRules,
  mode: Pick<GameMode, "showsStars">,
  gameweek: number,
  played: boolean,
) {
  const switched = team.autoTeam;
  const endsAfter = switched?.endsAfter;
  const lapsed = endsAfter !== undefined && endsAfter < gameweek;
  const byPerson = switched !== undefined && !lapsed;
  const noManager = team.managerEmail === undefined;
  const from = byPerson || noManager ? left : held;
  const squad = namedCodes(from);
  // Who left the squad stands in his slot again for auto-subs, so his line is read too.
  const { positions, mode: lineupMode } = await lineupPlayersIn(ctx, league._id, rules, [...squad, ...from.vacated.map(({ playerCode }) => playerCode)]);
  const rulesInMode = { ...rules, mode: lineupMode };
  const problems = standingProblems(from, positions, rulesInMode);
  // An empty slot the first lineup left is never illegal (`S05.49`); one its manager saved empty, as
  // nobody fitted it, is until a man on the bench can fill it (#4203). One left since it was saved is.
  const gapsSaved = from.vacated.every(({ playerCode }) => from.savedGaps?.includes(playerCode) === true);
  const gapsIllegal = from.vacated.length > 0 && (!gapsSaved || gapFillable(from, positions, rulesInMode, rules.presets));
  // A classic lineup short of eleven takes a man signed since who fits, at the deadline (`S22.30`).
  // A team with no lineup row at all has no lineup to start short, so it is left as it was.
  const classicGap = from.fromGameweek !== null && classicGapsFilled(withGaps(from), positions, rulesInMode).length > 0;
  const illegal = classicGap || (gapsIllegal ? problems.length > 0 : !onlyEmptySlots(problems));

  let lineup: AutoTeamLineup | null = null;
  if (played && (byPerson || noManager || illegal)) {
    const outs = new Set<number>();
    for (const playerCode of squad) {
      const playing = await availabilityOf(ctx, playerCode);
      // One the football data has lost is out, as scoring takes him not to have played (spec/05, #810).
      if (playing === null || playing.availability === "out") outs.add(playerCode);
    }
    const starsOf = await starsLookupIn(ctx, squad, mode);
    const set = autoTeamLineup(from, positions, (playerCode) => outs.has(playerCode), rulesInMode, starsOf);
    if (!sameLineup(set, held)) lineup = set;
  }

  // Switched on by the app for this gameweek alone: it is off again once the lineup is set.
  const fixedLetter = lineup !== null && !byPerson && !noManager;
  // The app's letters go to the whole league, with no one's name on them.
  const readers = fixedLetter || lapsed ? await wholeLeague(ctx, league) : [];

  // Who left stays named in the slot he left, as in a lineup his manager saved, so the next deadline
  // knows it for his: lineups.ts leaves him out of the lineup as it reads the row.
  if (lineup !== null) {
    await storeAutoTeamLineup(ctx, league._id, team._id, gameweek, { starters: [...withLinesStoodOn(lineup.starters, lineupMode), ...lineup.vacated], bench: lineup.bench });
  }
  if (fixedLetter) await fileLetter(ctx, league, "lineup", readers, autoTeamLetters.fixed(team.name, gameweek));
  if (lapsed) await endSwitch(ctx, league, team, endsAfter, readers);
}

/** `team`'s switch goes off, the gameweek it `endsAfter` gone, and `readers` are told. A team with no
 *  manager stays on the auto team until handed on, so its letter waits for that. */
async function endSwitch(ctx: MutationCtx, league: Doc<"leagues">, team: Doc<"teams">, endsAfter: number, readers: Awaited<ReturnType<typeof wholeLeague>>): Promise<void> {
  await ctx.db.patch("teams", team._id, { autoTeam: undefined });
  await askLateVoters(ctx, league._id);
  if (team.managerEmail === undefined) return;
  const news = { what: "back", teamId: team._id, teamName: team.name, email: team.managerEmail } as const;
  await fileDaily(ctx, league, "lineup", readers, autoTeamLetters.ended(team.name, endsAfter), news);
}

/** What the log says when a team's switch couldn't go off as its gameweek ended: the next deadline
 *  tries again. */
const switchEndFailedLog = (teamName: string, teamId: string, gameweek: number) =>
  `Away mode couldn't end for ${teamName} (team ${teamId}) after gameweek ${gameweek}; it goes off at the next deadline`;

/** `gameweek` is over, its last match final (stats/gameweekFinals.ts): each league's switches set to end
 *  after it go off, each league in its own transaction. */
export const endEveryLeague = internalMutation({
  args: { gameweek: v.number() },
  returns: v.null(),
  handler: async (ctx, { gameweek }) => {
    for (const { _id: leagueId } of await everyLeague(ctx, "so some would stay in Away mode past their gameweek")) {
      await ctx.scheduler.runAfter(0, internal.lineup.autoTeam.endAfterGameweek, { leagueId, gameweek });
    }
    return null;
  },
});

/** `gameweek` is over: each switch in the league set to
 *  end after it goes off, with its letter (`S09.17`). Run again, it finds none. */
export const endAfterGameweek = internalMutation({
  args: { leagueId: v.id("leagues"), gameweek: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, gameweek }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null) return null;
    const ending = (await teamsOf(ctx, leagueId)).filter((team) => team.autoTeam?.endsAfter === gameweek);
    const failures = await eachTeam(gameweek, ending, (team) => switchEndFailedLog(team.name, team._id, gameweek), async (team) =>
      endSwitch(ctx, league, team, gameweek, await wholeLeague(ctx, league)),
    );
    await emailFailures(ctx, "autoTeam", league, failures);
    return null;
  },
});

/** The team's manager, the league's commissioner, its co-commissioner or the admin switches its
 *  auto team on or off. Its manager switching it on can name the gameweek it ends after (spec/09:
 *  "like CM's holiday"), from the next not yet begun. A team with no manager is on it until handed
 *  on, so it can't be switched. */
export const set = mutation({
  args: { leagueId: v.id("leagues"), teamId: v.id("teams"), on: v.boolean(), endsAfter: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, teamId, on, endsAfter }) => {
    const email = await callerEmail(ctx);
    const league = await getLeague(ctx, leagueId);
    const asked = await ctx.db.get("teams", teamId);
    const isManager = asked !== null && asked.leagueId === leagueId && asked.managerEmail === email;
    if (!isManager && !powersIn(league, email).runs) refuse(autoTeamRefusals.notYours);
    const team = await teamIn(ctx, leagueId, teamId);
    if (team.managerEmail === undefined) refuse(autoTeamRefusals.noManager);

    if (!on) {
      if (team.autoTeam === undefined) refuse(autoTeamRefusals.alreadyOff);
      await ctx.db.patch("teams", teamId, { autoTeam: undefined });
      // Back from Away mode, he counts on a commissioner vote running, so he is asked for his (S01.8, #4353).
      await askLateVoters(ctx, leagueId);
      await recordEvent(ctx, leagueId, email, { kind: "autoTeamSwitched", teamId, teamName: team.name, on, endsAfter: null });
    } else {
      if (team.autoTeam !== undefined) refuse(autoTeamRefusals.alreadyOn);
      if (endsAfter !== undefined) await checkEndsAfter(ctx, league, endsAfter, isManager);
      await switchAutoTeamOn(ctx, team, email, endsAfter);
    }
    return null;
  },
});

/** `by` switches `team`'s auto team on, to end after the gameweek named if one is: the switch above,
 *  and a test league's bots (e2e/testLeague.ts). */
export async function switchAutoTeamOn(ctx: MutationCtx, team: Doc<"teams">, by: string, endsAfter?: number): Promise<void> {
  await ctx.db.patch("teams", team._id, { autoTeam: { by, ...(endsAfter === undefined ? {} : { endsAfter }) } });
  // spec/08: its open trade offers close; a trade already in review finishes it.
  await closeOffersOfTeam(ctx, team);
  await recordEvent(ctx, team.leagueId, by, { kind: "autoTeamSwitched", teamId: team._id, teamName: team.name, on: true, endsAfter: endsAfter ?? null });
}

/** A team's auto team as its switch shows it: on or off, and the gameweek it ends after, if its
 *  manager named one. */
const autoTeamSwitch = v.object({ on: v.boolean(), endsAfter: v.union(v.number(), v.null()) });
export type AutoTeamSwitch = Infer<typeof autoTeamSwitch>;

/** A team's switch: on while a person switched it on or it has no manager (`onAutoTeam`). */
export const switchOf = (team: Doc<"teams">): AutoTeamSwitch => ({ on: onAutoTeam(team), endsAfter: team.autoTeam?.endsAfter ?? null });

/** The gameweeks an auto team may end after: each the league plays of its season's own count
 *  (#1618), from the next not yet begun to the league's last, so a league that ends early offers
 *  none after it (spec/13, Gameweeks). None once its season is over. */
async function endGameweeksOf(ctx: QueryCtx, league: Doc<"leagues">, now: number): Promise<number[]> {
  const next = await saveGameweekOf(ctx, league._id, now);
  if (next.kind !== "open") return [];
  return usedGameweeksOf(league, await seasonGameweekCount(ctx)).filter((gameweek) => gameweek >= next.gameweek);
}

/** The caller's team's auto team, for My team's header band (spec/09), with the gameweeks its
 *  manager may name for it to end after. Refused for anyone who runs no team in the league. */
export const ofMyTeam = query({
  args: { leagueId: v.id("leagues") },
  returns: v.object({ teamId: v.id("teams"), ...autoTeamSwitch.fields, endGameweeks: v.array(v.number()) }),
  handler: async (ctx, { leagueId }) => {
    const { league, team } = await managerOf(ctx, leagueId);
    return { teamId: team._id, ...switchOf(team), endGameweeks: await endGameweeksOf(ctx, league, Date.now()) };
  },
});

/** Refuses a gameweek to end after that only the manager may name, or that isn't one the league
 *  plays from the next not yet begun to its last. */
async function checkEndsAfter(ctx: MutationCtx, league: Doc<"leagues">, endsAfter: number, isManager: boolean): Promise<void> {
  if (!isManager) refuse(autoTeamRefusals.endsAfterOnlyManager);
  const choices = await endGameweeksOf(ctx, league, Date.now());
  const first = choices[0];
  const last = choices.at(-1);
  if (first === undefined || last === undefined) refuse(autoTeamRefusals.noGameweekToEnd);
  if (!choices.includes(endsAfter)) refuse(autoTeamRefusals.endsAfterOutOfRange(first, last));
}

import { v, type Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { classicFormationShape, leagueRulesShape } from "../rules/leagueRulesShape";
import { classicFormationsOf, instructionsOf, lineLimitsOf } from "../rules/firstRules";
import { gameModeOf, gameModeShape, isClassic } from "../rules/gameMode";
import { leagueDeadlineOf } from "../gameweeks/leagueDeadlines";
import { shownDeadline } from "../gameweeks/usedGameweeks";
import { clubByCode, hasLeft, playerByCode, playerNameOf, unheldPlayerWords, wholeNameOf } from "../football/clubs/players";
import { playerPositionsNow, workedOutNow } from "../positions/playerPositions";
import { howPositionsCount } from "../positions/positionSettings";
import { line, position } from "../schema";
import { chipReadsPicking } from "../shared/bookings";
import { chipFlagOf, chipFlagShape, playerFlagShape } from "../shared/playerAvailability";
import { stillToDraft } from "../draft/draftRow";
import { managerOf } from "../shared/leagueAccess";
import { squadOf } from "../squads/squadPlace";
import { shirtNumber } from "../shared/shirtNumber";
import { heldLineupShape, lineupInGameweek } from "./lineups";
import { managersElevenOf, rowInForce } from "./lineupRows";
import { saveGameweeksInHour } from "../gameweeks/saveGameweek";
import type { SeasonRules } from "../rules/rulesHistory";
import { starsLookup } from "../stars/playerStars";
import { keptOrSwitched } from "./instructions";
import { slotsSetIn } from "./lineup";
import { instructionPairShape, instructionPointsShape, instructionShape } from "./instructionsShape";
import { instructionPointsOf } from "./instructionsWords";
import { roleStarsShape } from "../shared/starsShape";
import { roleRunShape } from "../scoring/scoringSetShape";
import { siteScoringInGameweek } from "../scoring/siteVersions";
import { notPlayingOf } from "../scouting/notPlaying";

// My team's Tactics tab (#14; spec/05, The pitch): what the pitch is set from. The gameweek is the
// one a save now is from (lineups.ts's `save`), so the screen edits the lineup that save replaces,
// under that gameweek's area limits and presets, and counts down to its league deadline (the
// recorded one once passed, #150), with each player's stars, which show the role he suits (#11).

/** One player in the squad, as the pitch shows him and judges where he may stand. */
const squadMember = v.object({
  playerCode: v.number(),
  /** His name; for one the football sync doesn't hold, words saying so (#323). */
  name: v.string(),
  /** There where his plate shows his name whole (S04.64). */
  wholeName: v.optional(v.literal(true)),
  /** Null for one the football sync doesn't hold. */
  clubShortName: v.union(v.string(), v.null()),
  /** Its name in full, which the short one stands for on screen (spec/12 S12.113). */
  clubName: v.union(v.string(), v.null()),
  /** His club's code, which his shirt's colours are found by (clubColours.ts); null
   *  for one the football sync doesn't hold, who wears the shirt of a club with no colours. */
  clubCode: v.union(v.number(), v.null()),
  /** The football sync doesn't hold him: data gone wrong, kept so it shows (#323). */
  unheld: v.boolean(),
  /** He has left the Premier League (spec/12 `S12.4`): shown as left, and out to Best XI (#4402);
   *  false for one the football sync doesn't hold. */
  gone: v.boolean(),
  positions: v.array(position),
  /** In a classic league, his line, the one position he plays there (spec/22 S22.4), null while he
   *  has none (S22.21); absent in any other. */
  line: v.optional(v.union(line, v.null())),
  /** His positions flagged by a run of starts elsewhere (#23; spec/06, When positions change), each
   *  with how many in a row: the mark after his name says which is at stake. */
  flagged: v.array(v.object({ position, startsElsewhere: v.number() })),
  /** His shirt's number (#13): his manager's, else his club's, else null (squadNumbers.ts). */
  number: v.union(v.number(), v.null()),
  /** His stars for each role in each area he plays (#11), which pick the role he starts on when
   *  dropped into a slot. */
  stars: v.array(roleStarsShape),
  /** Out, doubtful or available (spec/06, Availability), which Quick Pick reads (#849) and the
   *  Lineup check flags him by; null for one the football sync doesn't hold. */
  availability: v.union(playerFlagShape.fields.availability, v.null()),
  availabilityReason: playerFlagShape.fields.availabilityReason,
  sidelineKind: playerFlagShape.fields.sidelineKind,
  /** His club has no match in the gameweek being picked (S05.97), and he can play (`noGameOf`); false for
   *  one the football sync doesn't hold. */
  noGame: chipFlagShape.fields.noGame,
  oneBookingAway: chipFlagShape.fields.oneBookingAway,
  /** No minutes in his club's last few finished gameweeks (notPlaying.ts `notPlayingOf`): tagged, and
   *  Quick Pick picks him only where nobody else fits (spec/05 `S05.83`, `S05.82`). */
  notPlaying: v.boolean(),
});

const tacticsShape = v.union(
  /** Every gameweek the league plays has begun: there is none left to set. */
  v.object({ kind: v.literal("seasonOver") }),
  /** The league is still to draft, so there is no team to pick from yet (spec/05 `S05.106`): the
   *  gameweek and its deadline alone, for My team's header. */
  v.object({ kind: v.literal("stillToDraft"), gameweek: v.number(), deadline: shownDeadline }),
  v.object({
    kind: v.literal("open"),
    gameweek: v.number(),
    deadline: shownDeadline,
    areaLimits: leagueRulesShape.fields.areaLimits,
    /** A classic league's limits on each line (spec/22 S22.9), which its lineup is judged by in
     *  place of the areas'; absent in any other. */
    lineLimits: leagueRulesShape.fields.lineLimits,
    presets: leagueRulesShape.fields.presets,
    /** The league's classic formations in force, the first rules' for rules saved before #991
     *  (firstRules.ts `classicFormationsOf`). */
    classicFormations: v.array(classicFormationShape),
    /** The league's team instructions, in its order (#990). */
    instructions: v.array(instructionShape),
    /** The lineup's two picks in force: its own where its shape still offers them, else the
     *  formation's defaults (instructions.ts). */
    picked: instructionPairShape,
    /** Each instruction's points in numbers, as the site's scoring set in the gameweek holds them
     *  (spec/05 `S05.84`): what it can gain and cost; one it doesn't score is absent. */
    instructionPoints: v.array(instructionPointsShape),
    /** In the order its players joined it. */
    squad: v.array(squadMember),
    lineup: heldLineupShape,
    /** Who has come into the eleven and who has dropped out, by name, since its manager last set it:
     *  by a signing, a drop, a trade or the auto team (spec/05 `S05.88`). */
    sinceSet: v.object({ cameIn: v.array(v.string()), droppedOut: v.array(v.string()) }),
    /** The `edit` mark of the lineup's row (lineupRows.ts), which a save sends back, and a change to
     *  tells the tab another tab saved (spec/05 `S05.55`); absent for a row not marked. */
    lineupEdit: v.optional(v.string()),
    /** What the league plays in the gameweek, for the role parts (#1582). */
    mode: gameModeShape,
    /** Each moving role's run, as the site's scoring set in the gameweek holds it (spec/05 Runs,
     *  `S05.8`): what the pitch draws. */
    runs: v.array(roleRunShape),
  }),
);
export type Tactics = Infer<typeof tacticsShape>;
export type OpenTactics = Extract<Tactics, { kind: "open" }>;

/** The Tactics tab through an hour: one answer from its start, and another from each deadline in
 *  it that moves the gameweek on (hourAnswers.ts's `answerAt` picks the minute's). */
const tacticsInHour = v.array(v.object({ from: v.number(), tactics: tacticsShape }));
export type TacticsInHour = Infer<typeof tacticsInHour>;

/** The caller's own team's lineup to set, for the next gameweek not begun, through the hour
 *  starting at `hour`. It takes the hour, never the minute, so it isn't run again, uncached, every
 *  minute (#2008). Refused for anyone who runs no team in the league. */
export const ofMyTeam = query({
  args: { leagueId: v.id("leagues"), hour: v.number() },
  returns: tacticsInHour,
  handler: async (ctx, { leagueId, hour }): Promise<TacticsInHour> => {
    const { team } = await managerOf(ctx, leagueId);
    const toDraft = await stillToDraft(ctx, leagueId);
    return Promise.all(
      (await saveGameweeksInHour(ctx, leagueId, hour)).map(async ({ from, ...save }) => ({
        from,
        tactics:
          save.kind !== "open"
            ? { kind: save.kind }
            : toDraft
              ? { kind: "stillToDraft" as const, gameweek: save.gameweek, deadline: (await leagueDeadlineOf(ctx, leagueId))(save.gameweek) }
              : await openTactics(ctx, leagueId, team._id, save),
      })),
    );
  },
});

/** The Tactics tab for `gameweek`, the one a save goes to. */
async function openTactics(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  { season, gameweek }: { season: SeasonRules; gameweek: number },
): Promise<OpenTactics> {
  const how = await howPositionsCount(ctx, leagueId);
  const members = await squadOf(ctx, teamId);
  const starsOf = await starsLookup(
    ctx,
    members.map(({ playerCode }) => playerCode),
  );
  const notPlaying = await notPlayingOf(
    ctx,
    members.map(({ playerCode }) => playerCode),
  );
  const chipReads = await chipReadsPicking(ctx, gameweek);
  const rules = season.inGameweek(gameweek);
  const classic = isClassic(rules);
  const { lineOf } = await playerPositionsNow(ctx, leagueId);
  const squad = await Promise.all(
    members.map(async (member) => {
      const { playerCode } = member;
      const player = await playerByCode(ctx, playerCode);
      const club = player === null ? null : await clubByCode(ctx, player.clubCode);
      // His positions are read as for any other player: the lineup's check says where he may stand.
      const { positions } = await workedOutNow(ctx, playerCode, how);
      return {
        playerCode,
        name: player === null ? unheldPlayerWords(playerCode) : player.name,
        ...wholeNameOf(player),
        clubShortName: club?.shortName ?? null,
        clubName: club?.name ?? null,
        clubCode: player?.clubCode ?? null,
        unheld: player === null,
        gone: player !== null && hasLeft(player),
        positions: positions.map(({ position }) => position),
        ...(classic && { line: await lineOf(playerCode) }),
        flagged: positions.flatMap(({ position, flaggedElsewhere }) => (flaggedElsewhere === null ? [] : [{ position, startsElsewhere: flaggedElsewhere }])),
        number: shirtNumber(member.number, player),
        stars: starsOf(playerCode),
        ...(player === null ? { availability: null, availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway: null } : await chipFlagOf(ctx, player, chipReads)),
        notPlaying: notPlaying.has(playerCode),
      };
    }),
  );
  const { areaLimits, presets } = rules;
  const instructions = [...instructionsOf(rules)];
  const lineup = await lineupInGameweek(ctx, leagueId, teamId, gameweek);
  const row = await rowInForce(ctx, leagueId, teamId, gameweek);
  const lineupEdit = row?.edit;
  const starting = lineup.starters.map(({ playerCode }) => playerCode);
  const wereStarting = row === null ? starting : managersElevenOf(row);
  const namesOf = (codes: readonly number[]) => Promise.all(codes.map((playerCode) => playerNameOf(ctx, playerCode)));
  const scoring = await siteScoringInGameweek(ctx, gameweek);
  return {
    kind: "open" as const,
    gameweek,
    deadline: (await leagueDeadlineOf(ctx, leagueId))(gameweek),
    areaLimits,
    ...(classic && { lineLimits: lineLimitsOf(rules) }),
    presets,
    classicFormations: classicFormationsOf(rules),
    instructions,
    picked: keptOrSwitched(lineup.instructions, slotsSetIn(lineup), presets, instructions).pair,
    squad,
    lineup,
    sinceSet: {
      cameIn: await namesOf(starting.filter((playerCode) => !wereStarting.includes(playerCode))),
      droppedOut: await namesOf(wereStarting.filter((playerCode) => !starting.includes(playerCode))),
    },
    ...(lineupEdit !== undefined && { lineupEdit }),
    mode: gameModeOf(rules),
    runs: [...(scoring.runs ?? [])],
    instructionPoints: instructionPointsOf(scoring),
  };
}

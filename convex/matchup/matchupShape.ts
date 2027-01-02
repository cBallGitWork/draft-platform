import { v, type GenericValidator, type Infer, type Validator } from "convex/values";
import { gameModeShape } from "../rules/gameMode";
import { playingState } from "../football/matches/matchScores";
import { shownDeadline } from "../gameweeks/usedGameweeks";
import { areaShape, laneShape, slotLabel } from "../lineup/pitchShape";
import { matchMarks } from "../match/matchMarks";
import { line, position, scoreRead } from "../schema";
import { instructionLines, namedCategories, roleLine } from "../scoring/breakdownShape";
import { roleRunShape } from "../scoring/scoringSetShape";
import { teamColours } from "../shared/teamColours";
import { LEAGUE_AVERAGE } from "../table/roundRobin";
import { BYE } from "../table/teamGames";

// What the matchup query sends (matchup.ts; #34): one team's head-to-head in one gameweek.

// Each status but noMatch names the match it is about by its `fixtureId`, so it opens that
// match's page (spec/10, The match page).
const slotStatus = v.union(
  /** His match is still to come: its kickoff, null while it has no time. */
  v.object({ kind: v.literal("yetToPlay"), fixtureId: v.number(), kickoff: v.union(v.number(), v.null()) }),
  /** His match is on, live or at half-time, with its clock as the newest read gives it: the match
   *  page's (#563). */
  v.object({
    kind: v.literal("playing"),
    fixtureId: v.number(),
    state: playingState,
    minute: scoreRead.fields.minutes,
    stoppage: scoreRead.fields.stoppage,
  }),
  /** All his matches are over: the last of them. */
  v.object({ kind: v.literal("finished"), fixtureId: v.number() }),
  /** His club has no match in the gameweek: a blank one. */
  v.object({ kind: v.literal("noMatch") }),
);
export type SlotStatus = Infer<typeof slotStatus>;

/** What the auto-subs did with him (spec/05, Auto-subs). */
const autoSub = v.union(
  v.null(),
  /** A starter who didn't play, and who came on for him: that man's id, which finds him (two men
   *  can share a name; #1778), and his name, which the words say. */
  v.object({ kind: v.literal("off"), playerId: v.number(), playerName: v.string() }),
  /** A bench player who came on, and for whom, the same way: no name where he filled a slot saved
   *  empty, which no man stood in (lineup/emptySlots.ts `isEmptySlot`; `S05.94`). */
  v.object({ kind: v.literal("on"), playerId: v.number(), playerName: v.union(v.string(), v.null()) }),
  /** A starter who didn't play whom no one on the bench could replace: his slot scores nothing. */
  v.object({ kind: v.literal("unreplaced") }),
);

/** One of his matches in the gameweek, broken down as the table's scorer scored his slot (spec/10:
 *  "the opposition manager needs to see why his opponent got the points"; #798): each category and
 *  his role's line, which add up to his points there, or the league's override in their place. */
export const matchBreakdown = v.object({
  /** The match, which its page opens by, and its kickoff, null while it has no time. */
  fixtureId: v.number(),
  kickoff: v.union(v.number(), v.null()),
  /** Its clubs' short names, home first, each null for one the football sync doesn't hold, and its
   *  score and clock as the newest read gives them, null before any: the breakdown names it
   *  "NFO 1–0 BRE 67'" (the approved picture), or by its kickoff while a club's name is missing. */
  home: v.union(v.string(), v.null()),
  away: v.union(v.string(), v.null()),
  /** Their names in full, which their short names stand for on screen (spec/12 S12.113). */
  homeName: v.union(v.string(), v.null()),
  awayName: v.union(v.string(), v.null()),
  score: v.union(
    v.object({
      state: scoreRead.fields.state,
      homeGoals: scoreRead.fields.homeGoals,
      awayGoals: scoreRead.fields.awayGoals,
      minutes: scoreRead.fields.minutes,
      stoppage: scoreRead.fields.stoppage,
    }),
    v.null(),
  ),
  /** His points in the match; null ("—") while his record hasn't arrived. */
  points: v.union(v.number(), v.null()),
  /** His minutes in the match, the Stats view's Min (spec/10 `S10.14`); null while his whole
   *  record hasn't arrived. */
  minutes: v.union(v.number(), v.null()),
  /** Whether his gameweek's points include it: false for the lower of a double gameweek's two under
   *  best match (spec/03) and one never played, greyed (Craig, 6 Nov 2026). */
  counted: v.boolean(),
  /** Never played (abandoned, awarded, or postponed with no new date, spec/05 S05.4, S05.6,
   *  S05.70): not counted, but never for the best match rule (#4631). Absent for any other. */
  neverPlayed: v.optional(v.literal(true)),
  /** The match was played to its end without him, as auto-subs judge it (`S10.32`). Absent for any other. */
  didNotPlay: v.optional(v.literal(true)),
  /** His goals, assists and cards in the match, the marks on his shirt (`S10.35`), from his record
   *  itself, so a stat the league doesn't price and an overridden match show theirs too. Absent for
   *  a man with none. */
  marks: v.optional(matchMarks),
  categories: namedCategories,
  /** His role's line, when he plays a role the set scores; never beside an override. */
  role: v.optional(roleLine),
  /** His team's instructions' lines, under his role's (spec/05, Team instructions); never beside
   *  an override. */
  instructions: v.optional(instructionLines),
  override: v.union(v.object({ points: v.number(), reason: v.string() }), v.null()),
});
export type MatchBreakdown = Infer<typeof matchBreakdown>;

const slot = v.object({
  playerId: v.number(),
  name: v.string(),
  /** There where his tile shows his name whole (S04.64). */
  wholeName: v.optional(v.literal(true)),
  /** The area he is priced in: his slot, the one he came on in, or his bench cell's. */
  area: areaShape,
  /** His line at the deadline in a classic league, his position there (spec/22 `S22.22`), null with none;
   *  absent in any other. */
  line: v.optional(v.union(line, v.null())),
  /** His club, whose colours his shirt wears; null for one the football sync doesn't hold. */
  clubId: v.union(v.number(), v.null()),
  /** His club's name and three letters, written after his name in the Stats view (spec/10
   *  `S10.14`); null for one the football sync doesn't hold. */
  club: v.union(v.object({ name: v.string(), shortName: v.string() }), v.null()),
  /** His shirt's number (#13) at the gameweek's deadline: his manager's, else his club's, else null;
   *  null too in a gameweek already played whose number wasn't kept (spec/10 `S10.27`). */
  number: v.union(v.number(), v.null()),
  /** Null ("—") while none of his records has arrived. */
  points: v.union(v.number(), v.null()),
  /** Whether his points count: false is greyed, a bench player not on or a starter subbed off. */
  counts: v.boolean(),
  provisional: v.boolean(),
  /** Whether the league has overridden his points in a match they count (spec/14 S14.31): the
   *  tile's figure then takes a colour of its own. */
  overridden: v.boolean(),
  status: slotStatus,
  autoSub,
  /** Each of his matches in the gameweek, broken down, kickoff first; none in a blank one. */
  breakdown: v.array(matchBreakdown),
});
export type MatchupSlot = Infer<typeof slot>;

/** The role a man plays and is priced in (spec/10, The matchup, as a live match; spec/05 Roles),
 *  named as the Tactics pitch names it. */
const role = v.object({ key: v.string(), name: v.string() });

/** The slot a man plays his role in (spec/10, The matchup, as a live match: "his slot's position
 *  label and his role's run, as on the Tactics pitch"): its lane, which with his `area` is the cell
 *  his role's run (the side's `runs`) is drawn from, and its label (pitch.ts's slotLabelOf: SS for the support striker). */
const place = v.object({ lane: laneShape, label: slotLabel });
export type MatchupPlace = Infer<typeof place>;

/** A starter: a slot, his role (the one he was given, or the slot's first; null in a classic league,
 *  which plays none, `S22.8`) and where he plays it. */
const starter = slot.extend({ role: v.union(role, v.null()), place });
export type MatchupStarter = Infer<typeof starter>;

/** A bench player: a slot, and once he has come on the role he plays (spec/05 Auto-subs), the
 *  empty slot's or in his own area his best-star one at the deadline (#11), and the slot he came on
 *  in, whose label and run are then his, not the man's he replaced (Craig, 6 Nov 2026; #850). Both
 *  null until then, and his role always in a classic league; `position`, his first, is his chip's till then (#5056). */
const benchSlot = slot.extend({ role: v.union(role, v.null()), place: v.union(place, v.null()), position: v.union(position, v.null()) });
export type MatchupBenchSlot = Infer<typeof benchSlot>;

const side = v.union(
  v.object({
    kind: v.literal("team"),
    teamId: v.id("teams"),
    teamName: v.string(),
    /** Its manager's display name, under its name (spec/25 S25.12); null while it has none. */
    managerName: v.union(v.string(), v.null()),
    /** Its colours, first to third (spec/12 S12.32), which its half of the header takes (S12.27);
     *  none for a team before any are held. */
    colours: teamColours,
    points: v.number(),
    provisional: v.boolean(),
    /** Whether the league has overridden its total for the gameweek, which `points` then is
     *  (spec/14 S14.3; #903): the override control under its name then removes it. */
    overridden: v.boolean(),
    /** Whether nobody runs it, so the auto team picks its lineup (#1207): the "Auto team" tag. */
    autoTeam: v.boolean(),
    lineup: v.object({ starters: v.array(starter), bench: v.array(benchSlot) }),
    /** The preset its men stand in once auto-subs are made, such as "4-4-2" (spec/10 `S10.31`; a
     *  side's formation "is named by its preset until its edited"); null for a shape that is none of
     *  the league's presets (#878). */
    formation: v.union(v.string(), v.null()),
    /** Each moving role's run, as the site's scoring set in the gameweek holds it (spec/05 Runs,
     *  `S05.8`): what its pitch draws, as the Tactics pitch does. */
    runs: v.array(roleRunShape),
  }),
  /** The league's average, which the odd team out plays in a league that gives it one. */
  v.object({ kind: v.literal(LEAGUE_AVERAGE), points: v.number(), provisional: v.boolean() }),
);
export type MatchupSide = Infer<typeof side>;

const opponent = v.union(v.object({ kind: v.literal("team"), teamName: v.string() }), v.object({ kind: v.literal(LEAGUE_AVERAGE) }));

/** Who a game not yet scored is against: a team with its colours, which its half of the header
 *  takes as a scored game's does (S12.27), and its id, which its name opens (S12.68); or the
 *  league's average. */
const fixtureOpponent = v.union(v.object({ kind: v.literal("team"), teamId: v.id("teams"), teamName: v.string(), colours: teamColours }), v.object({ kind: v.literal(LEAGUE_AVERAGE) }));

/** A commentary line (matchup/vidiprinter.ts): its words, and what it is worth to the men it is
 *  priced for. */
const commentaryLine = v.object({ key: v.string(), text: v.string(), points: v.union(v.string(), v.null()) });

/** Commentary, its lines `line`: every line, newest first, and whether any of the matches'
 *  commentary is delayed ("Commentary delayed"); or why it can't be read, while the scores still
 *  show. */
const commentaryOf = <Line extends Validator<Infer<typeof commentaryLine>, "required", string>>(line: Line) =>
  v.union(v.object({ kind: v.literal("read"), lines: v.array(line), delayed: v.boolean() }), unreadCommentary);

/** Commentary as a query sends it, which may not read the clock (#1550): in place of `delayed`, the
 *  moment it is delayed from (matchCommentary.ts's `delayedFrom`), 0 for already and null for not;
 *  the screen says whether it is at its minute (commentaryAt.ts). */
const heldCommentaryOf = <Line extends Validator<Infer<typeof commentaryLine>, "required", string>>(line: Line) =>
  v.union(v.object({ kind: v.literal("read"), lines: v.array(line), delayedFrom: v.union(v.number(), v.null()) }), unreadCommentary);

const unreadCommentary = v.object({ kind: v.literal("unread"), reason: v.string() });

/** The match page's commentary (spec/10). */
export const commentary = commentaryOf(commentaryLine);
export type MatchupCommentary = Infer<typeof commentary>;
export const heldCommentary = heldCommentaryOf(commentaryLine);
export type HeldCommentary = Infer<typeof heldCommentary>;

/** One of the lineups' men a line names, by his `playerId` and as the line names him ("Saka"). */
export const namedMan = v.object({ playerId: v.number(), name: v.string() });
export type NamedMan = Infer<typeof namedMan>;

/** League home's commentary (spec/12): each line with its match and the lineups' men it names, so
 *  each name opens his player card on that match (`S12.37`). */
const homeLine = commentaryLine.extend({ fixtureId: v.number(), men: v.array(namedMan) });
export const homeCommentary = commentaryOf(homeLine);
export type HomeCommentary = Infer<typeof homeCommentary>;
export const heldHomeCommentary = heldCommentaryOf(homeLine);
export type HeldHomeCommentary = Infer<typeof heldHomeCommentary>;

/** The matchup's commentary (spec/10): every line of every match with either lineup's men in it,
 *  each with the men it is about, whose lines a tapped man's cyan bar marks, and a column for each
 *  side, team then opponent, of what it moves that team's score by (readCommentary.ts; the approved
 *  picture's "Saka P / Kroos C"); a goal's match and score (`S10.37`), and the bench men whose points
 *  it shows (`S10.38`). The league's average has no column. */
const teamsLine = commentaryLine.extend({
  about: v.array(v.number()),
  columns: v.array(v.union(v.string(), v.null())),
  score: v.union(v.string(), v.null()),
  bench: v.array(v.string()),
});
export const teamsCommentary = commentaryOf(teamsLine);
export type TeamsCommentary = Infer<typeof teamsCommentary>;
const heldTeamsCommentary = heldCommentaryOf(teamsLine);
export type HeldTeamsCommentary = Infer<typeof heldTeamsCommentary>;

/** A game, its commentary `commentary`: on screen, or held as `ofTeam` sends it. */
const gameWith = <Commentary extends GenericValidator>(commentary: Commentary) =>
  v.union(
    /** The team plays nobody in the gameweek: one begun before it joined, say. */
    v.object({ kind: v.literal("none") }),
    v.object({ kind: v.literal(BYE) }),
    /** Before the deadline: who it meets, and no lineup yet. */
    v.object({ kind: v.literal("notBegun"), opponent: fixtureOpponent }),
    /** Begun, but it can't be scored (#287), and why. */
    v.object({ kind: v.literal("unscored"), opponent: fixtureOpponent, reason: v.string() }),
    /** The team on the left, its opponent on the right. */
    v.object({
      kind: v.literal("scored"),
      team: side,
      opponent: side,
      commentary,
      /** Whether a match either lineup's men play in has its live points delayed, held as last
       *  read: "Live points delayed" on the scoreboard (spec/10 `S10.12`). */
      pointsDelayed: v.boolean(),
      /** The version of the site's scoring the gameweek is scored under, null for the first set: a
       *  breakdown's last line (spec/14, On screen). */
      version: v.union(v.string(), v.null()),
      /** The Stats view's columns (spec/10 `S10.14`): each category the gameweek's scoring set
       *  scores but minutes, which has its own, in its order, by short code and full name (spec/14
       *  `S14.30`). */
      stats: v.array(v.object({ stat: v.string(), shortCode: v.string(), name: v.string() })),
    }),
  );

export const game = gameWith(teamsCommentary);
const heldGame = gameWith(heldTeamsCommentary);
export type HeldGame = Infer<typeof heldGame>;

/** A matchup, its game `game`: on screen, or held as `ofTeam` sends it. */
const matchupWith = <Game extends GenericValidator>(game: Game) =>
  v.union(
    v.object({ kind: v.literal("totalPoints") }),
    /** The caller runs no team and named none. */
    v.object({ kind: v.literal("noTeam") }),
    v.object({
      kind: v.literal("headToHead"),
      teamId: v.id("teams"),
      teamName: v.string(),
      /** Its colours, first to third (spec/12 S12.32), which its half of the header takes (S12.27). */
      colours: teamColours,
      /** Every gameweek the team plays a head-to-head or has a bye in, for the stepper. */
      gameweeks: v.array(v.number()),
      /** Null while the team plays no head-to-head gameweek at all (fewer than two teams, say). */
      gameweek: v.union(v.number(), v.null()),
      deadline: shownDeadline,
      /** Which of the team's games in the gameweek this is, from 1, as drawn (#521). */
      gameNumber: v.number(),
      /** Each of the team's games in the gameweek, as drawn, for the switch between them in a league
       *  playing more than one a gameweek: who each is against, or a bye. Empty with no gameweek. */
      games: v.array(v.union(opponent, v.object({ kind: v.literal(BYE) }))),
      game,
      /** What the league plays in the gameweek, or by its latest rules with none, for the role
       *  parts (#1582). */
      mode: gameModeShape,
    }),
  );

/** The matchup on screen. */
export const matchup = matchupWith(game);
export type Matchup = Infer<typeof matchup>;
/** The matchup as `ofTeam` sends it, its commentary held (`heldCommentaryOf`). */
export const heldMatchup = matchupWith(heldGame);
export type HeldMatchup = Infer<typeof heldMatchup>;


// What the matchup says, in one place for Craig to change in the pull request.

import type { MatchMarks } from "../../convex/match/matchMarks";
import type { MatchupSide, SlotStatus } from "../../convex/matchup/matchupShape";
import { shownPosition } from "../../convex/positions/positionTables";
import {
  ASSISTS, CLEAN_SHEETS, GOALS, GOALS_CONCEDED, KEY_PASSES, OWN_GOALS, PENALTIES_MISSED, PENALTIES_SAVED, RED_CARDS, SAVES, TACKLES_WON, YELLOW_CARDS,
} from "../../convex/scoring/statKeys";
import { countedName } from "../../convex/scoring/categories";
import { figureWords, signedWords } from "../../convex/shared/numberWords";
import { fewestTeamsWords, leagueAverageWords, listSeparator, noHeadToHeadsTotalPointsWords } from "../shared/words";
import { clockWords, fullTime, halfTime, noMatchThisWeekWords, noMatchWords, versusWords, VIDIPRINTER_TITLE } from "../shared/match/words";
import { gameweekWords, weekdayTimeWords, weekdayWords, whenWords } from "../shared/when/words";

export { figureWords, noFigureWords } from "../shared/words";
export { versusWords } from "../shared/match/words";
export { gameweekShort, gameweekWords } from "../shared/when/words";
export { leagueAverageWords } from "../shared/words";
export { scoreWords } from "../shared/match/words";
export { nextGameweekLabel as nextLabel, nextGlyph, previousGameweekLabel as previousLabel, previousGlyph } from "../shared/controls/words";

export const MATCHUP_TITLE = "Matchup";
/** The totals at the top, the score of the matchup (spec/10). */
export { SCORE_LABEL } from "../shared/match/words";
export const loadingWords = "Loading the matchup…";
export const totalPointsWords = noHeadToHeadsTotalPointsWords;
export { noTeamWords } from "../shared/words";
export const noGamesWords = (teamName: string) => `${teamName} has no matchups yet. They're drawn once the league has ${fewestTeamsWords}.`;
export const noGameWords = (teamName: string, gameweek: number) => `${teamName} has no matchup in ${gameweekWords(gameweek)}.`;
export const byeWords = (teamName: string) => `${teamName} has a bye this gameweek.`;
/** Before the deadline: no lineup is shown, the manager's own is on My team. */
export const notBegunWords = (deadline: number | null) =>
  `Line-ups show at the deadline${deadline === null ? "" : `, ${whenWords(deadline)}`}.`;
export const unscoredWords = (reason: string) => `This matchup can't be scored (${reason}). It doesn't count in the table.`;
export const averageWords = "Every team counted once.";
/** A side's or an opponent's name: its team's, or the league's average. */
export const sideName = (side: { kind: "team"; teamName: string } | { kind: Exclude<MatchupSide["kind"], "team"> }) =>
  side.kind === "team" ? side.teamName : leagueAverageWords;

/** Under the score once settled; while live, ui/match/NotFinal's tag. */
export const finalWords = "Final";

/** A fixture's link to its matchup, from the table's fixtures and league home's head-to-heads: what
 *  it shows first, its score or "v" (WCAG 2.5.3; S12.14). */
export const matchupLinkLabel = (shown: string, team: string, opponent: string | null, gameweek: number) =>
  `${shown}, ${team} ${versusWords} ${opponent ?? leagueAverageWords}, ${gameweekWords(gameweek)} matchup`;

/** The switch between a team's games in a gameweek, in a league playing more than one (#521):
 *  "Game 1 v Dave", or "Game 2 bye". */
export const GAME_SWITCH_LABEL = "Game";
export const gameSwitchWords = (game: number, opponent: string | null) => `${GAME_SWITCH_LABEL} ${game} ${opponent === null ? "bye" : `${versusWords} ${opponent}`}`;

/** A side's pitch (spec/10, The matchup, as a live match; #850), and each man on it: "Haaland, ST
 *  Poacher, 13". */
export const sidePitchLabel = (teamName: string) => `${teamName}'s pitch`;
export const pitchPlayerLabel = (name: string, position: string, role: string | null, points: string) => `${name}, ${shownPosition(position)}${role === null ? "" : ` ${role}`}, ${points}`;
export { BENCH_TITLE, BENCH_TITLE as statsBenchWords } from "../shared/words";
/** A side's bench, a row of tiles (the approved picture), and each man in it. */
export const benchLabel = (teamName: string) => `${teamName}'s bench`;
/** On a tile's shirt where his match's state goes: a starter who didn't play and was replaced. */
export const offWords = "Off";
/** A side's formation in a shape none of the presets is, its manager's edit or an auto-sub's (S10.31; Craig, 1 Nov 2026, #878:
 *  "only preset formations", a changed one "Custom"). */
export const customFormationWords = "Custom";
/** A side's tactics, under its standing: what its roles and instructions added or took (S10.28,
 *  "Tactics +27"), and its hover, saying the figure is already counted, not extra. */
export const tacticsWords = (points: number) => `Tactics ${signedWords(points)}`;
export const tacticsInScoreWords = "Already in the score";
/** Under each team's name: how many of the men standing for it have played, are on and are still
 *  to play (the approved picture: "2 played, 6 live, 3 to play"). */
export const standingWords = { played: (count: number) => `${count} played`, live: (count: number) => `${count} live`, toPlay: (count: number) => `${count} to play` };
/** How many of a side's men are on and are still to play. */
export type MenLeft = { live: number; toPlay: number };
/** Whether the line by the score counts the men still on: once nobody is left to kick off. */
export const countsMenOn = (mine: MenLeft, theirs: MenLeft | null) => mine.toPlay + (theirs?.toPlay ?? 0) === 0;
/** The line by the score in the manager's own matchup, until it is final (S10.34): "7 behind. You've
 *  2 to play, they've 4.", and with nobody left to kick off, who is still on: "7 behind. You've 2
 *  still on, they've 4." `theirs` is null against the league's average, which has no men. */
export function needWords({ margin, mine, theirs }: { margin: number; mine: MenLeft; theirs: MenLeft | null }): string {
  const stands = margin === 0 ? "Level" : `${figureWords(Math.abs(margin))} ${margin > 0 ? "ahead" : "behind"}`;
  const [left, doing] = countsMenOn(mine, theirs) ? (["live", "still on"] as const) : (["toPlay", "to play"] as const);
  const men = (side: MenLeft) => (side[left] === 0 ? "none" : `${side[left]}`);
  const nobody = mine[left] + (theirs?.[left] ?? 0) === 0;
  const whoIs = nobody ? "Nobody left to play" : `You've ${men(mine)} ${doing}${theirs === null ? "" : `, they've ${men(theirs)}`}`;
  return `${stands}. ${whoIs}.`;
}
/** The breakdown's head: his slot's role and his team ("Target man, Kroos Control"). */
export const breakdownRoleWords = (role: string | null, teamName: string) => (role === null ? teamName : `${role}, ${teamName}`);

/** His match, as the status column says it. */
export const statusWords = {
  /** His kickoff, short as the column is: "Sat 3pm". */
  yetToPlay: (kickoff: number | null) => (kickoff === null ? "To play" : weekdayTimeWords(kickoff)),
  /** His match's clock, as the Premier League's pages show it: "46'", "HT" at half-time, or
   *  "Live" before it has a minute. */
  playing: clockWords,
  finished: fullTime.short,
  noMatch: noMatchWords,
} as const;
/** His match's state, short, as the status column and his tile on the pitch say it. */
export function statusText(status: SlotStatus): string {
  switch (status.kind) {
    case "yetToPlay":
      return statusWords.yetToPlay(status.kickoff);
    case "playing":
      return statusWords.playing(status.state, status.minute, status.stoppage);
    case "finished":
      return statusWords.finished;
    case "noMatch":
      return statusWords.noMatch;
  }
}
/** His match's state as the badge on his tile's shirt says it (the approved picture): the clock or
 *  "FT" as the status column has them, but before he plays the day alone ("Sun"), his kickoff's time
 *  read out in the tile's label. */
export function badgeText(status: SlotStatus): string {
  return status.kind === "yetToPlay" && status.kickoff !== null ? weekdayWords(status.kickoff) : statusText(status);
}
/** The same, in full for screen readers. */
export const statusLabels = {
  yetToPlay: "Yet to play",
  playing: "Playing now",
  /** His match at half-time, said in full where the column shows "HT". */
  halfTime: halfTime.long,
  finished: "Finished",
  noMatch: noMatchThisWeekWords,
} as const;

/** What the auto-subs did with him (spec/05, Auto-subs). */
export const autoSubWords = {
  off: (playerName: string) => `Didn't play. ${autoSubWords.cameOn(playerName)}`,
  /** Shown on the tile, row and breakdown of a starter subbed off, where he shows "Off" (S10.29). */
  cameOn: (playerName: string) => `${playerName} came on`,
  /** At the top of his breakdown, where there is room to say why (S10.32). */
  offWhy: (playerName: string) => `He didn't play, so ${autoSubWords.cameOn(playerName)}`,
  /** No name for a slot saved empty, which he came on in for nobody (`S05.94`). */
  on: (playerName: string | null) => (playerName === null ? "Came on" : `On for ${playerName}`),
  unreplaced: "Didn't play. No one could come on",
} as const;

/** Read out for a bench player whose points don't count, greyed on screen (spec/14, On screen). */
export { notCountingLabel } from "../shared/match/words";

/** Read out for a man whose points the league overrode, a colour of their own on screen (spec/14 S14.31). */
export const overriddenLabel = "overridden";

/** A player's breakdown for the gameweek, opened by tapping his name (spec/10; #798). */
export const openBreakdownLabel = (name: string) => `${name}'s points breakdown`;
/** His tile's button: the words the tile shows first, in its order, so a voice saying what it sees
 *  reaches him (WCAG 2.5.3; S12.14), then what it opens: "67' 9 6 Palmer ST Poacher, Palmer's points breakdown". */
export const tileButtonLabel = (shown: string, name: string) => `${shown}, ${openBreakdownLabel(name)}`;
export { playerCardWords } from "../shared/words";
export const closeBreakdownLabel = "Close";
export {
  adjustmentWords, noMatchBreakdownWords, notArrivedWords, noLinesWords, notCountedWords, overriddenWords, roleMadeOfWords, scoredUnderWords, whyWords,
} from "../shared/match/words";
export { roleLineLabel, TOTAL_WORDS as totalWords } from "../shared/words";
/** The team override's failures, said where it is made (liveMatchup.ts); its other words are
 *  src/shared/match/words.ts's, shared with the Table's (spec/14 S14.46). */
export { overrideFailedWords, removeOverrideFailedWords } from "../shared/match/words";

/** The matchup's commentary (spec/10): every line of every match either team's men play in; when
 *  the stream falls behind or stops; points carry on (spec/10, The commentary). */
export { commentaryDelayedWords, livePointsDelayedWords, noCommentaryWords, VIDIPRINTER_TITLE } from "../shared/match/words";
export const unreadCommentaryWords = (reason: string) => `The commentary can't be shown: ${reason}.`;
/** Its head row over the lines, and each team's column of what a line is worth to its men (the
 *  approved picture's "Commentary", "Saka P", "Kroos C"): a team's first word and the first
 *  letter of its second as a capital, so it never reads as a word cut short, read out in full beside each figure. */
export const commentaryColumnWords = "Commentary";
/** The column before it, each line's minute in its own cell (the approved picture's "Min", "67'",
 *  "~61'", "45+1'", "KO", "FT"). */
export const minuteColumnWords = "Min";
/** A line's leading minute, as the commentary writers put it ("67' GOAL…", "~61' Rice: …", "KO ARS
 *  v LIV", "FT ARS 2–1 LIV"), split from the rest; a line with none has an empty minute. */
const LEADING_MINUTE = /^(~?\d+(?:\+\d+)?'|KO|FT)\s+(.*)$/s;
export const splitMinute = (text: string): { minute: string; rest: string } => {
  const found = LEADING_MINUTE.exec(text);
  return found === null ? { minute: "", rest: text } : { minute: found[1], rest: found[2] };
};
/** A line's worth as the server writes it ("Saka +4, Ødegaard +3" where it names more than one man),
 *  man by man; null for a lone figure ("+4"), which names nobody. */
const HIS_POINTS = /^(.+) ([+−]\S+)$/;
export const pointsByMan = (points: string): { name: string; points: string }[] | null => {
  const each = points.split(listSeparator).map((part) => HIS_POINTS.exec(part));
  return each.every((found) => found !== null) ? each.map(([, name, his]) => ({ name, points: his })) : null;
};
/** A line's words before its lone figure: a count's step takes a comma, "Rice: 3 key passes, +1"
 *  (spec/10, The commentary), a goal or a card none, "YELLOW Tonali −1". */
export const withWorthAfter = (text: string) => (text.includes(": ") ? `${text},` : text);
/** After a bench man's points on a line, which his team's score doesn't count (spec/10 S10.38). */
export const benchPointsWords = "(bench)";
/** A full-time line's score, "ARS 2–1 CHE: ", and the men listed after it with their points, as the
 *  server writes them (convex/football/matches/commentary.ts); any other line's words whole, with no men. */
const FULL_TIME = /^(\S+ \d+–\d+ [^:]+: )(.+)$/;
const HIS_TOTAL = /^(.+) (−?\d\S*)$/;
export const fullTimeMen = (text: string): { score: string; men: { name: string; points: string }[] } => {
  const found = FULL_TIME.exec(text);
  const men = found?.[2].split(listSeparator).map((each) => HIS_TOTAL.exec(each)) ?? [];
  if (found === null || !men.every((his) => his !== null)) return { score: text, men: [] };
  return { score: found[1], men: men.map(([, name, points]) => ({ name, points })) };
};
export const columnHeadWords = (teamName: string) => {
  const [first = "", second] = teamName.trim().split(/\s+/);
  return second === undefined ? first : `${first} ${[...second][0].toUpperCase()}`;
};
/** The centre column's tabs (spec/10 S10.14, S10.15; the approved 1440-stats picture). */
export const STATS_TITLE = "Stats";
export const centreViewsLabel = `${VIDIPRINTER_TITLE} or stats`;
export const centreViewWords = { vidiprinter: VIDIPRINTER_TITLE, stats: STATS_TITLE } as const;
/** The Stats view's table for each team, read out by its name; its fixed columns, the league's
 *  stat columns sitting between Min and Role + (the approved picture). */
export const statsTableLabel = (teamName: string) => `${teamName}'s stats`;
export const statsColumnWords = {
  position: { short: "Pos", long: "Position" },
  player: { short: "Player", long: "Player" },
  minutes: { short: "Min", long: "Minutes" },
  role: { short: "Role +", long: "Role points" },
  instructions: { short: "Inst +", long: "Instruction points" },
  howHeScored: { short: "Points from", long: "Points from" },
  points: { short: "Pts", long: "Points" },
} as const;
/** The switch in the tab bar from the lean view to the full table (S10.17). */
export const everyStatWords = "Every stat";

/** How a stat that earned or cost him points reads in the lean view's Points from column: one, and
 *  more than one. A stat not here reads "3 " and its name, as the vidiprinter's steps do. */
const SCORED_STAT_WORDS: Record<string, { one: string; many: (count: number) => string }> = {
  [GOALS]: { one: "goal", many: (count) => `${count} goals` },
  [ASSISTS]: { one: "assist", many: (count) => `${count} assists` },
  [CLEAN_SHEETS]: { one: "clean sheet", many: (count) => `${count} clean sheets` },
  [GOALS_CONCEDED]: { one: "conceded 1", many: (count) => `conceded ${count}` },
  [YELLOW_CARDS]: { one: "yellow card", many: (count) => `${count} yellow cards` },
  [RED_CARDS]: { one: "red card", many: (count) => `${count} red cards` },
  [OWN_GOALS]: { one: "own goal", many: (count) => `${count} own goals` },
  [PENALTIES_SAVED]: { one: "penalty saved", many: (count) => `${count} penalties saved` },
  [PENALTIES_MISSED]: { one: "penalty missed", many: (count) => `${count} penalties missed` },
  [SAVES]: { one: "save", many: (count) => `${count} saves` },
  [KEY_PASSES]: { one: "key pass", many: (count) => `${count} key passes` },
  [TACKLES_WON]: { one: "tackle won", many: (count) => `${count} tackles won` },
};
const scoredStatWords = ({ stat, name, count }: { stat: string; name: string; count: number }) => {
  const words = SCORED_STAT_WORDS[stat];
  if (words === undefined) return `${count} ${countedName(name, count).toLowerCase()}`;
  return count === 1 ? words.one : words.many(count);
};
/** The marks on a man's shirt, read out on his tile: "2 goals, yellow card" (S10.35). */
export const marksWords = ({ goals, assists, yellowCards, redCards }: MatchMarks) =>
  [
    { stat: GOALS, count: goals },
    { stat: ASSISTS, count: assists },
    { stat: YELLOW_CARDS, count: yellowCards },
    { stat: RED_CARDS, count: redCards },
  ]
    .filter(({ count }) => count > 0)
    .map(({ stat, count }) => scoredStatWords({ stat, name: stat, count }))
    .join(listSeparator);
/** What earned or cost him points, then his role's and his team's instructions': "Goal, assist,
 *  conceded 1, role +1, instructions −5"; empty where nothing but his minutes did (the approved
 *  1440-stats picture). Each figure comes apart, as the screen colours it. */
export function howHeScoredWords(stats: readonly { stat: string; name: string; count: number }[], { role, instructions }: { role: number; instructions: number }): { words: string; points: string | null }[] {
  const extras = [
    { words: "role ", points: role },
    { words: "instructions ", points: instructions },
  ].filter(({ points }) => points !== 0);
  const lead = stats.map(scoredStatWords).join(", ");
  const said = [...(lead === "" ? [] : [{ words: lead, points: null }]), ...extras.map(({ words, points }) => ({ words, points: signedWords(points) }))];
  return said.map(({ words, points }, at) => ({ words: at === 0 ? words.charAt(0).toUpperCase() + words.slice(1) : `, ${words}`, points }));
}

/** Read out on each line about the man whose breakdown is open, marked with the cyan edge. */
export const markedLineLabel = (name: string) => `(${name})`;

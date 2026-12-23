// The Premier League's commentary and team stats, recorded 20 Oct 2026 (#37) from its own feed, for four
// finished matches of different kinds. The site no longer reads that feed (#3459), but its words are
// Opta's, as Sportmonks' are, and it sends each line's type and men beside them, so these hundreds of
// lines say whether our patterns read such words rightly (sportmonksCommentLines.test.ts):
// - pl-commentary.json: each match's whole `/fixtures/{id}/textstream/EN` read, every key, keyed by
//   the Premier League's fixture id.
// - pl-commentary-sheets.json: three of the matches' `/fixtures/{id}` reads cut to each man's id, name
//   and Opta id. Hull v Everton's sheets are in pl-gw6-fixtures.json, whole.
// - pl-team-stats.json: `/stats/match/{id}` whole, for Brentford v Liverpool;
//   pl-team-stats-hull-everton.json likewise for Hull v Everton, recorded 28 Oct 2026 (#45).
// pl-commentary-fpl-players.json, the men by FPL's ids, is read by nothing now.

import streams from "./pl-commentary.json";
import sheets from "./pl-commentary-sheets.json";
import wholeSheets from "./pl-gw6-fixtures.json";
import teamStats from "./pl-team-stats.json";
import hullEvertonTeamStats from "./pl-team-stats-hull-everton.json";

/** One line of the Premier League's commentary as it sent it, cut to what the tests read. */
export interface RecordedLine {
  id: number;
  type: string;
  text: string;
  playerIds?: number[];
}
interface RecordedMan {
  id: number;
  name: { display: string };
}
/** A match's team sheets; a side not yet named is null. */
export interface RecordedSheets {
  id: number;
  teamLists?: ({ lineup: RecordedMan[]; substitutes: RecordedMan[] } | null)[];
}
interface RecordedTeamStats {
  data?: Record<string, { M: { name: string; value: number }[] }>;
}

/** Each recorded match by the Premier League's fixture id, and what it was picked for. */
export const COMMENTARY_MATCH = {
  /** 2–2, ten substitutions, a goal VAR ruled out. */
  hullEverton: 128978,
  /** 1–2, a straight red (upgraded by VAR) and a second yellow, both Brentford's. */
  brentfordLiverpool: 128984,
  /** 5–0, with an own goal. */
  brightonPalace: 128985,
  /** 3–2, a penalty won, conceded and scored, and a goal VAR ruled out. */
  manCityIpswich: 128989,
} as const;

/** The four finished matches' fixture ids. */
export const FINISHED_MATCHES = Object.values(COMMENTARY_MATCH);

/** One recorded match's commentary, newest line first, a fresh copy. */
export function recordedCommentary(plId: number): RecordedLine[] {
  const byFixture = streams as unknown as Record<string, { events: { content: RecordedLine[] } }>;
  return structuredClone(recorded(byFixture, plId, "commentary").events.content);
}

/** Every man a recorded match's team sheets name, starters then substitutes. */
export function recordedMen(plId: number): RecordedMan[] {
  const all = [...sheets, ...wholeSheets] as unknown as RecordedSheets[];
  const match = all.find((each) => each.id === plId);
  if (match === undefined) throw new Error(`no recorded team sheets for Premier League fixture ${plId}`);
  return menOf(match);
}

/** Every man `sheets` names, starters then substitutes. */
export function menOf({ teamLists = [] }: RecordedSheets): RecordedMan[] {
  return teamLists.flatMap((list) => (list === null ? [] : [...list.lineup, ...list.substitutes]));
}

/** One recorded team stats read, a fresh copy. */
export function recordedTeamStats(plId: number): RecordedTeamStats {
  const byFixture = { ...teamStats, ...hullEvertonTeamStats } as Record<string, RecordedTeamStats>;
  return structuredClone(recorded(byFixture, plId, "team stats"));
}

function recorded<T>(byFixture: Record<string, T>, plId: number, what: string): T {
  const payload = byFixture[plId];
  if (payload === undefined) throw new Error(`no recorded ${what} for Premier League fixture ${plId}`);
  return payload;
}

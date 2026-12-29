import { v, type Infer } from "convex/values";
import type { ScoringSet } from "../scoring/scoringSet";
import type { LeagueRules } from "./leagueRulesShape";

// What a league plays, asked in one place (#1582; Craig, 11 Nov 2026: "dont build classic mode yet
// but these flags will be handy"). The higher score wins in every league; whether it has matchups is
// its format, and whether it is classic (spec/22) is picked when it is made: a classic one plays no
// roles or team instructions (`S22.8`), so it shows no stars, which rate roles.
// Pure: no I/O, so the screens read it too.

/** What a league plays in a gameweek, by its rules then, as the queries behind its role parts send
 *  it beside each screen's own data (Tactics and Squad, the matchup, the player card, Scouting). */
export const gameModeShape = v.object({
  /** Its men score their roles' points (spec/05, Roles). */
  scoresRoles: v.boolean(),
  /** Its teams score their instructions and back line (spec/05, Team instructions). */
  scoresInstructions: v.boolean(),
  /** Its men's stars are shown and copied at the deadline. */
  showsStars: v.boolean(),
  /** Its teams meet in matchups, head-to-head; total points has none. */
  hasMatchups: v.boolean(),
  /** The higher score wins a matchup and tops the table. */
  higherWins: v.boolean(),
  /** It plays classic mode (spec/22, `S22.1`): its players each play one line (../positions/lines.ts). */
  classic: v.boolean(),
});
export type GameMode = Infer<typeof gameModeShape>;

/** Whether a league with these rules plays classic mode: only one made so (`S22.2`). */
export const isClassic = (rules: Pick<LeagueRules, "classic">): boolean => rules.classic === true;

/** `squad` as a league with these rules plays it: a classic league's with no minimums by area, as
 *  classic has no squad limits by line (spec/22 `S22.10`), even one saved with them before #4420. */
export function squadAsPlayed<Squad extends Pick<LeagueRules["squad"], "minimumByArea">>(rules: Pick<LeagueRules, "classic">, squad: Squad): Squad {
  return isClassic(rules) && squad.minimumByArea !== null ? { ...squad, minimumByArea: null } : squad;
}

/** What a league with these rules plays. */
export function gameModeOf(rules: Pick<LeagueRules, "format" | "classic">): GameMode {
  const classic = isClassic(rules);
  return {
    scoresRoles: !classic,
    scoresInstructions: !classic,
    showsStars: !classic,
    hasMatchups: rules.format === "headToHead",
    higherWins: true,
    classic,
  };
}

/** The site's scoring set as a league in `mode` scores it: without its roles' scoring if it plays
 *  no roles, and without its instructions' (the back line among them) if it plays no team
 *  instructions. A league that plays both gets the very set read, so it is checked once
 *  (scoringSet.ts's `checkedOnce`). The scorer's one seam (teamGameweek.ts's `rulesIn`). */
export function playedSet<Set extends Pick<ScoringSet, "roles" | "instructions">>(
  set: Set,
  mode: Pick<GameMode, "scoresRoles" | "scoresInstructions">,
): Set {
  if (mode.scoresRoles && mode.scoresInstructions) return set;
  return { ...set, ...(!mode.scoresRoles && { roles: undefined }), ...(!mode.scoresInstructions && { instructions: undefined }) };
}

import { v, type Infer } from "convex/values";
import { draftRulesOf, drawRulesOf, lineLimitsOf, tieBreaksOf, tradeRulesOf } from "./firstRules";
import { isClassic } from "./gameMode";
import { squadMaximumOf } from "./squadMaximums";
import { sortedJson } from "../shared/sortedJson";
import { draftRulesShape, leagueRulesShape, tradeRulesShape, waiverRulesShape, type LeagueRules } from "./leagueRulesShape";

// The part of a league's rules League settings edits (Craig, 22 Oct 2026): those that build the
// league; players' points are the site's (spec/14, Who owns it). The format, the deadline, the
// double gameweek rule and the table's tie-breaks (spec/03; #1034), the round robin's games a gameweek (spec/09),
// the squad's make-up (spec/03, Squad make-up; #341) and each area's limits on the pitch (S03.10), how the draft runs (spec/04; #1087), how
// trades do (spec/08; #383) and how waivers do (spec/08; #1200). Pure, so the screens' previews read it too; leagueSettings.ts reads
// and saves it.

const rules = leagueRulesShape.fields;
const squad = rules.squad.fields;

export const leagueSettingsShape = v.object({
  /** Locked once the league's first scored gameweek begins (formatLock.ts refuses the change). */
  format: rules.format,
  deadline: rules.deadline,
  doubleGameweek: rules.doubleGameweek,
  /** In the league's order, which the commissioner changes (S03.2). */
  tieBreaks: rules.tieBreaks,
  gamesPerGameweek: v.number(),
  /** The squad size's maximum; null for rules with no squad size limit, which keep none. */
  squadMaximum: v.union(v.number(), v.null()),
  minimumByArea: squad.minimumByArea,
  maxPerClub: squad.maxPerClub,
  /** Each area's fewest and most on the pitch (spec/03, S03.10). */
  areaLimits: rules.areaLimits,
  /** A classic league's in place of those: each line's fewest and most on the pitch (spec/22 S22.9);
   *  absent in any other league. */
  lineLimits: rules.lineLimits,
  draft: draftRulesShape,
  trades: tradeRulesShape,
  /** The waiver order's type and the runs (spec/03, spec/08; #1200). */
  waivers: waiverRulesShape,
});
export type LeagueSettings = Infer<typeof leagueSettingsShape>;

/** The league's settings as League settings shows them: the draw's as it plays by them, so rules
 *  saved before they were rules read as the first rules' values (`drawRulesOf`), and the draft's
 *  and the trades' likewise (`draftRulesOf`, `tradeRulesOf`), and every tie-break (`tieBreaksOf`). */
export const leagueSettingsOf = (rules: LeagueRules): LeagueSettings => ({
  format: rules.format,
  deadline: rules.deadline,
  doubleGameweek: rules.doubleGameweek,
  tieBreaks: tieBreaksOf(rules),
  ...drawRulesOf(rules),
  squadMaximum: squadMaximumOf(rules),
  minimumByArea: rules.squad.minimumByArea,
  maxPerClub: rules.squad.maxPerClub,
  areaLimits: rules.areaLimits,
  ...(isClassic(rules) && { lineLimits: lineLimitsOf(rules) }),
  draft: draftRulesOf(rules),
  trades: tradeRulesOf(rules),
  waivers: rules.waivers,
});

/** The settings League settings shows that a save changed, each as it was and as it is now, which
 *  the rule change's letter tells (#3798): none when only what it doesn't show changed. */
export const settingsChangeShape = leagueSettingsShape.partial();
export type SettingsChange = Infer<typeof settingsChangeShape>;

export function settingsChanged(from: LeagueRules, to: LeagueRules): { was: SettingsChange; now: SettingsChange } {
  const [before, after] = [leagueSettingsOf(from), leagueSettingsOf(to)];
  const keys = (Object.keys(after) as (keyof LeagueSettings)[]).filter((key) => sortedJson(before[key]) !== sortedJson(after[key]));
  const pick = (settings: LeagueSettings): SettingsChange => Object.fromEntries(keys.map((key) => [key, settings[key]]));
  return { was: pick(before), now: pick(after) };
}

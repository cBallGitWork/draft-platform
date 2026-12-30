import { v, type Infer } from "convex/values";
import { draftRulesOf, drawRulesOf, lineLimitsOf, tieBreaksOf, tradeRulesOf } from "./firstRules";
import { isClassic } from "./gameMode";
import { squadMaximumOf } from "./squadMaximums";
import type { SavedFrom } from "./formatLock";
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
  const keys = changedSettings(before, after);
  const pick = (settings: LeagueSettings): SettingsChange => Object.fromEntries(keys.map((key) => [key, settings[key]]));
  return { was: pick(before), now: pick(after) };
}

/** The settings that differ between `before` and `after`. */
const changedSettings =(before: LeagueSettings, after: LeagueSettings): (keyof LeagueSettings)[] =>
  (Object.keys(after) as (keyof LeagueSettings)[]).filter((key) => sortedJson(before[key]) !== sortedJson(after[key]));

/** Where the league's draft stands: not started, under way (running or paused), or over. */
export type DraftStage = "toCome" | "underWay" | "over";

/** The parts of the rules a change counts for this draft as soon as it is saved, not from the next
 *  gameweek: until the draft is over, its own settings, which it reads as last typed (S04.30) and
 *  takes while paused (S04.43); and until it starts, the squad rules, whose maximum is its rounds
 *  (S04.1). Picks follow the squad rules the draft started under, so once it has started a squad
 *  change waits for its gameweek. */
export function draftPartsAt(stage: DraftStage): (keyof LeagueRules)[] {
  if (stage === "over") return [];
  return stage === "toCome" ? ["draft", "squad"] : ["draft"];
}

/** The part of the rules each setting is. */
const PART_OF_SETTING:Record<keyof LeagueSettings, keyof LeagueRules> = {
  format: "format",
  deadline: "deadline",
  doubleGameweek: "doubleGameweek",
  tieBreaks: "tieBreaks",
  gamesPerGameweek: "gamesPerGameweek",
  squadMaximum: "squad",
  minimumByArea: "squad",
  maxPerClub: "squad",
  areaLimits: "areaLimits",
  lineLimits: "lineLimits",
  draft: "draft",
  trades: "trades",
  waivers: "waivers",
};

/** How much of a change counts for this draft (`draftPartsAt`): all of it, some, or none, which
 *  counts from its gameweek alone. */
type ForThisDraft ="all" | "some" | "none";

/** A change's parts that count for this draft, and how much of it they are. `signingsWait`, when
 *  set, says its squad rules count for this draft but for signings only from its gameweek
 *  (`signingsWaitFor`; #4646). */
export type DraftShare = { which: ForThisDraft; parts: readonly string[]; signingsWait?: true };

/** Whether a change from `fromGameweek` whose parts for this draft are `forDraft` leaves signings
 *  on the old squad rules until then: bids, pickups and the waiver run read the rules in force since
 *  the latest gameweek begun (rulesHistory.ts's `rulesSince`), which take the change at once only
 *  when it is from the gameweek the league's first rules are from, `firstFrom` (#4646). */
const signingsWaitFor =(forDraft: readonly string[], fromGameweek: number, firstFrom: number): boolean =>
  forDraft.includes("squad") && fromGameweek !== firstFrom;

/** A rule change's letter's fields for this draft (schema/leagues.ts's `rulesChanged`): those of
 *  `changed` that are among `draftParts`, and whether signings wait (`signingsWaitFor`), each
 *  absent when none or not. */
export function forDraftOf(changed: readonly string[], draftParts: readonly string[], fromGameweek: number, firstFrom: number): { forDraft?: string[]; signingsWait?: true } {
  const forDraft = changed.filter((part) => draftParts.includes(part));
  if (forDraft.length === 0) return {};
  return signingsWaitFor(forDraft, fromGameweek, firstFrom) ? { forDraft, signingsWait: true } : { forDraft };
}

/** What of League settings' edits, from `before` to `after`, counts for this draft. Its start date
 *  is kept apart from the rules, but `startChanged` counts as one of the draft's settings. The
 *  edits would count from `fromGameweek`, and the league's first rules are from `firstFrom`. */
export function draftShareOf(
  before: LeagueSettings,
  after: LeagueSettings,
  startChanged: boolean,
  draftParts: readonly string[],
  { fromGameweek, firstFrom }: { fromGameweek: number; firstFrom: number },
): DraftShare {
  const changed = changedPartsOf(before, after, startChanged);
  const { forDraft: parts = [], signingsWait } = forDraftOf(changed, draftParts, fromGameweek, firstFrom);
  return { which: forThisDraft(changed, draftParts), parts, ...(signingsWait && { signingsWait }) };
}

/** The parts of the rules League settings' edits change, its start date as the draft's. */
function changedPartsOf(before: LeagueSettings, after: LeagueSettings, startChanged: boolean): (keyof LeagueRules)[] {
  const settings = changedSettings(before, after);
  if (startChanged) settings.push("draft");
  return [...new Set(settings.map((setting) => PART_OF_SETTING[setting]))];
}

/** The parts of League settings' edits that wait for a gameweek: those not for this draft. */
export const waitingPartsOf = (before: LeagueSettings, after: LeagueSettings, draftParts: readonly string[]): string[] =>
  changedPartsOf(before, after, false).filter((part) => !draftParts.includes(part));

/** The gameweeks a change's `waiting` parts apply from (#4637): `fromGameweek`, and a format change
 *  from `formatFrom` where that is earlier, or only from it when the format is all that waits and
 *  signings don't. */
export function gameweekShareOf(waiting: readonly string[], signingsWait: boolean, { fromGameweek, formatFrom }: SavedFrom): SavedFrom {
  if (formatFrom === undefined || formatFrom >= fromGameweek || !waiting.includes("format")) return { fromGameweek };
  return waiting.length === 1 && !signingsWait ? { fromGameweek: formatFrom } : { fromGameweek, formatFrom };
}

export function forThisDraft(changed: readonly string[], draftParts: readonly string[]): ForThisDraft {
  const forDraft = changed.filter((part) => draftParts.includes(part)).length;
  if (forDraft === 0) return "none";
  return forDraft === changed.length ? "all" : "some";
}

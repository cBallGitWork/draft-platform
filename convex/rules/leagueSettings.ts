import { v } from "convex/values";
import { mutation, query } from "../_generated/server";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { refuse } from "../shared/leagueAccess";
import { changeLatest, editorView, editorViewOf, revisionShape } from "./leagueRules";
import { isClassic } from "./gameMode";
import { savedFrom } from "./formatLock";
import type { LeagueRules } from "./leagueRulesShape";
import { draftPartsAt, leagueSettingsOf, leagueSettingsShape, type LeagueSettings } from "./leagueSettingsPart";
import { draftStageOf } from "../draft/draftRow";
import { firstFromOf, historyOf } from "./rulesHistory";

// League settings (Craig, 22 Oct 2026), read and saved: the part of the rules leagueSettingsPart.ts
// says, as any part of the rules is.

/** Why League settings' change is refused besides unsound rules, in the words the person is shown. */
export const settingsRefusals = {
  /** The screen changes a squad size limit's maximum; it never adds or takes away the limit. */
  squadSizeFixed: "League settings changes the squad's maximum size; it can't add a squad size limit or take one away.",
};

/** The league's settings as League settings edits them, as `editorView` reads them, with how many
 *  gameweeks the season has, the latest a trade deadline can be (#1618). It takes no minute: the
 *  screen judges the gameweek a change takes effect from at its own (#2008). And the league's
 *  formation presets by name, which it shows but doesn't edit (#2504). And the parts of the rules a
 *  change would count for the league's draft at once, not from that gameweek (`draftPartsAt`; #4450),
 *  and the gameweek its first rules are from, for the screen to judge whether a squad change
 *  waits for signings (`signingsWaitFor`; #4646). */
export const settings = query({
  args: { leagueId: v.id("leagues") },
  returns: v.object({ ...editorViewOf(leagueSettingsShape).fields, seasonGameweeks: v.number(), presetNames: v.array(v.string()), draftParts: v.array(v.string()), firstRulesFrom: v.number() }),
  handler: async (ctx, { leagueId }) => {
    const { part: rules, ...view } = await editorView(ctx, leagueId, (latest) => latest);
    return {
      ...view,
      part: leagueSettingsOf(rules),
      seasonGameweeks: await seasonGameweekCount(ctx),
      presetNames: rules.presets.map(({ name }) => name),
      draftParts: draftPartsAt(await draftStageOf(ctx, leagueId)),
      firstRulesFrom: firstFromOf(await historyOf(ctx, leagueId), leagueId),
    };
  },
});

/** League settings' change: the latest rules with these settings, as `changeLatest` saves them.
 *  Its limits are the rules' check's (leagueRulesCheck.ts): games a gameweek a whole number, 1 or
 *  more, and no more than the league's teams have rounds for; the squad's maximum no more than a
 *  Premier League squad, and the minimums by area adding up to no more than it; each area's fewest on the
 *  pitch no more than its most, a classic league's lines likewise, and every formation preset inside them; the pick clock and
 *  the timeouts before auto-pick within ../draft/draftLimits.ts's; a trade deadline a gameweek of
 *  the season; waivers run at least once a week, never twice at one time; the deadline's minutes a
 *  whole number, 0 or more; every tie-break listed, once. A format change is refused once the league's
 *  first scored gameweek has begun (formatLock.ts). */
export const changeSettings = mutation({
  args: { leagueId: v.id("leagues"), settings: leagueSettingsShape, revision: revisionShape },
  returns: savedFrom,
  handler: (ctx, { leagueId, settings, revision }) => changeLatest(ctx, leagueId, revision, (latest) => withLeagueSettings(latest, settings)),
});

/** The rules with these settings. Rules saved before the draft or the trades were rules don't read
 *  as changing them, as `changeRules` reads each side as it plays. Refused if the settings would
 *  add or take away the squad size limit. */
function withLeagueSettings(rules: LeagueRules, settings: LeagueSettings): LeagueRules {
  const { size } = rules.squad;
  if ((size === null) !== (settings.squadMaximum === null)) refuse(settingsRefusals.squadSizeFixed);
  return {
    ...rules,
    format: settings.format,
    deadline: settings.deadline,
    doubleGameweek: settings.doubleGameweek,
    tieBreaks: settings.tieBreaks,
    gamesPerGameweek: settings.gamesPerGameweek,
    draft: settings.draft,
    trades: settings.trades,
    waivers: settings.waivers,
    areaLimits: settings.areaLimits,
    ...(isClassic(rules) && settings.lineLimits !== undefined && { lineLimits: settings.lineLimits }),
    squad: {
      size: size === null || settings.squadMaximum === null ? null : { ...size, maximum: settings.squadMaximum },
      minimumByArea: settings.minimumByArea,
      maxPerClub: settings.maxPerClub,
    },
  };
}

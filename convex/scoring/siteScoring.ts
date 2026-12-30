import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type MutationCtx } from "../_generated/server";
import { siteScoringKind } from "../schema";
import { scoringSetShape, type StoredScoringSet } from "./scoringSetShape";
import { adminOf, callerEmail, isAdmin, refuse } from "../shared/leagueAccess";
import { momentIn } from "../shared/moments";
import { zoneOf } from "../signIn/timeZone";
import { sortedJson } from "../shared/sortedJson";
import { keyedByCount } from "../shared/groupedBy";
import { DAY_MS, seasonStartYear } from "../shared/time";
import { fileSiteLetter } from "../mail/letters";
import { rescoreEveryLive } from "../shared/liveRescore";
import { versionLetter, withdrawnLetter } from "../mail/scoringLetterWords";
import { carryFix } from "./carryFix";
import { repriceAt } from "./patchKickoffs";
import { scoringChanges } from "./patchChanges";
import { categoryName } from "./categories";
import { checkOwnStatsAgainstCatalogue } from "./ownStats";
import { validateScoringSet } from "./scoringSet";
import { firstGameweekReachedAny, inForceAt, isWaiting, patchGameweeks, setOf, SITE_SCORING_VERSIONS_MOST, siteVersions, versionName } from "./siteVersions";
import { UnsoundScoring } from "./values";

// The site's scoring set (spec/14, Who owns it, and Changes and corrections; #354, #355): one set
// every league plays on, which every signed-in person reads on Player scoring and only the admin
// changes, in the rules editor (#30). It changes by version, each named for its season and number
// (26_27.1) and taking effect from a moment:
// - a patch: saved as a draft, which changes nothing, then announced with the moment it takes
//   effect from, at least PATCH_NOTICE_DAYS after;
// - a fix: a mistake corrected at once, taking effect from the moment it is made.
// A gameweek plays the newest version to take effect at or before its site deadline, 15 minutes
// before its first kickoff whatever a league's deadline (siteVersions.ts's `siteDeadline`, #902;
// once passed, from the kickoff recorded: gameweekStarts.ts, #414), so a version never reaches a
// gameweek already locked, nor a re-score of a played one; before any, the first set
// (firstScoring.ts). Scoring a league's match reads `leagueScoringByGameweek` (siteVersions.ts),
// dated by the league's own season, never the league's rules. Versions take effect in the order they are announced, so a newer one never
// lands before an older one it was made from. A fix is carried into the draft patch, and a patch
// announced and not yet in effect can be withdrawn, back to a draft (Craig, 6 Nov 2026, on #368).

/** The least notice a patch is announced with (spec/14: "week notice for updates"). */
export const PATCH_NOTICE_DAYS = 7;
const PATCH_NOTICE_MS = PATCH_NOTICE_DAYS * DAY_MS;
/** Why a change to the site's scoring is refused, in the words the admin is shown. */
export const siteScoringRefusals = {
  /** A save made in one tab after another's (spec/03: a second save never silently replaces the
   *  first), naming who made the first: only the admin saves here, so it was him. */
  changedSince: (at: number, zone: string | undefined) => `You saved the site's scoring somewhere else on ${momentIn(at, zone)}, after you opened it here, so this wasn't saved.`,
  draftChangedSince: (at: number, zone: string | undefined) => `You saved these changes somewhere else on ${momentIn(at, zone)}, after you opened them here, so this wasn't saved.`,
  noDraft: "There are no changes to announce. Save some first.",
  draftOvertaken: (name: string) => `Version ${name} was announced after you made these changes, so they can't be announced. Make them again from ${name}.`,
  draftUnchanged: "These changes leave the scoring as it is, so they weren't announced.",
  notAMoment: "The changes need a date and time to take effect, so they weren't announced.",
  tooSoon: (earliest: number, zone: string | undefined) =>
    `Changes need at least ${PATCH_NOTICE_DAYS} days' notice, so these weren't announced. The earliest they can take effect is ${momentIn(earliest, zone)}.`,
  beforeWaiting: (name: string, at: number, zone: string | undefined) => `Version ${name} takes effect on ${momentIn(at, zone)}, so this one can't take effect before it.`,
  fixWhileWaiting: (name: string, at: number, zone: string | undefined) =>
    `Version ${name} is announced to take effect on ${momentIn(at, zone)} and was made without this fix, so the fix wasn't saved. Fix it once ${name} has taken effect.`,
  removedByFix: (name: string) => `Removing a category has to be announced, with a week's notice, so the fix removing ${name} wasn't saved.`,
  notWaiting: "Those changes aren't waiting to take effect, so they can't be withdrawn.",
  carriedUnsound: (reason: string) => `The fix doesn't work with the changes you haven't announced yet: ${reason}. Change those, then save the fix again.`,
  tooManyVersions: `The site's scoring has been changed ${SITE_SCORING_VERSIONS_MOST} times, the most it can hold, so this change wasn't saved.`,
  unsound: (reason: string) => `The scoring set can't be saved: ${reason}.`,
};

/** The version a screen loaded, carried with its change: the latest's id, or null while the site
 *  plays the first set. */
const siteRevisionShape = v.union(v.null(), v.id("siteScoring"));

/** Refuses, with the reason, a set that would score wrong or an own stat named as a catalogue
 *  stat is. Anything else the checks throw is the bug it is, never a refusal. The one-offs that
 *  put the first roles and instructions in check theirs with it too. */
export function checkScoringSet(scoring: StoredScoringSet, refusal = siteScoringRefusals.unsound): void {
  try {
    validateScoringSet(scoring);
    // On saving only: ownStats.ts's validateOwnStats says why.
    checkOwnStatsAgainstCatalogue(scoring.ownStats ?? []);
  } catch (error) {
    if (error instanceof UnsoundScoring) refuse(refusal(error.message));
    throw error;
  }
}

/** Refuses a fix that takes away a category the latest set scores, one of a pair for a stat too (by
 *  its count, as carryFix.ts; #1616): only a patch removes one (spec/14 `S14.34`; Craig, 30 Nov 2026: "Patch only"). */
function checkNoneRemoved(latest: StoredScoringSet, fixed: StoredScoringSet): void {
  const kept = keyedByCount(fixed.rules, (rule) => rule.stat);
  const removed = [...keyedByCount(latest.rules, (rule) => rule.stat)].find(([key]) => !kept.has(key))?.[1];
  if (removed) refuse(siteScoringRefusals.removedByFix(categoryName(removed.stat, latest.ownStats)));
}

/** Refuses a change made from a version other than the latest, telling the time in `zone`, the admin's. */
function checkRevision(latest: Doc<"siteScoring"> | undefined, revision: Id<"siteScoring"> | null, zone: string | undefined): void {
  if ((latest?._id ?? null) !== revision) refuse(siteScoringRefusals.changedSince(latest?._creationTime ?? Date.now(), zone));
}

/** Adds a version taking effect at `takesEffectAt`, numbered next in its season, and files the
 *  letter from `by` telling every manager what it changes (spec/14: a patch is announced by a Mail
 *  letter, and a fix is announced as a fix, so it gets one too; #356). `by` is null for the one
 *  version with no letter, the roles' first values (Craig, 5 Nov 2026; migrations/firstRolesVersion.ts).
 *  Returns its name and the first gameweek it reaches. */
export async function addVersion(
  ctx: MutationCtx,
  history: readonly Doc<"siteScoring">[],
  version: Pick<Doc<"siteScoring">, "scoring" | "kind" | "takesEffectAt" | "gameweek">,
  by: string | null,
): Promise<{ id: Id<"siteScoring">; name: string; fromGameweek: number }> {
  if (history.length >= SITE_SCORING_VERSIONS_MOST) refuse(siteScoringRefusals.tooManyVersions);
  const season = seasonStartYear(version.takesEffectAt);
  const number = Math.max(0, ...history.filter((row) => row.season === season).map((row) => row.number)) + 1;
  const id = await ctx.db.insert("siteScoring", { ...version, season, number, announcedAt: Date.now() });
  const name = versionName({ season, number });
  const { gameweek: fromGameweek, played } = (await firstGameweekReachedAny(ctx))([...history, version]);
  const changes = scoringChanges(setOf(history.at(-1)), version.scoring);
  const news = { name, kind: version.kind, takesEffectAt: version.takesEffectAt, fromGameweek, played, changes };
  if (by !== null) await fileSiteLetter(ctx, "patch", (tell) => versionLetter(news, tell), by);
  await repriceAt(ctx, version.takesEffectAt);
  return { id, name, fromGameweek };
}

/** The versions with a fix made at `at` after them: for the gameweek such a fix would first reach. */
const withFixAt = (history: readonly Doc<"siteScoring">[], at: number) => [...history, { kind: "fix" as const, takesEffectAt: at }];

const versionSummary = v.object({
  id: v.id("siteScoring"),
  name: v.string(),
  kind: siteScoringKind,
  announcedAt: v.number(),
  takesEffectAt: v.number(),
  fromGameweek: v.number(),
});
const patchGameweek = v.object({ gameweek: v.number(), takesEffectAt: v.number() });
const draftShape = v.object({ part: scoringSetShape, savedAt: v.number() });

/** Player scoring's read: `inForce`, the set in force at `now`, so a league's page never shows a
 *  waiting patch's values as if they scored (Craig, 11 Nov 2026, on #1591: "just show the values that
 *  are live"); `part`, the set the rules editor edits: for the admin the site's latest, waiting or
 *  not; the latest's id, for a change to carry; the gameweek a fix now would first reach; every
 *  version; and, the admin's alone, the draft patch and the gameweeks one can take effect from. */
export const view = query({
  args: { now: v.number() },
  returns: v.object({
    part: scoringSetShape,
    inForce: scoringSetShape,
    revision: siteRevisionShape,
    changesFrom: v.number(),
    canEdit: v.boolean(),
    versions: v.array(versionSummary),
    draft: v.union(v.null(), draftShape),
    patchGameweeks: v.array(patchGameweek),
  }),
  handler: async (ctx, { now }) => {
    const canEdit = isAdmin(await callerEmail(ctx));
    const history = await siteVersions(ctx);
    const latest = history.at(-1);
    const inForce = setOf(inForceAt(history, now));
    const draft = canEdit ? await ctx.db.query("siteScoringDraft").unique() : null;
    const reached = await firstGameweekReachedAny(ctx);
    return {
      part: canEdit ? setOf(latest) : inForce,
      inForce,
      revision: latest?._id ?? null,
      changesFrom: reached(withFixAt(history, now)).gameweek,
      canEdit,
      versions: history.map((row, index) => ({
        id: row._id,
        name: versionName(row),
        kind: row.kind,
        announcedAt: row.announcedAt,
        takesEffectAt: row.takesEffectAt,
        fromGameweek: reached(history.slice(0, index + 1)).gameweek,
      })),
      draft: draft && { part: draft.scoring, savedAt: draft.savedAt },
      patchGameweeks: canEdit ? await patchGameweeks(ctx, now, PATCH_NOTICE_MS) : [],
    };
  },
});

/** The admin's patch saved as a draft, made from the version `revision` names, over the draft saved
 *  at `draftSavedAt` (null when there was none): it changes nothing until announced. Returns when it
 *  was saved. Refused, with the reason, for anyone but the admin, if a version or another draft was
 *  saved since, or if unsound. */
export const saveDraft = mutation({
  args: { scoring: scoringSetShape, revision: siteRevisionShape, draftSavedAt: v.union(v.null(), v.number()) },
  returns: v.number(),
  handler: async (ctx, { scoring, revision, draftSavedAt }) => {
    const zone = await zoneOf(ctx, await adminOf(ctx));
    checkRevision((await siteVersions(ctx)).at(-1), revision, zone);
    const held = await ctx.db.query("siteScoringDraft").unique();
    if ((held?.savedAt ?? null) !== draftSavedAt) refuse(siteScoringRefusals.draftChangedSince(held?.savedAt ?? Date.now(), zone));
    checkScoringSet(scoring);
    const draft = { scoring, madeFrom: revision, savedAt: Date.now() };
    if (held) await ctx.db.replace("siteScoringDraft", held._id, draft);
    else await ctx.db.insert("siteScoringDraft", draft);
    return draft.savedAt;
  },
});

/** The admin announces the draft patch saved at `draftSavedAt`, to take effect at `takesEffectAt`:
 *  a new version for every league, named next in its season. Returns its name and the first
 *  gameweek it reaches. Refused, with the reason, for anyone but the admin; if the draft was saved
 *  over, a version was announced since it was made, or it changes nothing; if it would take effect
 *  less than PATCH_NOTICE_DAYS from now, or before a version already announced. */
export const announce = mutation({
  args: { draftSavedAt: v.number(), takesEffectAt: v.number() },
  returns: v.object({ name: v.string(), fromGameweek: v.number() }),
  handler: async (ctx, { draftSavedAt, takesEffectAt }) => {
    const admin = await adminOf(ctx);
    const zone = await zoneOf(ctx, admin);
    const draft = await ctx.db.query("siteScoringDraft").unique();
    if (draft === null) refuse(siteScoringRefusals.noDraft);
    if (draft.savedAt !== draftSavedAt) refuse(siteScoringRefusals.draftChangedSince(draft.savedAt, zone));
    const history = await siteVersions(ctx);
    const latest = history.at(-1);
    if (latest !== undefined && latest._id !== draft.madeFrom) refuse(siteScoringRefusals.draftOvertaken(versionName(latest)));
    if (sortedJson(setOf(latest)) === sortedJson(draft.scoring)) refuse(siteScoringRefusals.draftUnchanged);
    // NaN is never less than the earliest, so it would pass the check below.
    if (!Number.isFinite(takesEffectAt)) refuse(siteScoringRefusals.notAMoment);
    const earliest = Date.now() + PATCH_NOTICE_MS;
    if (takesEffectAt < earliest) refuse(siteScoringRefusals.tooSoon(earliest, zone));
    if (latest !== undefined && takesEffectAt < latest.takesEffectAt) refuse(siteScoringRefusals.beforeWaiting(versionName(latest), latest.takesEffectAt, zone));
    // Announced from a gameweek, it follows that gameweek's deadline if its first kickoff moves (patchKickoffs.ts).
    const gameweek = (await patchGameweeks(ctx, Date.now(), PATCH_NOTICE_MS)).find((offered) => offered.takesEffectAt === takesEffectAt)?.gameweek;
    const added = await addVersion(ctx, history, { scoring: draft.scoring, kind: "patch", takesEffectAt, gameweek }, admin);
    await ctx.db.delete("siteScoringDraft", draft._id);
    // The lab runs once more by itself on exactly this set, for the patch notes (Craig, 6 Nov 2026, on #843).
    await ctx.scheduler.runAfter(0, internal.balanceLab.balanceLabRun.recordAnnounced, { versionId: added.id });
    return { name: added.name, fromGameweek: added.fromGameweek };
  },
});

/** The admin's fix to the site's set, made from the version `revision` names: a new version for
 *  every league, taking effect now: it re-scores the gameweek under way, never one already final
 *  (spec/14 S14.39, S14.41; siteVersions.ts's `versionInGameweek`). The same set again
 *  changes nothing. A draft patch made from the same version gets the fix too, except where it
 *  changes a value itself (carryFix.ts), and is then made from the fix. Returns the first gameweek
 *  it reaches. Refused, with the reason, for anyone but the admin, if saved since `revision`, while
 *  a patch waits to take effect, if unsound, if it takes away a category, or if the draft with the fix carried in would be. */
export const fix = mutation({
  args: { scoring: scoringSetShape, revision: siteRevisionShape },
  returns: v.number(),
  handler: async (ctx, { scoring, revision }) => {
    const admin = await adminOf(ctx);
    const zone = await zoneOf(ctx, admin);
    const history = await siteVersions(ctx);
    const latest = history.at(-1);
    checkRevision(latest, revision, zone);
    checkScoringSet(scoring);
    const now = Date.now();
    if (sortedJson(setOf(latest)) === sortedJson(scoring)) return (await firstGameweekReachedAny(ctx))(withFixAt(history, now)).gameweek;
    if (latest !== undefined && isWaiting(latest, now)) refuse(siteScoringRefusals.fixWhileWaiting(versionName(latest), latest.takesEffectAt, zone));
    checkNoneRemoved(setOf(latest), scoring);
    // A draft made from an older version is refused when announced anyway (`draftOvertaken`).
    const draft = await ctx.db.query("siteScoringDraft").unique();
    const carrying = draft !== null && draft.madeFrom === (latest?._id ?? null) ? draft : null;
    const carried = carrying && carryFix(setOf(latest), scoring, carrying.scoring);
    if (carried) checkScoringSet(carried, siteScoringRefusals.carriedUnsound);
    const added = await addVersion(ctx, history, { scoring, kind: "fix", takesEffectAt: now }, admin);
    if (carrying && carried) await ctx.db.replace("siteScoringDraft", carrying._id, { scoring: carried, madeFrom: added.id, savedAt: now });
    // The gameweek under way takes it at once (S14.39): its live points, then every season total.
    await rescoreEveryLive(ctx);
    await ctx.scheduler.runAfter(0, internal.stats.seasonPoints.rebuild, { cursor: null });
    return added.fromGameweek;
  },
});

/** The admin withdraws the patch `versionId` names, announced and not yet in effect (Craig, 6 Nov
 *  2026, on #368: "back to a draft, its banner goes, and every manager gets a Mail letter saying
 *  so"; announced again, it has a fresh 7 days). Its set becomes the draft patch, made from the
 *  version before it; a draft already made from the patch holds it, so is kept, made from that
 *  version too; one made before the patch could never be announced (`draftOvertaken`), so the patch
 *  replaces it. The banner goes with the version (patchNotes.ts reads the versions), and who
 *  dismissed it goes too (#1574): announced again it is a new version, its banner shown afresh. The stars and
 *  last season's prices it scheduled are worked out again under the set then in force, which is no
 *  harm. Returns when the draft was saved. Refused, with the reason, for anyone but the admin, or
 *  for a version that isn't a patch still waiting. */
export const withdraw = mutation({
  args: { versionId: v.id("siteScoring") },
  returns: v.number(),
  handler: async (ctx, { versionId }) => {
    const admin = await adminOf(ctx);
    const history = await siteVersions(ctx);
    const patch = history.at(-1);
    if (patch === undefined || patch._id !== versionId || patch.kind !== "patch" || !isWaiting(patch, Date.now())) refuse(siteScoringRefusals.notWaiting);
    const madeFrom = history.at(-2)?._id ?? null;
    const held = await ctx.db.query("siteScoringDraft").unique();
    const savedAt = Date.now();
    const draft = { scoring: held?.madeFrom === patch._id ? held.scoring : patch.scoring, madeFrom, savedAt };
    if (held) await ctx.db.replace("siteScoringDraft", held._id, draft);
    else await ctx.db.insert("siteScoringDraft", draft);
    await ctx.db.delete("siteScoring", patch._id);
    // One row a person at most, the same reach as the letter filed below.
    for await (const row of ctx.db.query("patchBannerDismissals").withIndex("by_versionId", (q) => q.eq("versionId", patch._id))) {
      await ctx.db.delete("patchBannerDismissals", row._id);
    }
    const news = { name: versionName(patch), takesEffectAt: patch.takesEffectAt };
    await fileSiteLetter(ctx, "patch", (tell) => withdrawnLetter(news, tell), admin);
    return savedAt;
  },
});

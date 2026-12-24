import { v } from "convex/values";
import { internal } from "../_generated/api";
import { action, internalAction, internalMutation, internalQuery, type ActionCtx } from "../_generated/server";
import { siteScoringRefusals } from "../scoring/siteScoring";
import { formationPlace } from "../schema";
import { scoringSetShape, type StoredScoringSet } from "../scoring/scoringSetShape";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { fixtureByCode, heldFixturesSeason } from "../football/matches/fixtures";
import { adminOf, refuse } from "../shared/leagueAccess";
import { clubsByCode, playerByCode } from "../football/clubs/players";
import { readOnce } from "../shared/readOnce";
import { zoneOf } from "../signIn/timeZone";
import { isWhole } from "../stats/matchRecords";
import { balanceLab, startersWithNoPosition, statsRead, type PastStart } from "./balanceLab";
import { labReportShape, type LabReport } from "./labReportShape";

// Running the rule balance lab (spec/14, The rule balance lab; #843): the admin presses a button on
// the draft patch and gets its report back, saved nowhere; and, when a patch is announced, it runs
// once more by itself on exactly that set, its report kept with the version for the patch notes
// (Craig, 6 Nov 2026: "5 a"). The past seasons hold tens of thousands of starts, more than one query
// reads, so an action reads their starts a page at a time and works the report out itself.

/** The past starts one page reads: a record is about 2 KB, so about 4 MB, inside a query's reads. */
const PAST_STARTS_PAGE = 2000;

const pastStart = v.object({
  season: v.number(),
  player: v.number(),
  fixture: v.number(),
  kickoff: v.number(),
  club: v.number(),
  at: v.optional(formationPlace),
  stats: v.record(v.string(), v.number()),
});

/** One page of the Premier League's real starts in the seasons before the one held, from `cursor` (null for the
 *  first): each with its match, his club that day and where he lined up, and those of `stats` he was
 *  sent; and where the next page starts. A man whose stats never arrived is left out, so his club's
 *  XI is one short. */
export const startsPage = internalQuery({
  args: { cursor: v.union(v.string(), v.null()), stats: v.array(v.string()) },
  returns: v.object({ starts: v.array(pastStart), cursor: v.string(), isDone: v.boolean() }),
  handler: async (ctx, { cursor, stats: read }) => {
    const held = await heldFixturesSeason(ctx);
    const page = await ctx.db
      .query("playerMatchStats")
      .withIndex("by_competition_and_started_and_season", (q) => q.eq("competition", PREMIER_LEAGUE).eq("started", true).lt("season", held ?? Infinity))
      .paginate({ numItems: PAST_STARTS_PAGE, cursor });
    const fixtureOf = readOnce((code: number) => fixtureByCode(ctx, code));
    const starts = await Promise.all(
      page.page.filter(isWhole).map(async ({ season, playerCode, fixtureCode, clubCode, formationPlace: at, stats }) => {
        const kickoff = (await fixtureOf(fixtureCode))?.kickoff;
        if (kickoff == null || clubCode === undefined) throw new Error(`Player ${playerCode}'s past start in match ${fixtureCode} has no kickoff or no club`);
        const sent = Object.fromEntries(read.flatMap((stat) => (stat in stats ? [[stat, stats[stat]]] : [])));
        return { season, player: playerCode, fixture: fixtureCode, kickoff, club: clubCode, ...(at && { at }), stats: sent };
      }),
    );
    return { starts, cursor: page.continueCursor, isDone: page.isDone };
  },
});

/** Every real start in every past season held, a page at a time, with the stats `set` counts. */
export async function pastStarts(ctx: ActionCtx, set: StoredScoringSet): Promise<PastStart[]> {
  const starts: PastStart[] = [];
  const stats = statsRead(set);
  let cursor: string | null = null;
  for (;;) {
    const page: { starts: PastStart[]; cursor: string; isDone: boolean } = await ctx.runQuery(internal.balanceLab.balanceLabRun.startsPage, { cursor, stats });
    starts.push(...page.starts);
    if (page.isDone) return starts;
    cursor = page.cursor;
  }
}

/** The lab's report on `set` over every past season held. */
async function labOn(ctx: ActionCtx, set: StoredScoringSet): Promise<LabReport> {
  const starts = await pastStarts(ctx, set);
  const { count, first } = startersWithNoPosition(starts);
  const named: { name: string; club: string }[] = await ctx.runQuery(internal.balanceLab.balanceLabRun.namesOf, { men: first.map(({ player, club }) => ({ player, club })) });
  return { ...balanceLab(set, starts), noPosition: { count, first: first.map(({ kickoff }, index) => ({ ...named[index], kickoff })) } };
}

/** Each past starter's name and the club he started for, in order. A past season's men and clubs are
 *  held as dropped players and clubs (S20.40), so one not held is bad data. */
export const namesOf = internalQuery({
  args: { men: v.array(v.object({ player: v.number(), club: v.number() })) },
  returns: v.array(v.object({ name: v.string(), club: v.string() })),
  handler: (ctx, { men }) => {
    const clubs = clubsByCode(ctx);
    return Promise.all(
      men.map(async ({ player, club }) => {
        const held = await playerByCode(ctx, player);
        if (held === null) throw new Error(`Player ${player} started a past match, but isn't held`);
        return { name: held.fullName, club: (await clubs(club)).name };
      }),
    );
  },
});

/** The admin's draft patch saved at `draftSavedAt`. Refused, with the reason, for anyone but the
 *  admin, with no draft, or one saved over since. */
export const draftToRun = internalQuery({
  args: { draftSavedAt: v.number() },
  returns: scoringSetShape,
  handler: async (ctx, { draftSavedAt }) => {
    const admin = await adminOf(ctx);
    const draft = await ctx.db.query("siteScoringDraft").unique();
    if (draft === null) refuse(siteScoringRefusals.noDraft);
    if (draft.savedAt !== draftSavedAt) refuse(siteScoringRefusals.draftChangedSince(draft.savedAt, await zoneOf(ctx, admin)));
    return draft.scoring;
  },
});

/** The admin runs the lab on the draft patch saved at `draftSavedAt`: its report, saved nowhere. */
export const run = action({
  args: { draftSavedAt: v.number() },
  returns: labReportShape,
  handler: async (ctx, { draftSavedAt }): Promise<LabReport> => {
    const set: StoredScoringSet = await ctx.runQuery(internal.balanceLab.balanceLabRun.draftToRun, { draftSavedAt });
    return labOn(ctx, set);
  },
});

/** The set of the version `versionId` names, or null once it is withdrawn. */
export const versionSet = internalQuery({
  args: { versionId: v.id("siteScoring") },
  returns: v.union(scoringSetShape, v.null()),
  handler: async (ctx, { versionId }) => (await ctx.db.get("siteScoring", versionId))?.scoring ?? null,
});

/** Keeps the report with the version, unless it was withdrawn while the lab ran. */
export const keepReport = internalMutation({
  args: { versionId: v.id("siteScoring"), report: labReportShape },
  returns: v.null(),
  handler: async (ctx, { versionId, report }) => {
    if ((await ctx.db.get("siteScoring", versionId)) !== null) await ctx.db.patch("siteScoring", versionId, { lab: report });
    return null;
  },
});

/** Runs the lab on the patch `versionId` names, just announced, and keeps its report with it for
 *  the patch notes. A patch withdrawn first is left alone. A run that fails says so in the logs,
 *  naming the patch whose notes will lack the report, and still fails. */
export const recordAnnounced = internalAction({
  args: { versionId: v.id("siteScoring") },
  returns: v.null(),
  handler: async (ctx, { versionId }) => {
    try {
      const set: StoredScoringSet | null = await ctx.runQuery(internal.balanceLab.balanceLabRun.versionSet, { versionId });
      if (set === null) return null;
      const report = await labOn(ctx, set);
      await ctx.runMutation(internal.balanceLab.balanceLabRun.keepReport, { versionId, report });
      return null;
    } catch (error) {
      console.error(`The rule balance lab didn't run on announced patch ${versionId}, so its patch notes have no lab report:`, error);
      throw error;
    }
  },
});

// The site's scoring tests' shared setup (#354, #355): a deployment on a fixed day of 2026/27,
// the admin's changes to the site's set as the rules editor makes them, and two sets to change to.

import { beforeEach, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import type { MutationCtx } from "../../../convex/_generated/server";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { PATCH_NOTICE_DAYS } from "../../../convex/scoring/siteScoring";
import { siteDeadline, siteScoringInGameweek } from "../../../convex/scoring/siteVersions";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { recordFinal } from "../../../convex/scoring/gameweekFinals";
import { RECORDED_SEASON } from "../recorded/season.payloads";
import { KICKS_OFF_IN } from "./leagueRules.harness";
import { ADMIN, actingAs, type TestConvex } from "./leagues.harness";
import { EXAMPLE_SET } from "./scoring.example";
import { fakeResend, signInDeployment } from "./signIn.harness";

type Rule = StoredScoringSet["rules"][number];

/** A Sunday in 2026/27, after gameweek 8 and before 9 in holdGameweeks' season. */
export const TODAY = Date.parse("2026-10-25T12:00:00Z");
export const NOTICE = PATCH_NOTICE_DAYS * DAY_MS;

/** The test's deployment, fresh for each test once `useSiteScoringDeployment` has run. */
export let t: TestConvex;

/** Gives each test of the file a fresh deployment, its clock at TODAY. */
export function useSiteScoringDeployment(): void {
  beforeEach(async () => {
    t = await signInDeployment();
    fakeResend();
    vi.setSystemTime(TODAY);
  });
}

export const as = (email: string) => actingAs(t, email);
export const viewAs = async (email: string) => (await as(email)).query(api.scoring.siteScoring.view, { now: Date.now() });
/** The site's newest version, as a screen that loaded it now would carry it to a draft patch. */
export const siteRevision = async () => (await viewAs(ADMIN)).revision;
/** The version in force, as a screen that loaded it now would carry it to a fix. */
export const inForceRevision = async () => (await viewAs(ADMIN)).inForceRevision;
/** When the held draft was saved, as a screen that loaded it now would carry it. */
export const draftSavedAt = () => t.run(async (ctx) => (await ctx.db.query("siteScoringDraft").unique())?.savedAt ?? null);
export const fixAs = async (email: string, scoring: StoredScoringSet, revision?: Id<"siteScoring"> | null) =>
  (await as(email)).mutation(api.scoring.siteScoring.fix, { scoring, revision: revision === undefined ? await inForceRevision() : revision });
export const saveDraftAs = async (email: string, scoring: StoredScoringSet, savedAt?: number | null) =>
  (await as(email)).mutation(api.scoring.siteScoring.saveDraft, {
    scoring,
    revision: await siteRevision(),
    draftSavedAt: savedAt === undefined ? await draftSavedAt() : savedAt,
  });
export const announceAs = async (email: string, takesEffectAt: number, savedAt?: number) =>
  (await as(email)).mutation(api.scoring.siteScoring.announce, { draftSavedAt: savedAt ?? (await draftSavedAt())!, takesEffectAt });
/** The admin drafts `scoring` and announces it to take effect at `takesEffectAt`. */
export const patch = async (scoring: StoredScoringSet, takesEffectAt: number) => {
  await saveDraftAs(ADMIN, scoring);
  return announceAs(ADMIN, takesEffectAt);
};
/** Records `gameweek` as gone final at `at`, as its last match's lock does (matchStats.ts). */
export const holdFinal = (gameweek: number, at: number) => t.run((ctx) => recordFinal(ctx, gameweek, at));
export const inGameweek = (gameweek: number) => t.run((ctx) => siteScoringInGameweek(ctx, gameweek));
export const versions = () => t.run(async (ctx) => (await ctx.db.query("siteScoring").collect()).length);
export const names = async () => (await viewAs(ADMIN)).versions.map((version) => version.name);
export { lettersCount } from "./leagues.harness";

/** A bare scoring set of `rules`, counting tenths. */
export const setOf = <Rule = never>(...rules: Rule[]) => ({ rules, wholePointsOnly: false });

/** The first scoring set with assists paying 4 and one more category, tackles at 1. */
export const EDITED: StoredScoringSet = {
  ...structuredClone(FIRST_SCORING),
  rules: [
    ...FIRST_SCORING.rules.map((rule): Rule => (rule.stat === "assists" ? { shape: "perAction", stat: "assists", values: { all: 4 } } : structuredClone(rule))),
    { shape: "perAction", stat: "tackles", values: { all: 1 } },
  ],
};
/** EDITED with tackles at 2. */
export const EDITED_AGAIN: StoredScoringSet = {
  ...structuredClone(EDITED),
  rules: EDITED.rules.map((rule): Rule => (rule.stat === "tackles" ? { shape: "perAction", stat: "tackles", values: { all: 2 } } : rule)),
};

/** When holdGameweeks' gameweek kicks off, held from TODAY: 9 KICKS_OFF_IN later, each a week apart. */
export const kickoffOf = (gameweek: number) => TODAY + KICKS_OFF_IN + (gameweek - 9) * WEEK_MS;
/** The site's deadline for that gameweek, which a version must be in by to reach it (#902). */
export const siteDeadlineOf = (gameweek: number) => siteDeadline(kickoffOf(gameweek));

/** Writes a version of the site's scoring straight in, announced and in force from `at`, and
 *  returns its id: the season's first, in force from time 0, unless the caller says. `scoring`
 *  is held as given: a caller that changes it later passes a copy. */
export const holdSiteScoring = (
  ctx: MutationCtx,
  {
    scoring,
    kind,
    season = RECORDED_SEASON,
    number = 1,
    at = 0,
  }: Pick<Doc<"siteScoring">, "scoring" | "kind"> & Partial<Pick<Doc<"siteScoring">, "season" | "number">> & { at?: number },
) => ctx.db.insert("siteScoring", { scoring, kind, season, number, announcedAt: at, takesEffectAt: at });

/** The site plays the example set, a fix from time 0. Its season is the one before RECORDED_SEASON, as
 *  the tests holding it have always written it. */
export const holdExampleScoring = (ctx: MutationCtx) =>
  holdSiteScoring(ctx, { scoring: structuredClone(EXAMPLE_SET) as StoredScoringSet, kind: "fix", season: RECORDED_SEASON - 1 });

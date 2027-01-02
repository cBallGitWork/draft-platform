import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { siteScoringRefusals } from "../../../convex/scoring/siteScoring";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { FINAL_AFTER, holdGameweeks } from "../../support/convex/leagueRules.harness";
import { ADMIN, COMMISSIONER } from "../../support/convex/leagues.harness";
import { announceAs, as, fixAs, holdFinal, inForceRevision, inGameweek, kickoffOf, patch, saveDraftAs, siteDeadlineOf, siteRevision, t, TODAY, useSiteScoringDeployment, versions, viewAs } from "../../support/convex/siteScoring.harness";
import { expectRefused, pendingJobs } from "../../support/convex/test.harness";

// A fix made while an announced patch waits (spec/14 S14.48; Craig, 30 Dec 2026: "Fix it at once"):
// it counts now and goes into the patch, which keeps its date, its notice and what it changes itself.

useSiteScoringDeployment();

/** The gameweek the patch waits for, two after the next. */
const PATCHED = 11;

/** `set` with these categories, each worth one value to everyone, at new values. */
const worth = (values: Record<string, number>, set: StoredScoringSet = FIRST_SCORING): StoredScoringSet => ({
  ...structuredClone(set),
  rules: set.rules.map((rule) => (rule.stat in values ? { shape: "perAction" as const, stat: rule.stat, values: { all: values[rule.stat] } } : structuredClone(rule))),
});
const notes = async () => (await (await as(ADMIN)).query(api.scoring.patchNotes.notes, {})).map(({ name, changes }) => [name, changes]);
const banner = async () => (await as(COMMISSIONER)).query(api.scoring.patchNotes.banner, { now: Date.now() });
const withdraw = async (versionId: Id<"siteScoring">) => (await as(ADMIN)).mutation(api.scoring.siteScoring.withdraw, { versionId });

beforeEach(() => holdGameweeks(t, { next: 9 }));

test("S14.48: scores the gameweek under way now, and the patch lands with it on its own date, under its own notice", async () => {
  await patch(worth({ assists: 4 }), siteDeadlineOf(PATCHED));
  const announced = await banner();
  vi.setSystemTime(kickoffOf(9) + HOUR_MS);

  expect(await fixAs(ADMIN, worth({ penalties_saved: 6 }))).toBe(9);

  expect(await inGameweek(9)).toEqual(worth({ penalties_saved: 6 }));
  expect(await inGameweek(10)).toEqual(worth({ penalties_saved: 6 }));
  expect(await inGameweek(PATCHED)).toEqual(worth({ penalties_saved: 6, assists: 4 }));
  expect(await banner()).toEqual(announced);
  expect((await viewAs(COMMISSIONER)).versions).toMatchObject([
    { name: "26_27.2", kind: "fix", fromGameweek: 9 },
    { name: "26_27.1", kind: "patch", announcedAt: TODAY, takesEffectAt: siteDeadlineOf(PATCHED), fromGameweek: PATCHED },
  ]);
});

test("S14.48: a value both change is the fix's until the patch lands, then the patch's", async () => {
  await patch(worth({ assists: 5 }), siteDeadlineOf(PATCHED));
  await fixAs(ADMIN, worth({ assists: 4 }));

  expect(await inGameweek(9)).toEqual(worth({ assists: 4 }));
  expect(await inGameweek(PATCHED)).toEqual(worth({ assists: 5 }));
});

test("S14.48: goes into every patch waiting, one after another, and a value the first changes keeps its figure in the next", async () => {
  await patch(worth({ assists: 5 }), siteDeadlineOf(PATCHED));
  await patch(worth({ assists: 5, own_goals: -3 }), siteDeadlineOf(PATCHED + 1));
  await fixAs(ADMIN, worth({ assists: 4, penalties_saved: 6 }));

  expect(await inGameweek(PATCHED)).toEqual(worth({ assists: 5, penalties_saved: 6 }));
  expect(await inGameweek(PATCHED + 1)).toEqual(worth({ assists: 5, own_goals: -3, penalties_saved: 6 }));
});

test("S14.48: the patch notes say what each changed, and the lab runs again on the patch it went into", async () => {
  await patch(worth({ assists: 4 }), siteDeadlineOf(PATCHED));
  await fixAs(ADMIN, worth({ penalties_saved: 6 }));

  expect(await notes()).toEqual([
    ["26_27.1", ["Assists: 3 → 4"]],
    ["26_27.2", ["Penalties saved: 5 → 6"]],
  ]);
  expect(await pendingJobs(t, internal.balanceLab.balanceLabRun.recordAnnounced)).toHaveLength(2);
});

test("S14.39 S14.48: a second fix is made from the first, and a gameweek already final keeps its own", async () => {
  await patch(worth({ assists: 4 }), siteDeadlineOf(PATCHED));
  await fixAs(ADMIN, worth({ penalties_saved: 6 }));
  vi.setSystemTime(kickoffOf(10) + HOUR_MS);
  await holdFinal(9, kickoffOf(9) + FINAL_AFTER);

  expect(await fixAs(ADMIN, worth({ penalties_saved: 6, own_goals: -3 }))).toBe(10);
  expect(await inGameweek(9)).toEqual(worth({ penalties_saved: 6 }));
  expect(await inGameweek(10)).toEqual(worth({ penalties_saved: 6, own_goals: -3 }));
  expect(await inGameweek(PATCHED)).toEqual(worth({ penalties_saved: 6, own_goals: -3, assists: 4 }));
});

test("S14.48: goes into a draft made since the patch, which can still be announced", async () => {
  await patch(worth({ assists: 4 }), siteDeadlineOf(PATCHED));
  await saveDraftAs(ADMIN, worth({ assists: 4, own_goals: -3 }));
  await fixAs(ADMIN, worth({ penalties_saved: 6 }));

  expect((await viewAs(ADMIN)).draft?.part).toEqual(worth({ assists: 4, own_goals: -3, penalties_saved: 6 }));
  await announceAs(ADMIN, siteDeadlineOf(PATCHED + 1));
  expect(await inGameweek(PATCHED + 1)).toEqual(worth({ assists: 4, own_goals: -3, penalties_saved: 6 }));
});

test("S14.48: a draft being made in another tab when the fix is saved can't lose it", async () => {
  await patch(worth({ assists: 4 }), siteDeadlineOf(PATCHED));
  const revision = await siteRevision();
  await fixAs(ADMIN, worth({ penalties_saved: 6 }));
  const fixedAt = await t.run(async (ctx) => (await ctx.db.query("siteScoring").collect()).find(({ kind }) => kind === "fix")!._creationTime);

  const stale = (await as(ADMIN)).mutation(api.scoring.siteScoring.saveDraft, { scoring: worth({ assists: 4, own_goals: -3 }), revision, draftSavedAt: null });
  await expectRefused(stale, siteScoringRefusals.changedSince(fixedAt, undefined));
});

test("S14.29 S14.48: the patch withdrawn goes back to a draft with the fix in it, which stays in force", async () => {
  await patch(worth({ assists: 4 }), siteDeadlineOf(PATCHED));
  const patched = (await viewAs(ADMIN)).versions[0].id;
  await fixAs(ADMIN, worth({ penalties_saved: 6 }));
  await withdraw(patched);

  expect(await viewAs(ADMIN)).toMatchObject({ part: worth({ penalties_saved: 6 }), draft: { part: worth({ penalties_saved: 6, assists: 4 }) } });
  expect(await inGameweek(PATCHED)).toEqual(worth({ penalties_saved: 6 }));
  await announceAs(ADMIN, siteDeadlineOf(PATCHED));
  expect(await inGameweek(PATCHED)).toEqual(worth({ penalties_saved: 6, assists: 4 }));
});

test("S14.48: a fix opened before the patch landed is refused, naming it, as it would undo the patch", async () => {
  await patch(worth({ assists: 4 }), siteDeadlineOf(PATCHED));
  const opened = await inForceRevision();
  vi.setSystemTime(kickoffOf(PATCHED) - MINUTE_MS);

  await expectRefused(fixAs(ADMIN, worth({ penalties_saved: 6 }), opened), siteScoringRefusals.landedSince("26_27.1"));
  expect(await versions()).toBe(1);
});

test("S14.48: a fix the patch can't take is refused, naming the patch, and neither is saved", async () => {
  await patch({ ...worth({ assists: 4 }), wholePointsOnly: true }, siteDeadlineOf(PATCHED));
  const reason = "the Penalties saved rule is worth 5.5, but the set counts whole points only";

  await expectRefused(fixAs(ADMIN, worth({ penalties_saved: 5.5 })), siteScoringRefusals.waitingUnsound("26_27.1")(reason));
  expect(await versions()).toBe(1);
  expect(await inGameweek(PATCHED)).toEqual({ ...worth({ assists: 4 }), wholePointsOnly: true });
});

test("S14.26 S14.48: a kickoff brought forward past the fix never puts the patch before it", async () => {
  await patch(worth({ assists: 4 }), siteDeadlineOf(PATCHED));
  vi.setSystemTime(TODAY + DAY_MS);
  await fixAs(ADMIN, worth({ penalties_saved: 6 }));
  // The gameweek's match moved to before the fix was made, as one moved in from the gameweek under way is.
  await t.mutation(internal.football.matches.footballRows.upsertFixtures, {
    competition: PREMIER_LEAGUE,
    rows: [{ fixtureId: PATCHED, gameweek: PATCHED, homeClubId: 1, awayClubId: 2, kickoff: TODAY + HOUR_MS }],
  });

  expect((await viewAs(ADMIN)).versions.map(({ kind }) => kind)).toEqual(["fix", "patch"]);
  expect((await viewAs(ADMIN)).part).toEqual(worth({ penalties_saved: 6, assists: 4 }));
});

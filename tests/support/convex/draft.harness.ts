// The draft tests' shared steps (#1580): the commissioner's start, pause and resume, a manager's
// pick, the draft as the room reads it, and the league's squad size, each in the league `current`
// gives, read at each call, as each test makes its own in `beforeEach`.

import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { ARSENAL, type Club, type HeldPlayer } from "./footballRows.harness";
import { changeEveryRules, HELD_FIRST_RULES, setPickSeconds } from "./leagueRules.harness";
import { actingAs, COMMISSIONER, type TestConvex } from "./leagues.harness";
import { pickGapPasses } from "./pickWindow.harness";
import { clockRunsTo } from "./test.harness";
import { SECOND_MS } from "../../../convex/shared/time";

/** The pick clock the held first rules give, in milliseconds. */
export const FIRST_PICK_MS = HELD_FIRST_RULES.draft!.pickSeconds * SECOND_MS;
/** A short pick clock a test sets in place of the first rules' own, and it in milliseconds. */
export const SHORT_PICK_SECONDS = 30;
export const SHORT_PICK_MS = SHORT_PICK_SECONDS * SECOND_MS;

/** A live draft's rounds: more than any test picks, so the draft is still on the clock. */
export const LIVE_DRAFT_ROUNDS = 15;

/** The league's draft row, started now over `rounds` rounds. With none it is over, as no pick is
 *  left on the clock: free agency and waivers wait for that (#1326). */
export const draftStarted = (t: TestConvex, leagueId: Id<"leagues">, teamIds: Id<"teams">[], rounds = 0) =>
  t.run(async (ctx) => {
    await ctx.db.insert("drafts", { leagueId, started: { at: Date.now(), teamIds, rounds, squad: HELD_FIRST_RULES.squad } });
  });

/** A central midfielder named for his code, at Arsenal unless a test says. */
export const midfielder = (code: number, club: Club = ARSENAL): HeldPlayer => ({
  code,
  name: `Player ${code}`,
  fullName: `Player ${code}`,
  clubCode: club.code,
  positions: ["CM"],
});

/** What `save` does, done as if the league weren't drafting: a lineup saved before its draft, as a
 *  league whose squads were once filled by hand holds, since none can be saved while it is still to
 *  draft (spec/05 `S05.106`). */
export async function savedOutsideTheDraft(t: TestConvex, leagueId: Id<"leagues">, save: () => Promise<unknown>): Promise<void> {
  const says = (notDrafting: number | undefined) =>
    t.run(async (ctx) => {
      const draft = (await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)).unique())!;
      await ctx.db.patch("drafts", draft._id, { notDrafting });
    });
  await says(Date.now());
  await save();
  await says(undefined);
}

export function draftSteps(current: () => { t: TestConvex; leagueId: Id<"leagues"> }) {
  const as = (email: string) => actingAs(current().t, email);
  const leagueId = () => current().leagueId;
  /** The pick a manager sees on the clock: the one after every pick made so far. */
  const nextPick = async () =>
    (await current().t.run((ctx) => ctx.db.query("draftPicks").withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", leagueId())).collect())).length + 1;
  /** `email` picks `playerCode` for `turn`, the pick on the clock unless a test says. */
  const pick = async (email: string, playerCode: number, turn?: number) =>
    (await as(email)).mutation(api.draft.draftPicks.makePick, { leagueId: leagueId(), pick: turn ?? (await nextPick()), playerCode });
  /** The commissioner undoes `turn`, the last pick made unless a test says. */
  const commissionerUndo = async (turn?: number, email = COMMISSIONER) =>
    (await as(email)).mutation(api.draft.draftCommissioner.undoPick, { leagueId: leagueId(), pick: turn ?? (await nextPick()) - 1 });
  /** The commissioner picks `playerCode` for `teamId`, on the pick on the clock unless a test says. */
  const pickFor = async (teamId: Id<"teams">, playerCode: number, turn?: number, email = COMMISSIONER) =>
    (await as(email)).mutation(api.draft.draftPicks.pickFor, { leagueId: leagueId(), teamId, pick: turn ?? (await nextPick()), playerCode });
  return {
    as,
    commissionerUndo,
    pickFor,
    /** The draft as the commissioner's draft room reads it. */
    read: async () => (await as(COMMISSIONER)).query(api.draft.draftStart.ofLeague, { leagueId: leagueId() }),
    /** The commissioner starts the league's draft. */
    start: async (email = COMMISSIONER) => (await as(email)).mutation(api.draft.draftStart.start, { leagueId: leagueId() }),
    pause: async (email = COMMISSIONER) => (await as(email)).mutation(api.draft.draftPause.pause, { leagueId: leagueId() }),
    resume: async (email = COMMISSIONER) => (await as(email)).mutation(api.draft.draftPause.resume, { leagueId: leagueId() }),
    /** `email` picks; the 10 seconds to undo it are left to the test. */
    pick,
    /** `email` picks, and the pick's 10 seconds to undo it pass. */
    pickAndWait: async (email: string, playerCode: number) => {
      await pick(email, playerCode);
      await pickGapPasses(current().t);
    },
    /** The clock moves on `ms`, and every job scheduled by then runs. */
    pass: (ms: number) => clockRunsTo(current().t, Date.now() + ms),
    setPickSeconds: (pickSeconds: number) => setPickSeconds(current().t, leagueId(), pickSeconds),
    /** The squad holds `minimum` to `maximum`, so the draft has `maximum` rounds, with no area or
     *  club limits; at once, in every rules row. */
    setSquadSize: (maximum: number, minimum = 1) =>
      changeEveryRules(current().t, leagueId(), (rules) => ({ ...rules, squad: { size: { minimum, maximum }, minimumByArea: null, maxPerClub: null } })),
  };
}

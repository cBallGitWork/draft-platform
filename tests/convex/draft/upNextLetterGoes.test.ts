import { beforeEach, describe, expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { UP_NEXT_EMAIL_OVER_MS } from "../../../convex/draft/draftLetters";
import { DRAFT_OVER_SUBJECT, DRAFT_PAUSED_SUBJECT, draftPickedForLetter, draftUndoneLetter, UP_NEXT_SUBJECT as UP_NEXT, upNextEmailSubject } from "../../../convex/mail/draftLetterWords";
import { SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { ANN, BOB, COMMISSIONER, LEAGUE_NAME, TEAM_2, TEST_LEAGUE_TEAMS, addManagers, adminCreatesLeague, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import type { SentEmail } from "../../support/convex/signIn.harness";

// A "you're up next" letter goes from Mail once its pick is made, by its manager, the commissioner
// or auto-pick, so none is left when the draft ends; an undo that puts him back on the clock sends a
// new one (S04.77; Craig, 31 Dec 2026, on #5007). The email already sent stays sent.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
let sent: SentEmail[];

const [A1, A2, A3, A4] = [101, 102, 103, 104];

const { start, pick, pass, pause, resume, setPickSeconds, setSquadSize, commissionerUndo, pickFor } = draftSteps(() => ({ t, leagueId }));

/** Each of the draft's letters in `league`, as whom it is to and its subject, oldest first. */
const draftMail = (league: Id<"leagues">) =>
  t.run(async (ctx) =>
    (await ctx.db.query("letters").withIndex("by_leagueId", (q) => q.eq("leagueId", league)).collect()).filter(({ kind }) => kind === "draft").map(({ to, subject }) => ({ to, subject })),
  );
/** Whom an up-next letter in this league is to, oldest first. */
const upNextTo = async () => (await draftMail(leagueId)).filter(({ subject }) => subject === UP_NEXT).map(({ to }) => to);

beforeEach(async () => {
  ({ t, leagueId, teams, sent } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [A1, A2, A3, A4].map((code) => midfielder(code)));
  });
  await setSquadSize(2);
});

describe("S04.77: the up-next letter goes once its pick is made", () => {
  test("S04.77: by its manager, though the email sent stays sent", async () => {
    await setPickSeconds(UP_NEXT_EMAIL_OVER_MS / SECOND_MS + 1);
    await start();
    await pass(0);
    expect(await upNextTo()).toEqual([ANN]);

    await pick(ANN, A1);
    expect(await upNextTo()).toEqual([]);
    expect(sent.filter(({ subject }) => subject.startsWith(upNextEmailSubject(LEAGUE_NAME))).map(({ to }) => to)).toEqual([ANN]);
  });

  test("S04.77: by the commissioner, for him", async () => {
    await start();
    await pickFor(teams[0], A1);

    expect(await upNextTo()).toEqual([BOB]);
  });

  test("S04.77: by auto-pick, when his clock runs out", async () => {
    await start();
    await pass(FIRST_PICK_MS);

    expect(await upNextTo()).toEqual([BOB]);
  });

  test("S04.77: an undo that puts him back on the clock sends a new one, which goes with the pick too", async () => {
    await start();
    await pick(ANN, A1);
    await pass(PICK_GAP_MS);
    await commissionerUndo();
    await pass(0);
    expect(await upNextTo()).toEqual([BOB, ANN]);

    await pick(ANN, A2);
    expect(await upNextTo()).toEqual([BOB]);
  });
});

describe("S04.77: after a whole draft", () => {
  test("S04.77: no manager has an up-next letter left, and the draft's other letters are all there", async () => {
    await start();
    await pick(ANN, A1);
    await pass(PICK_GAP_MS);
    await pause();
    await pickFor(teams[1], A2);
    await commissionerUndo();
    await resume();
    await pick(BOB, A2);
    await pass(PICK_GAP_MS);
    await pass(FIRST_PICK_MS);
    await pick(ANN, A4);
    await pass(PICK_GAP_MS);

    // The pause, the pick-for, the undo and the end, each to the whole league, as filed.
    const news = { pick: 2, playerName: "Player 102", teamName: TEAM_2 };
    const filed = [DRAFT_PAUSED_SUBJECT, draftPickedForLetter("", news).subject, draftUndoneLetter("", news).subject, DRAFT_OVER_SUBJECT];
    expect(await draftMail(leagueId)).toEqual(filed.flatMap((subject) => [COMMISSIONER, ANN, BOB].map((to) => ({ to, subject }))));
  });
});

describe("S04.77: another league", () => {
  test("S04.77: its draft's up-next letters are untouched, though they tell the same pick to the same manager", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Another League");
    await addManagers(t, otherLeague, [ANN, BOB]);
    const other = draftSteps(() => ({ t, leagueId: otherLeague }));
    await other.setSquadSize(2);
    await other.start();
    await start();
    const before = await draftMail(otherLeague);
    expect(before).toEqual([{ to: ANN, subject: UP_NEXT }]);

    await pick(ANN, A1);
    expect(await draftMail(otherLeague)).toEqual(before);
  });
});

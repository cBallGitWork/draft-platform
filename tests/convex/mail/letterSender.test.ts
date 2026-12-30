import { describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { LetterKind } from "../../../convex/mail/letterShape";
import { adminByline, caretakerName, startingName } from "../../../convex/mail/letterWords";
import { HELD_FIRST_RULES, changeEveryRules } from "../../support/convex/leagueRules.harness";
import { draftSteps, SHORT_PICK_SECONDS } from "../../support/convex/draft.harness";
import { ADMIN, ANN, BOB, COMMISSIONER, CO_COMMISSIONER, DAN, TEAM_1, actingAs, addManager, freshLeague, managerGoes, teamName, type TestConvex } from "../../support/convex/leagues.harness";
import { tradeLeague, ANNS_FIRST_DROP, SAKA } from "../../support/convex/trades.harness";

// Who a letter is from (S16.13; Craig, 10 Dec 2026, on #2969): the team that acted, whoever runs
// the league by name and role, or else the scout, the site or the league.

/** The sender of `email`'s newest letter, as Mail lists it. */
const newestSender = async (t: TestConvex, email: string) => (await (await actingAs(t, email)).query(api.mail.mail.letters, {}))[0].sender;

describe("S16.13: a letter from whoever runs the league names them and their role", () => {
  test.each([
    [COMMISSIONER, "commissioner"],
    [CO_COMMISSIONER, "co-commissioner"],
  ] as const)("a letter to the league from %s", async (writer, part) => {
    const { t, leagueId } = await freshLeague({ managers: [ANN] });
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    await (await actingAs(t, writer)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: "Hello", body: "From me." });
    expect(await newestSender(t, ANN)).toEqual({ by: "person", name: startingName(writer), part });
  });

  test("the admin's is from the admin, which Mail names as the site", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN] });
    await (await actingAs(t, ADMIN)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: "Hello", body: "From me." });
    expect(await newestSender(t, ANN)).toEqual({ by: "person", name: adminByline, part: "admin" });
  });

  test("the draft paused is from the commissioner; the draft's own letters from the league", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 });
    await changeEveryRules(t, leagueId, (rules) => ({
      ...rules,
      squad: { size: { minimum: 11, maximum: 11 }, minimumByArea: null, maxPerClub: null },
      draft: { ...HELD_FIRST_RULES.draft!, pickSeconds: SHORT_PICK_SECONDS },
    }));
    const { start, pause } = draftSteps(() => ({ t, leagueId }));
    await start();
    const everyones = [...(await (await actingAs(t, ANN)).query(api.mail.mail.letters, {})), ...(await (await actingAs(t, BOB)).query(api.mail.mail.letters, {}))];
    const upNext = everyones.filter((letter) => letter.kind === "draft");
    expect(upNext).not.toEqual([]);
    expect(upNext.map((letter) => letter.sender)).toEqual(upNext.map(() => ({ by: "league" })));
    await pause();
    expect(await newestSender(t, ANN)).toEqual({ by: "person", name: startingName(COMMISSIONER), part: "commissioner" });
  });
});

describe("S16.13: a letter about what a team did is from that team", () => {
  test("a manager renaming his team writes from it, by its name now", async () => {
    const { t, teams } = await freshLeague({ managers: [ANN, BOB] });
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: teams[0], name: "Rovers XI" });
    expect(await newestSender(t, BOB)).toEqual({ by: "team", name: "Rovers XI", manager: startingName(ANN) });
  });

  test("a manager leaving writes from the team he left", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN, BOB] });
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
    expect(await newestSender(t, BOB)).toMatchObject({ by: "team", name: TEAM_1 });
  });

  test("a trade offer is from the offering team, its accept from the team accepting, the veto from the commissioner", async () => {
    const trade = await tradeLeague();
    const { offerId } = await trade.offer(ANN, trade.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    expect(await newestSender(trade.t, BOB)).toEqual({ by: "team", name: await teamName(trade.t, trade.annsTeam), manager: startingName(ANN) });
    await trade.accept(BOB, offerId);
    expect(await newestSender(trade.t, ANN)).toEqual({ by: "team", name: await teamName(trade.t, trade.bobsTeam), manager: startingName(BOB) });
    await trade.block(COMMISSIONER, offerId);
    expect(await newestSender(trade.t, ANN)).toEqual({ by: "person", name: startingName(COMMISSIONER), part: "commissioner" });
  });
});

describe("S25.12: a team's letter names the manager who sent it, as he is called now, after the team changes hands (#4647)", () => {
  /** The sender of the letter `letterId` in `email`'s Mail, as it lists it. */
  const senderIn = async (t: TestConvex, email: string, letterId: Id<"letters">) =>
    (await (await actingAs(t, email)).query(api.mail.mail.letters, {})).find((letter) => letter.letterId === letterId)!.sender;
  const newestId = async (t: TestConvex, email: string) => (await (await actingAs(t, email)).query(api.mail.mail.letters, {}))[0].letterId;

  test("Ann's offer and her leaving still show Ann's new name once Dan takes her team over; Dan's own letter shows Dan", async () => {
    const trade = await tradeLeague();
    const { t, leagueId, annsTeam } = trade;
    await trade.offer(ANN, trade.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    const offerLetter = await newestId(t, BOB);
    await (await actingAs(t, ANN)).mutation(api.signIn.displayName.change, { name: "Gaffer" });
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
    const leavingLetter = await newestId(t, BOB);
    expect(leavingLetter).not.toEqual(offerLetter);
    await addManager(t, leagueId, DAN, annsTeam);
    await (await actingAs(t, DAN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "Rovers XI" });
    const gaffer = { by: "team", name: "Rovers XI", manager: "Gaffer" };
    expect(await senderIn(t, BOB, offerLetter)).toEqual(gaffer);
    expect(await senderIn(t, BOB, leavingLetter)).toEqual(gaffer);
    expect(await newestSender(t, BOB)).toEqual({ by: "team", name: "Rovers XI", manager: startingName(DAN) });
  });

  test("S25.11: once the manager who sent it deletes his account, it names him as the caretaker", async () => {
    const trade = await tradeLeague();
    await trade.offer(ANN, trade.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    const offerLetter = await newestId(trade.t, BOB);
    await managerGoes(trade.t, "deletes his account", trade.leagueId, trade.annsTeam, ANN);
    await trade.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await senderIn(trade.t, BOB, offerLetter)).toMatchObject({ by: "team", manager: caretakerName });
  });

  test("a letter filed before the sender was stored shows the team's manager now", async () => {
    const { t, teams } = await freshLeague({ managers: [ANN, BOB] });
    await t.run((ctx) => ctx.db.insert("letters", { to: BOB, at: Date.now() + 1, kind: "league", subject: "S", body: "B", sender: { team: teams[0] } }));
    expect(await newestSender(t, BOB)).toEqual({ by: "team", name: TEAM_1, manager: startingName(ANN) });
  });
});

describe("S16.13: a letter nobody sent is the scout's, the site's or the league's", () => {
  test.each([
    ["scout", true, { by: "scout" }],
    ["patch", false, { by: "site" }],
    ["recap", true, { by: "league" }],
    ["result", true, { by: "league" }],
  ] as const)("a %s letter", async (kind: LetterKind, inLeague, sender) => {
    const { t, leagueId } = await freshLeague({ managers: [ANN] });
    await t.run((ctx) =>
      ctx.db.insert("letters", { to: ANN, ...(inLeague ? { leagueId, leagueName: "League" } : {}), at: Date.now() + 1, kind, subject: "S", body: "B" }),
    );
    expect(await newestSender(t, ANN)).toEqual(sender);
  });
});

import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { shortlistedClearedLetter, shortlistedDroppedLetter } from "../../../convex/scouting/shortlistWords";
import { DAY_MS } from "../../../convex/shared/time";
import { MOST_TEAMS } from "../../../convex/leagues/leagueLimits";
import { CLEARED_READ_ONE_BY_ONE_MOST, SHORTLIST_MOST } from "../../../convex/scouting/shortlist";
import { playerLeaves } from "../../support/convex/draftLists.harness";
import { actingAs, ANN, BOB, CAT, COMMISSIONER, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { nameOf } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, PALMER, RICE, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";
import { teamNumbered } from "../../../convex/leagues/teams";

// The shortlist's waiver letters (#374, spec/19 The shortlist, spec/16): Mail tells each manager
// whose shortlist holds a player when he is dropped, by a manager or for a claim, and when he
// clears waivers, nobody claiming him at a run: one letter a run, naming every such player.

let w: WaiverLeague;
beforeEach(async () => {
  w = await waiverLeague(true);
});

const shortlist = async (email: string, codes: readonly number[]) => {
  const manager = await actingAs(w.t, email);
  for (const playerCode of codes) await manager.mutation(api.scouting.shortlist.add, { leagueId: w.leagueId, playerCode });
};
const drop = (email: string, playerCode: number) => w.drop(email, playerCode);
const dropped = (toWaivers: boolean, who: string, playerCode = ANNS_FIRST_DROP, teamName = teamNumbered(1)) =>
  shortlistedDroppedLetter({ playerName: nameOf(playerCode), teamName, toWaivers }, displayNameOf(who));
const shortlistLettersTo = async (email: string) => (await w.lettersTo(email)).filter(({ subject }) => subject.includes("on your shortlist"));

describe("a shortlisted player dropped", () => {
  test("by his manager: each manager whose shortlist holds him is told he is on waivers, and no one else", async () => {
    await shortlist(BOB, [ANNS_FIRST_DROP]);
    await shortlist(CAT, [ANNS_FIRST_DROP]);
    await drop(ANN, ANNS_FIRST_DROP);

    const letter = dropped(true, ANN);
    expect(letter).toEqual({
      subject: `${nameOf(ANNS_FIRST_DROP)}, on your shortlist, was dropped`,
      body: `${displayNameOf(ANN)} dropped ${nameOf(ANNS_FIRST_DROP)} from ${TEAM_1}. He's released, and bids on him settle in at least 24 hours.`, // one-home-ok: pins the whole letter a manager reads
    });
    expect(await shortlistLettersTo(BOB)).toEqual([letter]);
    expect(await shortlistLettersTo(CAT)).toEqual([letter]);
    expect(await shortlistLettersTo(ANN)).toEqual([]);
  });

  test("under the churn rule: he is told the player is a free agent again", async () => {
    await w.t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId: w.leagueId, teamId: w.bobsTeam, playerCode: SAKA, pickedUpAt: Date.now() }));
    await shortlist(CAT, [SAKA]);
    await drop(BOB, SAKA);

    const letter = dropped(false, BOB, SAKA, teamNumbered(2));
    expect(letter.body).toBe(`${displayNameOf(BOB)} dropped ${nameOf(SAKA)} from ${TEAM_2}. He's a free agent again.`); // one-home-ok: pins the whole letter a manager reads
    expect(await shortlistLettersTo(CAT)).toEqual([letter]);
  });

  test("S15.3: once he has left the Premier League, the letter says so, and never that bids on him settle or that he is a free agent", async () => {
    await w.t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId: w.leagueId, teamId: w.annsTeam, playerCode: SAKA, pickedUpAt: Date.now() }));
    await shortlist(BOB, [ANNS_FIRST_DROP, SAKA]);
    for (const code of [ANNS_FIRST_DROP, SAKA]) {
      await playerLeaves(w.t, code);
      await drop(ANN, code);
    }

    const letters = await shortlistLettersTo(BOB);
    for (const code of [ANNS_FIRST_DROP, SAKA]) {
      expect(letters).toContainEqual({
        subject: `${nameOf(code)}, on your shortlist, was dropped`, // one-home-ok: pins the whole letter a manager reads
        body: `${displayNameOf(ANN)} dropped ${nameOf(code)} from ${TEAM_1}. He has left the Premier League.`, // one-home-ok: pins the whole letter a manager reads
      });
    }
  });

  test("for a claim at a waiver run: the shortlisting manager is told",async () => {
    await shortlist(BOB, [ANNS_FIRST_DROP]);
    await w.onWaivers([SAKA]);
    await w.claim(ANN, SAKA, ANNS_FIRST_DROP);
    await w.runWaivers();

    expect(await shortlistLettersTo(BOB)).toEqual([dropped(true, ANN)]);
  });
});

describe("a shortlisted player released by the commissioner", () => {
  test("S15.3: once he has left the Premier League, neither letter calls him a free agent", async () => {
    await shortlist(BOB, [ANNS_FIRST_DROP]);
    await playerLeaves(w.t, ANNS_FIRST_DROP);
    await (await actingAs(w.t, COMMISSIONER)).mutation(api.squads.squads.release, { leagueId: w.leagueId, playerCode: ANNS_FIRST_DROP });

    const name = nameOf(ANNS_FIRST_DROP);
    const body = `${displayNameOf(COMMISSIONER)} took ${name} off ${TEAM_1}. He has left the Premier League.`; // one-home-ok: pins the whole letter a manager reads
    expect(await shortlistLettersTo(BOB)).toEqual([{ subject: `${name}, on your shortlist, was removed from ${TEAM_1}`, body }]); // one-home-ok: pins the whole letter a manager reads
    expect(await w.lettersTo(BOB)).toContainEqual({ subject: `${name} was removed from ${TEAM_1}`, body });
  });
});

describe("a shortlisted player dropped for a free agent", () => {
  test("the shortlisting manager is told, as for any drop", async () => {
    await w.runWaivers();
    await shortlist(BOB, [ANNS_FIRST_DROP]);
    await w.pickUp(ANN, SAKA, ANNS_FIRST_DROP);

    expect(await shortlistLettersTo(BOB)).toEqual([dropped(true, ANN)]);
  });
});

describe("shortlisted players clearing waivers", () => {
  test("one letter a run to each manager whose shortlist holds players nobody claimed, naming them; a claimed one isn't named", async () => {
    await w.onWaivers([SAKA, PALMER, RICE]);
    await shortlist(BOB, [SAKA, PALMER, RICE]);
    await shortlist(ANN, [RICE]);
    await w.claim(CAT, RICE);
    await w.runWaivers();

    const names = [nameOf(SAKA), nameOf(PALMER)].sort((one, other) => one.localeCompare(other));
    expect(await shortlistLettersTo(BOB)).toEqual([shortlistedClearedLetter(names)]);
    expect(await shortlistLettersTo(ANN)).toEqual([]);
    expect(await shortlistLettersTo(CAT)).toEqual([]);
  });

  test("one player alone is named in the subject", async () => {
    await w.onWaivers([SAKA]);
    await shortlist(BOB, [SAKA]);
    await w.runWaivers();

    expect(await shortlistLettersTo(BOB)).toEqual([
      {
        subject: `${nameOf(SAKA)}, on your shortlist, is a free agent`, // one-home-ok: pins the whole letter a manager reads
        body: `Nobody bid for ${nameOf(SAKA)} when bids settled. He's a free agent, first come first served.`, // one-home-ok: pins the whole letter a manager reads
      },
    ]);
  });

  test("a player who has left the Premier League comes off waivers but isn't named a free agent (#1469)", async () => {
    await w.onWaivers([SAKA, PALMER]);
    await shortlist(BOB, [SAKA, PALMER]);
    await w.claim(CAT, SAKA);
    await playerLeaves(w.t, SAKA);
    await w.runWaivers();

    expect(await shortlistLettersTo(BOB)).toEqual([shortlistedClearedLetter([nameOf(PALMER)])]);
    expect(await w.stateOf(SAKA)).not.toMatchObject({ kind: "onWaivers" });
  });

  test("S20.37: a player marked left while the feed still sends him isn't named a free agent either", async () => {
    await w.onWaivers([SAKA, PALMER]);
    await shortlist(BOB, [SAKA, PALMER]);
    await playerLeaves(w.t, SAKA, { left: true });
    await w.runWaivers();

    expect(await shortlistLettersTo(BOB)).toEqual([shortlistedClearedLetter([nameOf(PALMER)])]);
    expect(await w.stateOf(SAKA)).not.toMatchObject({ kind: "onWaivers" });
  });

  test("a shortlist holding only players who have left gets no cleared letter (#1469)", async () => {
    await w.onWaivers([SAKA]);
    await shortlist(BOB, [SAKA]);
    await playerLeaves(w.t, SAKA);
    await w.runWaivers();

    expect(await shortlistLettersTo(BOB)).toEqual([]);
  });

  // Codes no real player has, for shortlist rows and waiver rows beside the ones a test names.
  const otherCodes = (count: number) => Array.from({ length: count }, (_, index) => 900_000 + index);

  test("only the cleared players' shortlist rows are read, however many the league holds (#1568)", async () => {
    // More rows than the league-wide read may take, so reading them all would throw.
    const rows = otherCodes(MOST_TEAMS * SHORTLIST_MOST + 1);
    await w.t.run(async (ctx) => {
      for (const playerCode of rows) await ctx.db.insert("shortlistPlayers", { leagueId: w.leagueId, teamId: w.bobsTeam, playerCode });
    });
    await w.onWaivers([SAKA]);
    await shortlist(CAT, [SAKA]);
    await w.runWaivers();

    expect(await shortlistLettersTo(CAT)).toEqual([shortlistedClearedLetter([nameOf(SAKA)])]);
  });

  test("a run clearing more players than are read one by one files the same letters (#1568)", async () => {
    await w.onWaivers([SAKA, PALMER, ...otherCodes(CLEARED_READ_ONE_BY_ONE_MOST)]);
    await shortlist(BOB, [SAKA, PALMER]);
    await w.runWaivers();

    const names = [nameOf(SAKA), nameOf(PALMER)].sort((one, other) => one.localeCompare(other));
    expect(await shortlistLettersTo(BOB)).toEqual([shortlistedClearedLetter(names)]);
  });

  test("a player whose 24 hours aren't up hasn't cleared: no letter", async () => {
    await w.onWaivers([SAKA], Date.now() + 2 * DAY_MS);
    await shortlist(BOB, [SAKA]);
    await w.runWaivers();

    expect(await shortlistLettersTo(BOB)).toEqual([]);
  });
});

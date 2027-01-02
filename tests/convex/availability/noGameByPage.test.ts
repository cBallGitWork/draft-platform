import { expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { clockHourOf } from "../../../convex/home/homeAt";
import { teamSquadAt } from "../../../convex/squads/teamSquadAt";
import { actingAs, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, insertClubs } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { FOUR_FOUR_TWO, holdSquad, NEXT, passNextDeadline, SQUAD_CLUB } from "../../support/convex/lineupSquad.harness";
import { keepEveryScoutingPlayer } from "../../support/convex/playersList.harness";
import { leagueHomeOf, tacticsOf, teamSquadOf } from "../../support/convex/screenReads.harness";

// Which gameweek No game is about (S05.97; Craig, 30 Dec 2026: "The one you're picking"): on Tactics
// and the Squad tab the one being picked, on Home, Scouting and the player card the one being played
// until it ends. Ann's bench holds a man whose club plays only in gameweek NEXT and one whose club
// plays only in the gameweek after; the rest of the squad's club plays in both.

const [PLAYS_NOW, PLAYS_NEXT] = FOUR_FOUR_TWO.bench;

async function squadAcrossABlank() {
  const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) });
  await t.run((ctx) => insertClubs(ctx, [{ ...SQUAD_CLUB, clubId: 1 }, { ...SQUAD_CLUB, clubId: 2 }, ARSENAL, CHELSEA]));
  await holdSquad(t, leagueId, annsTeam);
  await t.run(async (ctx) => {
    for (const [playerId, club, gameweek] of [[PLAYS_NOW, ARSENAL, NEXT], [PLAYS_NEXT, CHELSEA, NEXT + 1]] as const) {
      const player = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", playerId)).unique();
      await ctx.db.patch("players", player!._id, { clubId: club.clubId });
      const { kickoff } = (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", gameweek)).unique())!;
      await ctx.db.insert("fixtures", { fixtureId: 100 + gameweek, gameweek, homeClubId: club.clubId, awayClubId: 2, kickoff });
    }
  });
  await keepEveryScoutingPlayer(t);
  const ann = await actingAs(t, ANN);
  const marked = (rows: readonly { playerId: number; noGame: boolean }[]) => rows.flatMap(({ playerId, noGame }) => (noGame ? [playerId] : []));
  const picking = {
    tactics: async () => {
      const tactics = await tacticsOf(ann, leagueId);
      if (tactics.kind !== "open") throw new Error("expected an open gameweek");
      return marked(tactics.squad);
    },
    squad: async () => marked((await teamSquadOf(ann, leagueId)).players.map(({ playerId, noGame }) => ({ playerId, noGame }))),
  };
  const playing = {
    home: async () => marked((await leagueHomeOf(ann, leagueId, Date.now()))!.yours!.squadNews),
    scouting: async () => marked(await ann.query(api.scouting.besideList.flagged, { leagueId })),
    card: async () =>
      marked(
        await Promise.all(
          [PLAYS_NOW, PLAYS_NEXT].map(async (playerId) => ({ playerId, noGame: (await ann.query(api.playerCard.playerCard.card, { leagueId, playerId, now: Date.now() }))!.noGame })),
        ),
      ),
  };
  return { t, leagueId, ann, picking, playing };
}

test("S05.97: before the deadline every page's No game is about the same gameweek", async () => {
  const { picking, playing } = await squadAcrossABlank();

  for (const page of [...Object.values(picking), ...Object.values(playing)]) expect(await page()).toEqual([PLAYS_NEXT]);
});

test("S05.97: mid-gameweek, Tactics and the Squad tab have No game for the one being picked, Home, Scouting and the card for the one being played", async () => {
  const { t, picking, playing } = await squadAcrossABlank();
  await passNextDeadline(t);

  expect(await picking.tactics()).toEqual([PLAYS_NOW]);
  expect(await picking.squad()).toEqual([PLAYS_NOW]);
  expect(await playing.home()).toEqual([PLAYS_NEXT]);
  expect(await playing.scouting()).toEqual([PLAYS_NEXT]);
  expect(await playing.card()).toEqual([PLAYS_NEXT]);
});

test("S05.97: the Squad tab moves on at the deadline, within the hour it was read for", async () => {
  const { t, leagueId, ann } = await squadAcrossABlank();
  const before = Date.now();
  await passNextDeadline(t);
  const deadline = Date.now();
  vi.setSystemTime(before);
  const held = await ann.query(api.squads.teamSquad.ofMyTeam, { leagueId, hour: clockHourOf(deadline - 1) });
  const markedAt = (now: number) => teamSquadAt(held, now)!.players.flatMap(({ playerId, noGame }) => (noGame ? [playerId] : []));

  expect(markedAt(deadline - 1)).toEqual([PLAYS_NEXT]);
  expect(markedAt(deadline)).toEqual([PLAYS_NOW]);
});

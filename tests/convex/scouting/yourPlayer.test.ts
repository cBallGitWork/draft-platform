import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { positionOfSlot, type Cell } from "../../../convex/lineup/pitch";
import type { Position } from "../../../convex/positions/positionTables";
import { refusals } from "../../../convex/shared/leagueAccess";
import { insertSetPositions } from "../../support/convex/footballRows.harness";
import { losePlayer } from "../../support/convex/gameweekScores.harness";
import { changeEveryRules, holdGameweeks } from "../../support/convex/leagueRules.harness";
import { COMMISSIONER, MANAGERS, actingAs, addManagers, type TestConvex, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { FOUR_FOUR_TWO, holdSquad, nameOf, SQUAD } from "../../support/convex/lineupSquad.harness";
import { expectRefused } from "../../support/convex/test.harness";

// Whom the selected player's panel on Scouting offers to compare him with (#1028; Craig, 9 Nov
// 2026, on #1028, answers 1 and 4): the manager's starter at his main position in the current
// lineup, else the squad player whose main position it is with the most season points, else
// nobody; and whether the squad is full.

/** A free agent whose positions each test sets. */
const SCOUTED = 999;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ before: (t) => holdGameweeks(t, { next: 9 }) }));
  const [annsTeam] = await addManagers(t, leagueId, [ANN]);
  await holdSquad(t, leagueId, annsTeam, SQUAD);
  await t.run((ctx) => ctx.db.insert("players", { playerId: SCOUTED, name: "Scouted", fullName: "Scouted", clubId: 1 }));
});

/** `code`'s positions set to `positions` alone. */
const setPositions = (code: number, positions: Position[]) =>
  t.run(async (ctx) => {
    const row = await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique();
    if (row === null) await insertSetPositions(ctx, code, positions);
    else await ctx.db.patch("playerPositions", row._id, { set: positions });
  });

const yoursAs = async (email: string, playerId = SCOUTED) => (await actingAs(t, email)).query(api.scouting.yourPlayer.at, { leagueId, playerId, now: Date.now() });

/** The 4-4-2's starters, each with his slot's position. */
const starters = FOUR_FOUR_TWO.starters.map((each) => ({ playerId: each.playerId, slot: positionOfSlot(each as Cell) }));
/** The first 4-4-2 starter standing in a `position` slot. */
const starterAt = (position: Position) => starters.find(({ slot }) => slot === position)!.playerId;

test("your starter in a slot of his main position, whatever that starter's own positions", async () => {
  await setPositions(SCOUTED, ["WM", "W"]);
  const code = starterAt("WM");
  expect(await yoursAs(ANN)).toEqual({ player: { position: "WM", playerId: code, name: nameOf(code) }, squadFull: false });
});

test("with none starting there, the squad player whose main position it is", async () => {
  await setPositions(SCOUTED, ["CAM"]);
  const benched = FOUR_FOUR_TWO.bench[0];
  await setPositions(benched, ["CAM"]);
  expect((await yoursAs(ANN))?.player).toEqual({ position: "CAM", playerId: benched, name: nameOf(benched) });
});

test("with nobody at his position, or no position held for him, no player", async () => {
  await setPositions(SCOUTED, ["CAM"]);
  expect((await yoursAs(ANN))?.player).toBeNull();
  await setPositions(SCOUTED, []);
  expect((await yoursAs(ANN))?.player).toBeNull();
});

test("your own player is never compared with himself", async () => {
  const striker = starterAt("ST");
  const other = starters.find(({ slot, playerId }) => slot === "ST" && playerId !== striker)!.playerId;
  expect((await yoursAs(ANN, striker))?.player?.playerId).toBe(other);
});

test("the squad is full at the league's maximum", async () => {
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: { minimum: 1, maximum: SQUAD.length } } }));
  expect((await yoursAs(ANN))?.squadFull).toBe(true);
});

test("a squad at its maximum is full though the football sync has lost one of its players (#1737)", async () => {
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: { minimum: 1, maximum: SQUAD.length } } }));
  await losePlayer({ t }, FOUR_FOUR_TWO.bench[0]);
  expect((await yoursAs(ANN))?.squadFull).toBe(true);
});

test("someone running no team gets nothing; someone not in the league is refused", async () => {
  expect(await yoursAs(COMMISSIONER)).toBeNull();
  await expectRefused(yoursAs(MANAGERS[3]), refusals.notInLeague);
});

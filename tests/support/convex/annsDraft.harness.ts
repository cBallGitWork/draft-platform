// A draft of Ann's and Bob's teams, pick by pick, for the tests of Ann's lineup through it and after
// it (draftPickAfterSave.test.ts, stillToDraft.test.ts).

import type { FunctionArgs } from "convex/server";
import { api } from "../../../convex/_generated/api";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { rolesFor } from "../../../convex/lineup/roles";
import type { Position } from "../../../convex/positions/positionTables";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { draftSteps, savedOutsideTheDraft } from "./draft.harness";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, setLines, type HeldPlayer } from "./footballRows.harness";
import { changeEveryRules, holdGameweeks, NEXT } from "./leagueRules.harness";
import { ANN, BOB, freshLeague } from "./leagues.harness";

const player = (code: number, positions: Position[], club = ARSENAL): HeldPlayer => ({ playerId: code, name: `Player ${code}`, fullName: `Player ${code}`, clubId: club.clubId, positions });
const ANNS = {
  raya: player(1, ["GK"]),
  saliba: player(2, ["CB"]),
  saka: player(3, ["W"]),
  caicedo: player(4, ["CDM"], CHELSEA),
  haaland: player(5, ["ST"], CHELSEA),
  gabriel: player(6, ["CB"]),
  porro: player(7, ["FB"]),
  rice: player(8, ["CM"]),
  isak: player(9, ["ST"]),
  robinson: player(10, ["FB"]),
  bruno: player(11, ["CM"]),
  gordon: player(12, ["W"]),
  enzo: player(13, ["CM"], CHELSEA),
  watkins: player(14, ["ST"]),
  pickford: player(15, ["GK"], CHELSEA),
  mbeumo: player(16, ["W"]),
  calvert: player(17, ["ST"]),
  white: player(18, ["CB"]),
};
export const A = Object.fromEntries(Object.entries(ANNS).map(([name, { playerId }]) => [name, playerId])) as Record<keyof typeof ANNS, number>;
/** Bob's picks at Chelsea, taken in turn when the snake reaches him: a 4-4-2's eleven first, so
 *  his squad can field one (spec/04 `S04.74`), then central midfielders. */
const BOBS_ELEVEN: Position[] = ["GK", "CB", "CB", "FB", "FB", "ST", "ST", "W", "W"];
const BOBS_PICKS = Array.from({ length: 20 }, (_, index) => player(100 + index, [BOBS_ELEVEN[index] ?? "CM"], CHELSEA));

/** The league's rules with squads of up to `maximum`, and no limit on who is in them. */
const squadsOf = (maximum: number) => (rules: LeagueRules): LeagueRules => ({ ...rules, squad: { size: { minimum: 1, maximum }, minimumByArea: null, maxPerClub: null } });
const LARGEST_SQUAD = 18;

/** A two-team draft under way, Ann first: her steps and Bob's picks in his turns, her lineup as it
 *  stands and as its row holds it. */
export async function leagueWithAnn({ classic = false, squadSize = LARGEST_SQUAD } = {}) {
  const made = await freshLeague({ managers: [ANN, BOB], maxTeams: 2, classic });
  const { t, leagueId, teams } = made;
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [...Object.values(ANNS), ...BOBS_PICKS]);
    if (classic) await setLines(ctx);
  });
  await changeEveryRules(t, leagueId, squadsOf(squadSize));
  await holdGameweeks(t, { next: NEXT });
  const steps = draftSteps(() => ({ t, leagueId }));
  await steps.start();
  let bobsNext = 0;
  const pickCount = async () => (await t.run((ctx) => ctx.db.query("draftPicks").collect())).length;
  /** Bob picks while the snake (Ann, Bob, Bob, Ann, Ann…) has him on the clock, until the draft is done. */
  const bobsTurns = async () => {
    // Two teams: picks 2 and 3 of every four are Bob's.
    while ((await pickCount()) < squadSize * teams.length && [1, 2].includes((await pickCount()) % 4)) await steps.pickAndWait(BOB, BOBS_PICKS[bobsNext++].playerId);
  };
  /** Ann drafts each in turn, Bob picking when it is his go. */
  const annDrafts = async (...codes: number[]) => {
    for (const code of codes) {
      await bobsTurns();
      await steps.pickAndWait(ANN, code);
    }
  };
  /** Ann picks `code` and undoes it in its 10 seconds, herself or by the commissioner. */
  const annPicksAndUndoes = async (code: number, by: "herself" | "commissioner") => {
    await bobsTurns();
    await steps.pick(ANN, code);
    if (by === "herself") await (await steps.as(ANN)).mutation(api.draft.pickWindow.undoMyPick, { leagueId });
    else await steps.commissionerUndo();
  };
  const lineup = () => t.run((ctx) => lineupInGameweek(ctx, leagueId, teams[0], NEXT));
  const storedRow = async () => (await t.run((ctx) => ctx.db.query("lineups").collect())).find((row) => row.teamId === teams[0])!;
  const squad = async () => (await t.run((ctx) => ctx.db.query("squadPlayers").collect())).filter((row) => row.teamId === teams[0]).map(({ playerId }) => playerId);
  /** Ann's lineup saved as her own, which no save mid-draft can do any more. */
  const annSaves = (lineup: FunctionArgs<typeof api.lineup.lineups.save>["lineup"]) =>
    savedOutsideTheDraft(t, leagueId, async () => (await steps.as(ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup }));
  /** Ann gives `code` another role on Tactics, which saves by itself: her lineup is her own now. */
  const annGivesAnotherRole = async (code: number, positions: Position[]) => {
    const held = await lineup();
    const cells = held.starters.map(({ area, lane }) => ({ area, lane }));
    const him = held.starters.find(({ playerId }) => playerId === code)!;
    const role = rolesFor(him, cells, positions).find(({ key }) => key !== him.role)!.key;
    const starters = held.starters.map((starter) => (starter.playerId === code ? { ...starter, role } : starter));
    await annSaves({ starters, bench: held.bench });
  };
  return { ...made, ...steps, leagueId, bobsTurns, annDrafts, annPicksAndUndoes, lineup, storedRow, squad, annSaves, annGivesAnotherRole, as: steps.as };
}

export const codesInOrder = (starters: readonly { playerId: number }[]) => starters.map(({ playerId }) => playerId).sort((one, other) => one - other);

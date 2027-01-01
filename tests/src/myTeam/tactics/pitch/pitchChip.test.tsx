// A starter's chip on the pitch (spec/05 What the pitch shows; #845): his area's colour and his role's
// short name (#2649). His matches in the gameweek being picked for are the Selection table's Next: two
// in a double gameweek and none in a blank one, each outlined until fixture difficulty is held (Craig,
// 6 Nov 2026: "Build now, colour later").

import { within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { roleIn } from "../../../../../convex/lineup/roles";
import { difficultyNotRatedWords, nextFixtureShort } from "../../../../../src/shared/match/words";
import { pitchChipOf } from "../../../../../src/myTeam/tactics/pitch/pitchChip";
import { blankWeekWords } from "../../../../../src/myTeam/tactics/words";
import { starsLabel } from "../../../../../src/ui/StarRating";
import { ARSENAL, CHELSEA } from "../../../../support/convex/footballRows.harness";
import { SAKA, squadOf } from "../../../../support/src/squadTab.harness";
import { openTactics, TACTICS_GAMEWEEK } from "../../../../support/src/tactics.harness";
import { blockOf, openedPitch, rowOf, SALIBA, SALIBAS_CELL, SAVED, SQUAD, STARTERS } from "../../../../support/src/tacticsScreen.harness";

const match = (gameweek: number, day: number | null, opponent: typeof ARSENAL, home: boolean) => ({ gameweek, kickoff: day === null ? null : day * 86_400_000, opponent, home });
const DOUBLE = [match(TACTICS_GAMEWEEK, 1, CHELSEA, true), match(TACTICS_GAMEWEEK, 4, ARSENAL, false), match(TACTICS_GAMEWEEK + 1, 8, CHELSEA, false)];
/** The pitch opened with Saliba's club playing `schedule`. */
const openedWith = (schedule: ReturnType<typeof match>[]) => openedPitch({ tactics: SAVED, squad: squadOf([{ ...SAKA, code: SALIBA.playerCode, nextFixtures: [], schedule }]) });
const HOME_TO_CHELSEA = nextFixtureShort(CHELSEA.shortName, true);
const AWAY_AT_ARSENAL = nextFixtureShort(ARSENAL.shortName, false);

describe("a starter's chip", () => {
  it("carries his slot's position, and his role's short name and name (#2649)", () => {
    const role = roleIn(SALIBAS_CELL, "ballPlayingDefender");
    expect(pitchChipOf(SALIBAS_CELL, role.key, ["CB"])).toMatchObject({ position: "CB", shortName: "Ball-playing centre-back", roleName: role.name });
  });

  it("names the number 10 as managers say it, No. 10, never N10 (SPEC.md Glossary, role; #2649)", () => {
    expect(pitchChipOf({ area: "attackingMidfield", lane: "centre" }, "numberTen", ["CAM"])).toMatchObject({ position: "CAM", shortName: "No. 10", roleName: "Number 10" });
  });

  it("plays the slot's first role where he was given none", () => {
    expect(pitchChipOf(SALIBAS_CELL, undefined, ["CB"])).toMatchObject({ shortName: roleIn(SALIBAS_CELL, undefined).shortName });
  });
});

describe("the chip on the pitch", () => {
  it("draws the short name in his area's colour, with no stars and no opponent until a man is picked up", async () => {
    const role = roleIn(STARTERS[1], undefined);
    const squad = SQUAD.map((player) => (player === SALIBA ? { ...player, stars: [{ area: "defence" as const, role: role.key, stars: 4 }] } : player));
    await openedPitch({ tactics: openTactics({ ...SAVED, squad }), squad: squadOf([{ ...SAKA, code: SALIBA.playerCode, schedule: DOUBLE }]) });
    const block = within(blockOf(SALIBA, SALIBAS_CELL));

    expect(block.getByTitle(role.name).className).toContain("bg-area-defence");
    expect(block.queryByRole("img", { name: starsLabel(role.name, 4) })).toBeNull();
    expect(block.queryByText(HOME_TO_CHELSEA)).toBeNull();
  });
});

describe("his Next in the Selection table", () => {
  it("shows both opponents in a double gameweek, each filled, with difficulty still to come, and none from the next gameweek", async () => {
    await openedWith(DOUBLE);
    const row = within(rowOf(SALIBA));
    for (const short of [HOME_TO_CHELSEA, AWAY_AT_ARSENAL]) {
      const opponent = row.getByText(short);
      expect(opponent.className).toContain("bg-difficulty");
      expect(opponent.getAttribute("title")).toMatch(new RegExp(`${difficultyNotRatedWords}$`));
    }
    expect(row.queryByText(nextFixtureShort(CHELSEA.shortName, false))).toBeNull();
  });

  it("names both opponents of a double gameweek with neither kickoff set, though his next matches hold neither (S05.63)", async () => {
    const errors = vi.spyOn(console, "error");
    await openedWith([match(TACTICS_GAMEWEEK, null, CHELSEA, true), match(TACTICS_GAMEWEEK, null, ARSENAL, false)]);
    const row = within(rowOf(SALIBA));
    expect(row.getByText(HOME_TO_CHELSEA)).toBeTruthy();
    expect(row.getByText(AWAY_AT_ARSENAL)).toBeTruthy();
    // Two matches with no kickoff are still two: React warns of a key they share.
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("says a blank gameweek is one", async () => {
    await openedWith([match(TACTICS_GAMEWEEK + 1, 8, CHELSEA, false)]);
    const row = within(rowOf(SALIBA));
    expect(row.getByTitle(blankWeekWords)).toBeTruthy();
    expect(row.queryByText(nextFixtureShort(CHELSEA.shortName, false))).toBeNull();
  });
});

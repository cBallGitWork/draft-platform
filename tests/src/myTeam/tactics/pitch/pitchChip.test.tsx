// A starter's block on the pitch (spec/05 What the pitch shows; #845): his slot's label over his next
// match, his role for screen readers (Craig, 1 Jan 2027: "Yes, build the fewer rows and merge it").
// His matches in the gameweek being picked for are the Selection table's Next too: two
// in a double gameweek and none in a blank one, each outlined until fixture difficulty is held (Craig,
// 6 Nov 2026: "Build now, colour later").

import { within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { roleIn } from "../../../../../convex/lineup/roles";
import { readingInAll } from "../../../../support/src/clubCode";
import { difficultyNotRatedWords, nextFixtureShort } from "../../../../../src/shared/match/words";
import { pitchChipOf } from "../../../../../src/myTeam/tactics/pitch/pitchChip";
import { againstClubsWords, blankWeekWords } from "../../../../../src/myTeam/tactics/words";
import { noFigureWords } from "../../../../../src/shared/words";
import { starsLabel } from "../../../../../src/ui/StarRating";
import { ARSENAL, CHELSEA } from "../../../../support/convex/footballRows.harness";
import { SAKA, squadOf } from "../../../../support/src/squadTab.harness";
import { openTactics, TACTICS_GAMEWEEK } from "../../../../support/src/tactics.harness";
import { blockOf, openedPitch, rowOf, SALIBA, SALIBAS_CELL, SAVED, SQUAD, STARTERS } from "../../../../support/src/tacticsScreen.harness";

const match = (gameweek: number, day: number | null, opponent: typeof ARSENAL, home: boolean) => ({ gameweek, kickoff: day === null ? null : day * 86_400_000, opponent, home });
const DOUBLE = [match(TACTICS_GAMEWEEK, 1, CHELSEA, true), match(TACTICS_GAMEWEEK, 4, ARSENAL, false), match(TACTICS_GAMEWEEK + 1, 8, CHELSEA, false)];
/** The pitch opened with Saliba's club playing `schedule`. */
const openedWith = (schedule: ReturnType<typeof match>[]) => openedPitch({ tactics: SAVED, squad: squadOf([{ ...SAKA, playerId: SALIBA.playerId, nextFixtures: [], schedule }]) });
const HOME_TO_CHELSEA = nextFixtureShort(CHELSEA.shortName, true);
const AWAY_AT_ARSENAL = nextFixtureShort(ARSENAL.shortName, false);

describe("a starter's chip", () => {
  it("carries his slot's label, and his role's name (#2649)", () => {
    const role = roleIn(SALIBAS_CELL, "ballPlayingDefender");
    expect(pitchChipOf(SALIBAS_CELL, role.key, ["CB"])).toEqual({ slotLabel: "CB", roleName: role.name });
  });

  it("names the number 10 in full, never N10 (SPEC.md Glossary, role; #2649)", () => {
    expect(pitchChipOf({ area: "attackingMidfield", lane: "centre" }, "numberTen", ["CAM"])).toEqual({ slotLabel: "CAM", roleName: "Number 10" });
  });

  it("plays the slot's first role where he was given none", () => {
    expect(pitchChipOf(SALIBAS_CELL, undefined, ["CB"])).toMatchObject({ roleName: roleIn(SALIBAS_CELL, undefined).name });
  });
});

describe("the chip on the pitch", () => {
  it("S05.63 draws both his matches in a double gameweek in his role's place, with no stars until a man is picked up", async () => {
    const role = roleIn(STARTERS[1], undefined);
    const squad = SQUAD.map((player) => (player === SALIBA ? { ...player, stars: [{ area: "defence" as const, role: role.key, stars: 4 }] } : player));
    await openedPitch({ tactics: openTactics({ ...SAVED, squad }), squad: squadOf([{ ...SAKA, playerId: SALIBA.playerId, schedule: DOUBLE }]) });
    const block = within(blockOf(SALIBA, SALIBAS_CELL));

    expect(block.getByText(readingInAll(`${HOME_TO_CHELSEA}, ${AWAY_AT_ARSENAL}`))).toBeTruthy();
    // The codes are on his button, so a tap picks him up; the clubs' names are in what it's called (S12.113).
    expect(blockOf(SALIBA, SALIBAS_CELL).getAttribute("aria-label")).toContain(againstClubsWords([CHELSEA.name, ARSENAL.name]));
    expect(blockOf(SALIBA, SALIBAS_CELL).textContent).not.toContain(role.shortName);
    expect(block.queryByRole("img", { name: starsLabel(role.name, 4) })).toBeNull();
  });

  it("S05.63 draws a dash in a blank gameweek, never the next one's match", async () => {
    await openedWith([match(TACTICS_GAMEWEEK + 1, 8, CHELSEA, false)]);
    const block = within(blockOf(SALIBA, SALIBAS_CELL));
    expect(block.getByTitle(blankWeekWords).textContent).toBe(noFigureWords);
    expect(block.queryByText(nextFixtureShort(CHELSEA.shortName, false))).toBeNull();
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

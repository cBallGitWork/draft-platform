// A starter's chip on the pitch (spec/05 What the pitch shows; #845): his area's colour, his role's
// short name (#2649) and his stars for it, and his opponents this gameweek, two in a double gameweek and none in
// a blank one, each outlined until fixture difficulty is held (Craig, 6 Nov 2026: "Build now,
// colour later").

import { within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { roleIn } from "../../../../../convex/lineup/roles";
import { NO_DATA } from "../../../../../convex/stars/starsShape";
import { difficultyNotRatedWords, nextFixtureShort } from "../../../../../src/myTeam/squad/words";
import { pitchChipOf } from "../../../../../src/myTeam/tactics/pitch/pitchChip";
import { starsLabel } from "../../../../../src/ui/StarRating";
import { ARSENAL, CHELSEA } from "../../../../support/convex/footballRows.harness";
import { SAKA, squadOf } from "../../../../support/src/squadTab.harness";
import { openTactics, TACTICS_GAMEWEEK } from "../../../../support/src/tactics.harness";
import { blockOf, openedPitch, SALIBA, SALIBAS_CELL, SAVED, SQUAD, STARTERS } from "../../../../support/src/tacticsScreen.harness";

const match = (gameweek: number, day: number | null, opponent: typeof ARSENAL, home: boolean) => ({ gameweek, kickoff: day === null ? null : day * 86_400_000, opponent, home });
const DOUBLE = [match(TACTICS_GAMEWEEK, 1, CHELSEA, true), match(TACTICS_GAMEWEEK, 4, ARSENAL, false), match(TACTICS_GAMEWEEK + 1, 8, CHELSEA, false)];
const chipWith = (schedule: ReturnType<typeof match>[] | null | undefined) =>
  pitchChipOf({ cell: SALIBAS_CELL, role: undefined, player: { stars: [] }, season: schedule && { schedule }, gameweek: TACTICS_GAMEWEEK });

describe("a starter's chip", () => {
  it("carries his slot's position, his role's short name and name, and his stars for it (#2649)", () => {
    const role = roleIn(SALIBAS_CELL, "ballPlayingDefender");
    const chip = pitchChipOf({ cell: SALIBAS_CELL, role: role.key, player: { stars: [{ area: "defence", role: role.key, stars: 3.5 }] }, season: null, gameweek: TACTICS_GAMEWEEK });
    expect(chip).toMatchObject({ position: "CB", shortName: "Ball-playing centre-back", roleName: role.name, stars: 3.5 });
  });

  it("names the number 10 as managers say it, No. 10, never N10 (SPEC.md Glossary, role; #2649)", () => {
    const chip = pitchChipOf({ cell: { area: "attackingMidfield", lane: "centre" }, role: "numberTen", player: { stars: [] }, season: null, gameweek: TACTICS_GAMEWEEK });
    expect(chip).toMatchObject({ position: "CAM", shortName: "No. 10", roleName: "Number 10" });
  });

  it("plays the slot's first role, with no stars, where he was given none", () => {
    expect(chipWith(null)).toMatchObject({ shortName: roleIn(SALIBAS_CELL, undefined).shortName, stars: NO_DATA });
  });

  it("shows both opponents in a double gameweek, soonest first, and none from the next gameweek", () => {
    expect(chipWith(DOUBLE).opponents?.map(({ opponent }) => opponent.code)).toEqual([CHELSEA.code, ARSENAL.code]);
  });

  it("shows a match whose kickoff isn't set yet (S05.63)", () => {
    expect(chipWith([match(TACTICS_GAMEWEEK, null, CHELSEA, true)]).opponents?.map(({ opponent }) => opponent.code)).toEqual([CHELSEA.code]);
  });

  it("shows none in a blank gameweek, none where the read holds no row for him, and waits while it loads", () => {
    expect(chipWith([match(TACTICS_GAMEWEEK + 1, 8, CHELSEA, false)]).opponents).toEqual([]);
    expect(chipWith(null).opponents).toEqual([]);
    expect(chipWith(undefined).opponents).toBeUndefined();
  });
});

describe("the chip on the pitch", () => {
  it("names both opponents of a double gameweek with neither kickoff set, though his next matches hold neither (S05.63)", async () => {
    const schedule = [match(TACTICS_GAMEWEEK, null, CHELSEA, true), match(TACTICS_GAMEWEEK, null, ARSENAL, false)];
    const errors = vi.spyOn(console, "error");
    await openedPitch({ tactics: SAVED, squad: squadOf([{ ...SAKA, code: SALIBA.playerCode, nextFixtures: [], schedule }]) });
    const block = within(blockOf(SALIBA, SALIBAS_CELL));
    expect(block.getByText(nextFixtureShort(CHELSEA.shortName, true))).toBeTruthy();
    expect(block.getByText(nextFixtureShort(ARSENAL.shortName, false))).toBeTruthy();
    // Two matches with no kickoff are still two: React warns of a key they share.
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("draws the short name in his area's colour, his stars, and each opponent this gameweek outlined, difficulty still to come", async () => {
    const role = roleIn(STARTERS[1], undefined);
    const squad = SQUAD.map((player) => (player === SALIBA ? { ...player, stars: [{ area: "defence" as const, role: role.key, stars: 4 }] } : player));
    await openedPitch({ tactics: openTactics({ ...SAVED, squad }), squad: squadOf([{ ...SAKA, code: SALIBA.playerCode, schedule: DOUBLE }]) });
    const block = within(blockOf(SALIBA, SALIBAS_CELL));

    expect(block.getByTitle(role.name).className).toContain("bg-area-defence");
    expect(block.getByRole("img", { name: starsLabel(role.name, 4) })).toBeTruthy();
    const opponents = [nextFixtureShort(CHELSEA.shortName, true), nextFixtureShort(ARSENAL.shortName, false)].map((short) => block.getByText(short));
    for (const opponent of opponents) {
      expect(opponent.className).toContain("border-muted");
      expect(opponent.getAttribute("title")).toMatch(new RegExp(`${difficultyNotRatedWords}$`));
    }
    expect(block.queryByText(nextFixtureShort(CHELSEA.shortName, false))).toBeNull();
  });
});

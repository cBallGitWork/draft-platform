import { expect, test } from "vitest";
import { rulesChangedBody } from "../../../convex/rules/rulesLetterWords";
import type { LeagueEvent } from "../../../convex/schema";

// What a rule change's letter says changed, from what to what (#3798): a line for each setting
// League settings shows, so a manager needn't open the settings to learn what moved.

const changed = (event: Omit<Extract<LeagueEvent, { kind: "rulesChanged" }>, "kind" | "fromGameweek">) =>
  rulesChangedBody({ kind: "rulesChanged", fromGameweek: 9, ...event }, "Ann");

test("S16.5: a rule change's letter says each setting it changed, from what to what", () => {
  const body = changed({
    changed: ["format", "deadline", "tieBreaks", "squad"],
    was: { format: "headToHead", deadline: { minutesBeforeFirstKickoff: 90 }, tieBreaks: ["pointsFor", "headToHead"], squadMaximum: null, maxPerClub: 3 },
    now: { format: "totalPoints", deadline: { minutesBeforeFirstKickoff: 60 }, tieBreaks: ["headToHead", "pointsFor"], squadMaximum: 18, maxPerClub: null },
  });

  expect(body.split("\n")).toEqual([
    "Ann changed the league's format, deadline, tie-breaks and squad limits, from gameweek 9.",
    "",
    "The format changes from head-to-head to total points.", // one-home-ok: pins the exact words a manager reads
    "The deadline changes from 90 minutes to 60 minutes before the first kick-off.", // one-home-ok: pins the exact words a manager reads
    "The tie-break order changes from points for, then head-to-head to head-to-head, then points for.", // one-home-ok: pins the exact words a manager reads
    "The most players in a squad changes from no limit to 18.", // one-home-ok: pins the exact words a manager reads
    "The most players from one club changes from 3 to no limit.", // one-home-ok: pins the exact words a manager reads
  ]);
});

test("S16.5: names only the fields and areas of a setting that changed", () => {
  const limit = { minimum: 0, maximum: 3 };
  const areas = { goalkeeper: limit, defence: limit, defensiveMidfield: limit, midfield: limit, attackingMidfield: limit, attack: limit };
  const body = changed({
    changed: ["areaLimits", "draft", "waivers"],
    was: {
      areaLimits: areas,
      draft: { pickSeconds: 90, timeoutsBeforeAutoPick: null, undrafted: "waivers" },
      waivers: { runs: [{ day: "tuesday", hour: 23, minute: 0 }], order: "reverseStandings" },
    },
    now: {
      areaLimits: { ...areas, defence: { minimum: 3, maximum: 3 } },
      draft: { pickSeconds: 3600, timeoutsBeforeAutoPick: 2, undrafted: "waivers" },
      waivers: { runs: [{ day: "tuesday", hour: 23, minute: 0 }], order: "rotating" },
    },
  });

  expect(body.split("\n").slice(2)).toEqual([
    "The fewest defenders starting changes from 0 to 3.",
    "The time for each pick changes from 90 seconds to an hour.", // one-home-ok: pins the exact words a manager reads
    "Auto-pick changes from never to after 2 missed picks.",
    "The bid order changes from reverse table order to rolling.", // one-home-ok: pins the exact words a manager reads
  ]);
});

test("S16.5: a letter filed before it told from what to what still names the parts", () => {
  expect(changed({ changed: ["presets"] })).toBe("Ann changed the league's formations, from gameweek 9.");
});

test("S16.5: a classic league's letter names each position whose limit changed (S22.9)", () => {
  const limit = { minimum: 1, maximum: 3 };
  const lineLimits = { GK: limit, DEF: limit, CM: limit, AM: limit, FWD: limit };
  const body = changed({
    changed: ["lineLimits"],
    was: { lineLimits },
    now: { lineLimits: { ...lineLimits, DEF: { minimum: 3, maximum: 5 } } },
  });

  expect(body.split("\n")).toEqual([
    "Ann changed the league's limits for each position, from gameweek 9.", // one-home-ok: pins the exact words a manager reads
    "",
    "The fewest DEF starting changes from 1 to 3.", // one-home-ok: pins the exact words a manager reads
    "The most DEF starting changes from 3 to 5.", // one-home-ok: pins the exact words a manager reads
  ]);
});

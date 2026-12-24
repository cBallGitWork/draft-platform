import { expect, test } from "vitest";
import { rulesChangedBody } from "../../../convex/mail/rulesLetterWords";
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
    "The format changes from head-to-head to total points.",
    "The deadline changes from 90 minutes to 60 minutes before the first kick-off.",
    "The tie-break order changes from points for, then head-to-head to head-to-head, then points for.",
    "The biggest squad changes from no limit to 18 players.",
    "The most from one club changes from 3 players to no limit.",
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
    "The time for each pick changes from 90 seconds to an hour.",
    "Auto-pick changes from never to after 2 missed picks.",
    "The waiver order changes from reverse table order to rotating.",
  ]);
});

test("S16.5: a letter filed before it told from what to what still names the parts", () => {
  expect(changed({ changed: ["presets"] })).toBe("Ann changed the league's formations, from gameweek 9.");
});

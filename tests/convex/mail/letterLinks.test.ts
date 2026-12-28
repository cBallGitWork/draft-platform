import { expect, test } from "vitest";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { eventLink, kindLink } from "../../../convex/mail/letterLinks";

// Where each kind of letter links when its filer names nowhere of its own (S16.12).

test("S16.12: a lineup links to Tactics, a position to the squad, the draft to the draft room, a patch to the patch notes, waivers to Transactions", () => {
  expect(kindLink("lineup")).toEqual({ to: "tactics" });
  expect(kindLink("positions")).toEqual({ to: "squad" });
  expect(kindLink("draft")).toEqual({ to: "draft" });
  expect(kindLink("patch")).toEqual({ to: "patchNotes" });
  expect(kindLink("waivers")).toEqual({ to: "transactions" });
});

test("S16.12: a fixture swap links to the table", () => {
  const league = { _id: "league-1" } as Doc<"leagues">;
  expect(eventLink({ kind: "fixturesSwapped", gameweek: 9, swapped: [], games: [] }, league)).toEqual({ to: "table" });
});

test("S16.10: a new most teams links to Your leagues, where every manager sees it", () => {
  const league = { _id: "league-1" } as Doc<"leagues">;
  expect(eventLink({ kind: "maxTeamsChanged", from: 10, to: 12 }, league)).toEqual({ to: "leagues" });
});

test("S16.10: a rule change links to League settings on the first tab holding a part it changed, or on its first tab (#3798)", () => {
  const league = { _id: "league-1" } as Doc<"leagues">;
  const changing = (changed: string[]) => eventLink({ kind: "rulesChanged", fromGameweek: 9, changed }, league);
  expect(changing(["presets", "waivers", "trades"])).toEqual({ to: "settings", leagueId: league._id, tab: "waivers" });
  expect(changing(["squad"])).toEqual({ to: "settings", leagueId: league._id, tab: "squad" });
  expect(changing(["deadline"])).toEqual({ to: "settings", leagueId: league._id, tab: "fixtures" });
  expect(changing(["instructions"])).toEqual({ to: "settings", leagueId: league._id });
});

test("S12.33: a letter asking for a team's colours links to Team settings, and a result to the table when it names no matchup", () => {
  expect(kindLink("colours")).toEqual({ to: "teamSettings" });
  expect(kindLink("result")).toEqual({ to: "table" });
});

test("S16.10: a squad move the commissioner made links to Home's News, which lists every team's moves (#4137)", () => {
  expect(kindLink("assigned")).toEqual({ to: "news" });
});

test("S16.10: a gameweek used or not, and the scoring start, link to League rules' Fixtures tab (#4137)", () => {
  const league = { _id: "league-1" } as Doc<"leagues">;
  expect(eventLink({ kind: "gameweekUsed", gameweek: 9, used: false }, league)).toEqual({ to: "settings", leagueId: league._id, tab: "fixtures" });
  expect(eventLink({ kind: "scoringStartSet", from: null, to: 3 }, league)).toEqual({ to: "settings", leagueId: league._id, tab: "fixtures" });
});

test("S16.10: a points change links to the table its points count in, as a moved match does (#4137)", () => {
  const league = { _id: "league-1" } as Doc<"leagues">;
  const match = { playerCode: 7, playerName: "Saka", fixtureCode: 70, matchName: "Arsenal v Spurs", gameweek: 9 };
  expect(eventLink({ kind: "pointsOverridden", ...match, from: 2, to: 5, reason: "Assist missed", teams: [] }, league)).toEqual({ to: "table" });
  expect(eventLink({ kind: "pointsOverrideRemoved", ...match, from: 5, to: 2, teams: [] }, league)).toEqual({ to: "table" });
  const team = { kind: "teamPointsOverridden", teamId: "team-1" as Id<"teams">, teamName: "Rovers", gameweek: 9, from: 40, to: 44, reason: "Late sub" } as const;
  expect(eventLink(team, league)).toEqual({ to: "table" });
  expect(eventLink({ kind: "matchAbandoned", fixtureCode: 70, matchName: "Arsenal v Spurs", gameweek: 9, abandoned: true, overridesRemoved: [] }, league)).toEqual({ to: "table" });
});

test("S16.10: a scout back with no report links to Scouting, where the Scouts panel shows him free, and a commissioner's own message has no link (#4137)", () => {
  expect(kindLink("scout")).toEqual({ to: "scouting" });
  expect(kindLink("commissioner")).toBeUndefined();
});

import { expect, test } from "vitest";
import type { Doc } from "../../../convex/_generated/dataModel";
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

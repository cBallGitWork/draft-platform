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

test("S12.33: a letter asking for a team's colours links to Team settings, and a result to the table when it names no matchup", () => {
  expect(kindLink("colours")).toEqual({ to: "teamSettings" });
  expect(kindLink("result")).toEqual({ to: "table" });
});

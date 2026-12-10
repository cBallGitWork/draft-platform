// The admin's list of FPL matches no Sportmonks match is linked to (#3162), what the matches switch
// waits on (Craig, 12 Nov 2026, on #1423: "Wait for every link"). The link run itself:
// fplLinksSync.test.ts.

import { expect, test } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { bothFeedsHeld, pastMatchesHeld } from "../../../support/convex/sportmonks.harness";
import { freshConvex } from "../../../support/convex/test.harness";
import { CLUB_CODE } from "../../../support/recorded/fpl.payloads";

const RAN_AT = Date.parse("2026-11-12T06:00:00Z");
const links = internal.football.sportmonks.fplLinksSync;
const unlinkedMatches = internal.football.sportmonks.savedMatchCodes.unlinkedMatches;

test("S14.16: a past season's FPL match no Sportmonks match links to is on the admin's list, with its clubs and kickoff, till he links it by hand", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);
  // Sportmonks has it an hour later than FPL, so the link run can't tie the two.
  await pastMatchesHeld(t, { fplCode: 9001, sportmonksCode: 8001, sportmonksMoved: 60 * 60_000 });
  expect(await t.query(unlinkedMatches, {})).toHaveLength(4);

  await t.mutation(links.link, { ranAt: RAN_AT });
  expect(await t.query(unlinkedMatches, {})).toEqual([
    { fplCode: 9001, homeClubCode: CLUB_CODE.arsenal, awayClubCode: CLUB_CODE.manCity, kickoff: Date.parse("2025-12-06T15:00:00Z") },
  ]);

  await t.mutation(links.linkByHand, { kind: "match", code: 8001, fplCode: 9001 });
  expect(await t.query(unlinkedMatches, {})).toEqual([]);
});

test("S14.16: an FPL match Sportmonks doesn't hold at all stays on the admin's list after the link run", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);
  await pastMatchesHeld(t, { fplCode: 9001 });

  await t.mutation(links.link, { ranAt: RAN_AT });
  expect((await t.query(unlinkedMatches, {})).map(({ fplCode }) => fplCode)).toEqual([9001]);
});

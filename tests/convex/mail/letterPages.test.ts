import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { mailRefusals } from "../../../convex/mail/mail";
import { LETTERS_SHOWN } from "../../../convex/mail/mailLimits";
import { ANN, BOB, LEAGUE_NAME, TEST_LEAGUE_TEAMS, actingAs, adminCreatesLeague, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// Mail's Older (docs/design/approved/mail/: "the next page of letters"): each page LETTERS_SHOWN
// letters, the next starting just past the last one shown, so paging down reads every letter once,
// in Mail's order.

let t: TestConvex;
let leagueId: Id<"leagues">;
let otherLeague: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague());
  otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other");
});

/** Files `count` letters to Ann, two to each moment so a page can end between two filed together,
 *  each third from the site, each fifth from the other league, the rest from the league. */
const fileLetters = (count: number) =>
  t.run(async (ctx) => {
    for (let letter = 0; letter < count; letter += 1) {
      const from = letter % 3 === 0 ? {} : letter % 5 === 0 ? { leagueId: otherLeague, leagueName: "Other" } : { leagueId, leagueName: LEAGUE_NAME };
      await ctx.db.insert("letters", { to: ANN, at: 1_000_000 + Math.floor(letter / 2), subject: `Letter ${letter}`, body: "Hello", ...from });
    }
  });

/** Every page of Ann's letters in `leagueId` (every league's with none), Older after Older until a
 *  page comes back empty. */
async function everyPage(inLeague?: Id<"leagues">) {
  const ann = await actingAs(t, ANN);
  const pages: string[][] = [];
  let before: Id<"letters"> | undefined;
  for (;;) {
    const page = await ann.query(api.mail.mail.letters, { ...(inLeague && { leagueId: inLeague }), ...(before && { before }) });
    if (page.length === 0) return pages;
    pages.push(page.map((letter) => letter.subject));
    before = page.at(-1)!.letterId;
  }
}

/** Ann's letters as Mail lists them, newest first, the later filed first in one moment. */
const newestFirst = async (kept: (letter: { leagueId?: Id<"leagues"> }) => boolean) =>
  (await t.run((ctx) => ctx.db.query("letters").collect()))
    .filter((letter) => letter.to === ANN && kept(letter))
    .sort((a, b) => b.at - a.at || b._creationTime - a._creationTime)
    .map((letter) => letter.subject);

test(`S16.1: Older pages down the league's letters and the site's, merged newest first, ${LETTERS_SHOWN} a page, each letter once`, async () => {
  await fileLetters(2 * LETTERS_SHOWN + 41);
  const pages = await everyPage(leagueId);

  expect(pages.map((page) => page.length)).toEqual([LETTERS_SHOWN, LETTERS_SHOWN, expect.any(Number)]);
  expect(pages.flat()).toEqual(await newestFirst((letter) => letter.leagueId !== otherLeague));
});

test("S16.1: someone in no league pages down every league's letters the same way", async () => {
  await fileLetters(LETTERS_SHOWN + 7);
  const pages = await everyPage();

  expect(pages.map((page) => page.length)).toEqual([LETTERS_SHOWN, 7]);
  expect(pages.flat()).toEqual(await newestFirst(() => true));
});

test("a page under someone else's letter is refused", async () => {
  await fileLetters(1);
  const [annsLetter] = await (await actingAs(t, ANN)).query(api.mail.mail.letters, {});
  await expectRefused((await actingAs(t, BOB)).query(api.mail.mail.letters, { leagueId, before: annsLetter.letterId }), mailRefusals.noLetter);
});

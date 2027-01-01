import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { FIRST_GUIDE } from "../../../convex/guide/firstEntries";
import { DRAFTED_BEFORE } from "../../../convex/migrations/guideDraftedTexts";
import { BIDS_SETTLE_TITLE, STAT_POINTS_WORDS } from "../../../src/shared/words";
import { actingAs, ANN, type TestConvex } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";

// #4052, #4258, #4262: a Guide loaded before Claude's drafted words changed gets today's, and the
// admin's own words stay (S23.12).

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
});

const load = () => t.mutation(internal.migrations.guideFirstEntries.addFirstEntries, {});
const migrate = () => t.mutation(internal.migrations.guideDraftedTexts.bringUpToDate, {});

/** What the run did with each entry, by its title. */
const did = async () => Object.fromEntries((await migrate()).map((each) => [each.title, each.did]));

async function entryIdOf(title: string) {
  const entries = (await (await actingAs(t, ANN)).query(api.guide.guide.list, {})).flatMap((section) => section.entries);
  const entry = entries.find((each) => each.title === title);
  if (entry === undefined || !("entryId" in entry)) throw new Error(`No entry titled ${title}`);
  return entry.entryId;
}

const write = async (title: string, text: string, newTitle = title) =>
  (await asAdmin(t)).mutation(api.guide.guide.editEntry, { entryId: await entryIdOf(title), title: newTitle, text });

/** The entry's text as a manager opens it. */
const read = async (title: string) => (await actingAs(t, ANN)).query(api.guide.entryTexts.entryText, { entry: { entryId: await entryIdOf(title) } });

const lastLine = (text: string | null | undefined) => text?.split("\n\n").at(-1);

const EVERY_OLD_TEXT = DRAFTED_BEFORE.flatMap(({ title, was }) => was.map((text, version) => ({ title, version, text })));

test.each(EVERY_OLD_TEXT)("S23.12: $title, still on its old drafted words (version $version), gets today's", async ({ title, text }) => {
  await load();
  await write(title, text);

  expect((await did())[title]).toBe("changed");

  const today = FIRST_GUIDE.flatMap(({ entries }) => entries).find((entry) => entry.title === title)?.text;
  expect(await read(title)).toBe(today);
  expect((await did())[title]).toBe("up to date already");
});

test("S23.12: Roles gains its line on the league's Rules, and Stat points sends managers to the Scoring tab", async () => {
  await load();
  for (const { title, was } of DRAFTED_BEFORE) await write(title, was[0]);
  expect(lastLine(await read(STAT_POINTS_WORDS))).toBe("Which stats count in your league, and for how many, is on [Rules].");

  await migrate();

  expect(lastLine(await read("Roles"))).toBe("Whether your league plays roles is in its [Rules].");
  expect(lastLine(await read(STAT_POINTS_WORDS))).toBe("The Table page's [Scoring] tab shows which stats count in your league and what each is worth.");
});

/** The first paragraph of an entry, as a manager opens it. */
const firstLine = (text: string | null | undefined) => text?.split("\n\n")[0];

const SCORING_CHANGES = "Scoring changes"; // one-home-ok: the Guide entry's title, which the patch notes link only shares by chance

/** The words an entry was first drafted with. */
function firstDraftOf(title: string) {
  const was = DRAFTED_BEFORE.find((each) => each.title === title)?.was[0];
  if (was === undefined) throw new Error(`No old text for ${title}`);
  return was;
}

test("S04.2, S08.7: a held Trades entry, still saying any mix of players and picks, says one pick for one pick before the draft and players after it", async () => {
  await load();
  await write("Trades and trade review", firstDraftOf("Trades and trade review"));

  await migrate();

  expect(firstLine(await read("Trades and trade review"))).toBe(
    "Before your draft starts, you can trade one pick for one pick, and nothing else. Once the draft is over, you trade players for players. The other team can accept, turn it down or send a counter-offer.",
  );
});

test("S23.12: a held Leaders entry, still promising a period, says it ranks the league's teams by season total and sends managers to the Players tab", async () => {
  await load();
  await write("Leaders", firstDraftOf("Leaders"));

  await migrate();

  expect(await read("Leaders")).toBe(
    "Leaders ranks your league's teams by their season total in the stat you pick. To see how players have done lately, use the Players tab and pick a Period.",
  );
});

test("S14.39: a held Scoring changes entry, still saying any change gets seven days' notice, says a fix applies at once to the gameweek under way", async () => {
  await load();
  await write(SCORING_CHANGES, firstDraftOf(SCORING_CHANGES));

  await migrate();

  expect(firstLine(await read(SCORING_CHANGES))).toBe(
    "A change to the site's scoring is announced seven days before it starts, saying what changes and why. A mistake in a value is fixed at once instead. The fix counts for the whole gameweek under way, including matches already played. Gameweeks already finished stay as they were.",
  );
});

test("S23.12: the admin's own words stay, even one word off the old draft, and the other entries still change", async () => {
  await load();
  for (const { title, was } of DRAFTED_BEFORE) await write(title, was[0]);
  const own = `${await read("Roles")} Ask Craig.`;
  await write("Roles", own);

  expect(await did()).toEqual({
    "Table tie-breaks": "changed",
    Roles: "left as the admin wrote it",
    "Auto-subs": "changed",
    [STAT_POINTS_WORDS]: "changed",
    "The deadline": "changed",
    [BIDS_SETTLE_TITLE]: "changed",
    "Trades and trade review": "changed",
    Leaders: "changed",
    [SCORING_CHANGES]: "changed",
  });
  expect(await read("Roles")).toBe(own);
});

test("S23.12: a Guide loaded with today's words is left alone, and an entry it doesn't hold is named, not added", async () => {
  expect(new Set(Object.values(await did()))).toEqual(new Set(["no entry with this title"]));
  expect(await (await actingAs(t, ANN)).query(api.guide.guide.list, {})).toEqual([]);

  await load();
  await write(STAT_POINTS_WORDS, "Craig's words.", "Points");
  expect(await did()).toEqual({
    "Table tie-breaks": "up to date already",
    Roles: "up to date already",
    "Auto-subs": "up to date already",
    [STAT_POINTS_WORDS]: "no entry with this title",
    "The deadline": "up to date already",
    [BIDS_SETTLE_TITLE]: "up to date already",
    "Trades and trade review": "up to date already",
    Leaders: "up to date already",
    [SCORING_CHANGES]: "up to date already",
  });
  expect(await read("Points")).toBe("Craig's words.");
});

// The link run's look-up of a saved man no Premier League squad holds (S20.36; Craig, 11 Dec 2026,
// on #3426: "Look them up"): Sportmonks' player search by his name, confirmed by his date of birth.
// The link run itself: fplLinksSync.test.ts; the unlinked saved list: savedPlayerCodes.test.ts.

import { expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { playerSearchUrl } from "../../../../convex/football/sportmonks/sportmonks";
import { fakeFetch, freshConvex, MADE_UP_CODES, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { fakeSportmonks, premierLeagueOn, useSportmonks } from "../../../support/convex/sportmonks.harness";
import { SM_SEARCH, sportmonksPlayerSearch } from "../../../support/recorded/sportmonks.payloads";

useSportmonks();

const RAN_AT = Date.parse("2026-12-11T06:00:00Z");
/** FPL's code for Ollie Watkins, saved in a past season, and for a man named nowhere Sportmonks finds. */
const [WATKINS, NOBODY] = [MADE_UP_CODES + 1, MADE_UP_CODES + 2];

/** A man saved in a past season, on the unlinked saved list. */
async function savedLeftMan(t: TestConvex, playerCode: number, fullName: string, birthDate: string) {
  await t.run(async (ctx) => {
    await ctx.db.insert("pastSeasonPlayers", { season: 2025, playerCode, shortName: fullName.split(" ").at(-1)!, fullName, club: "Aston Villa", birthDate });
    await ctx.db.insert("unlinkedSavedPlayers", { fplCode: playerCode, since: RAN_AT });
  });
}

async function lookUp(t: TestConvex, refuses?: (url: string) => boolean) {
  vi.stubGlobal("fetch", fakeFetch(new Map([[playerSearchUrl(SM_SEARCH.name, 1), sportmonksPlayerSearch()]]), refuses));
  return t.action(internal.football.sportmonks.fplLinksLookup.lookUp, { ranAt: RAN_AT });
}

const links = (t: TestConvex) => t.run((ctx) => ctx.db.query("sportmonksFplLinks").collect());

test("S20.36: a saved man who has left the Premier League links by name and birth date, to the one man the search finds born his day", async () => {
  const t = freshConvex();
  await savedLeftMan(t, WATKINS, SM_SEARCH.name, SM_SEARCH.watkinsBorn);

  expect(await lookUp(t)).toBe(1);

  expect(await links(t)).toEqual([expect.objectContaining({ kind: "player", code: SM_SEARCH.watkins, fplCode: WATKINS, candidates: [], since: RAN_AT })]);
});

test("S20.36: a saved man whose birth date matches no man the search finds stays unlinked", async () => {
  const t = freshConvex();
  await savedLeftMan(t, WATKINS, SM_SEARCH.name, "1996-01-01");

  expect(await lookUp(t)).toBe(0);

  expect(await links(t)).toEqual([]);
});

test("S20.36: a failed search is logged and leaves that man unlinked, and the rest are still looked up", async () => {
  const t = freshConvex();
  await savedLeftMan(t, NOBODY, "Carlton Morris", "1995-12-16");
  await savedLeftMan(t, WATKINS, SM_SEARCH.name, SM_SEARCH.watkinsBorn);
  const logged = silenceConsoleError();

  expect(await lookUp(t, (url) => url === playerSearchUrl("Carlton Morris", 1))).toBe(1);

  expect((await links(t)).map(({ fplCode }) => fplCode)).toEqual([WATKINS]);
  expect(logged).toHaveBeenCalledWith(expect.stringContaining(`player search for Carlton Morris (FPL ${NOBODY}) failed`));
});

test("S20.36: the Premier League's six-hourly run looks up each saved man after its link run", async () => {
  const t = freshConvex();
  await premierLeagueOn(t);
  await savedLeftMan(t, WATKINS, SM_SEARCH.name, SM_SEARCH.watkinsBorn);
  const feed = fakeSportmonks();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url === playerSearchUrl(SM_SEARCH.name, 1) ? Response.json(sportmonksPlayerSearch()) : feed(url, init)));

  await t.action(internal.football.sportmonks.sportmonksSync.run, { trigger: "manual" });

  expect(await links(t)).toContainEqual(expect.objectContaining({ kind: "player", code: SM_SEARCH.watkins, fplCode: WATKINS }));
});

test("S20.36: a man another saved man is already linked to is never linked twice", async () => {
  const t = freshConvex();
  await savedLeftMan(t, WATKINS, SM_SEARCH.name, SM_SEARCH.watkinsBorn);
  await t.run((ctx) => ctx.db.insert("sportmonksFplLinks", { kind: "player", code: SM_SEARCH.watkins, fplCode: NOBODY, candidates: [], since: RAN_AT }));

  expect(await lookUp(t)).toBe(0);

  expect((await links(t)).map(({ code, fplCode }) => [code, fplCode])).toEqual([[SM_SEARCH.watkins, NOBODY]]);
});

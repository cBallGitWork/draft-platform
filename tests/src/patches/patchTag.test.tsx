// The scoring notice as a tag in every page's title bar (spec/14 S14.44): what it opens, how it is
// dismissed, and that no page goes without it.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSyncExternalStore } from "react";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  COMMISSIONER_INVITES_PATH,
  COMMISSIONER_PATH,
  COMMISSIONER_SETTINGS_PATH,
  COMMISSIONER_SQUADS_PATH,
  DRAFT_PATH,
  HOME_CALENDAR_PATH,
  HOME_NEWS_PATH,
  HOME_PATH,
  MAIL_PATH,
  MATCHUP_PATH,
  MY_TEAM_PATH,
  MY_TEAM_SQUAD_PATH,
  MY_TEAM_TRANSACTIONS_PATH,
  PREMIER_LEAGUE_PATH,
  SCOUTING_PATH,
  TABLE_PATH,
  TRADES_NEW_PATH,
  TRADES_PATH,
} from "../../../src/frame/menu";
import { mainMenuLabel } from "../../../src/frame/words";
import { PATCH_NOTES_PATH } from "../../../src/patches/paths";
import type { WaitingPatch } from "../../../src/patches/seam";
import { bannerWords, dismissWords, patchNotesLinkWords, tagShortWords, tagWords } from "../../../src/patches/words";
import { playerCardPath } from "../../../src/playerCard/paths";
import { menuWords } from "../../../src/shared/words";
import { HELD, RICE } from "../../support/src/playerCardScreen.harness";
import { commissioner, league, manager, openApp } from "../../support/src/shell.harness";

const TAKES_EFFECT = Date.parse("2027-01-08T12:15:00Z");
const WAITING: WaitingPatch = { versionId: "version-2" as Id<"siteScoring">, name: "26_27.2", takesEffectAt: TAKES_EFFECT };
const TAG = tagWords(TAKES_EFFECT);
const withNotice = { patches: { banner: WAITING } };
const details = () => screen.queryByText(bannerWords(TAKES_EFFECT));
const openTag = async () => {
  const tag = await screen.findByRole("button", { name: TAG });
  await userEvent.click(tag);
  return tag;
};

describe("the scoring notice's tag", () => {
  it("says the day, and opens what changes and when, with the link to the patch notes", async () => {
    expect(TAG).toBe("Scoring changes 8 Jan"); // one-home-ok: pins the exact words a manager reads
    const app = openApp(TABLE_PATH, manager, withNotice);
    const tag = await screen.findByRole("button", { name: TAG });
    expect(tag.getAttribute("aria-expanded")).toBe("false");
    expect(details()).toBeNull();

    await userEvent.click(tag);
    expect(tag.getAttribute("aria-expanded")).toBe("true");
    const opened = document.getElementById(tag.getAttribute("aria-controls")!)!;
    expect(within(opened).getByText(bannerWords(TAKES_EFFECT))).toBeTruthy();
    await userEvent.click(within(opened).getByRole("link", { name: patchNotesLinkWords }));
    expect(app.path()).toBe(PATCH_NOTES_PATH);
  });

  it("opens from the keyboard, and Escape shuts it with the keyboard back on the tag", async () => {
    openApp(TABLE_PATH, manager, withNotice);
    const tag = await screen.findByRole("button", { name: TAG });
    tag.focus();
    await userEvent.keyboard("{Enter}");
    expect(details()).toBeTruthy();
    await userEvent.tab();
    await userEvent.keyboard("{Escape}");
    expect(details()).toBeNull();
    expect(document.activeElement).toBe(tag);
  });

  it("shuts on a press anywhere else", async () => {
    openApp(TABLE_PATH, manager, withNotice);
    await openTag();
    await userEvent.click(screen.getByRole("heading", { level: 1 }));
    expect(details()).toBeNull();
  });

  it("goes once dismissed, and stays gone on the next page", async () => {
    const app = openApp(TABLE_PATH, manager, withNotice);
    // The server's answer, which the fake alone never changes: dismissed, the notice is no longer read.
    let waiting: WaitingPatch | null = WAITING;
    const readers = new Set<() => void>();
    app.patches.useBanner.mockImplementation(() =>
      useSyncExternalStore((reader) => { readers.add(reader); return () => readers.delete(reader); }, () => waiting));
    app.patches.dismiss.mockImplementation(async () => {
      waiting = null;
      for (const read of readers) read();
      return null;
    });
    const menu = within(await screen.findByRole("navigation", { name: mainMenuLabel }));
    await userEvent.click(menu.getByRole("link", { name: menuWords.scouting }));
    await openTag();
    await userEvent.click(screen.getByRole("button", { name: dismissWords }));
    expect(app.patches.dismiss).toHaveBeenCalledWith(WAITING.versionId);
    await waitFor(() => expect(screen.queryByRole("button", { name: TAG })).toBeNull());

    await userEvent.click(menu.getByRole("link", { name: menuWords.trades }));
    await screen.findByRole("heading", { level: 1, name: menuWords.trades });
    expect(screen.queryByRole("button", { name: TAG })).toBeNull();
  });
});

describe("every page has the notice", () => {
  it.each([
    HOME_PATH, HOME_NEWS_PATH, HOME_CALENDAR_PATH, MATCHUP_PATH, TABLE_PATH, SCOUTING_PATH,
    TRADES_PATH, TRADES_NEW_PATH, MAIL_PATH, PREMIER_LEAGUE_PATH,
  ])("as a tag on %s", async (path) => {
    openApp(path, manager, withNotice);
    expect((await screen.findAllByRole("button", { name: TAG })).length).toBeGreaterThan(0);
    expect(details()).toBeNull();
  });

  it.each([COMMISSIONER_PATH, COMMISSIONER_INVITES_PATH, COMMISSIONER_SQUADS_PATH, COMMISSIONER_SETTINGS_PATH])("as a tag on %s", async (path) => {
    openApp(path, commissioner, withNotice);
    expect(await screen.findByRole("button", { name: TAG })).toBeTruthy();
  });

  it("as a tag without its day on the player card, whose header is full", async () => {
    openApp(playerCardPath(league.leagueId, RICE.code), manager, { playerCard: HELD, ...withNotice });
    expect(await screen.findByRole("button", { name: tagShortWords })).toBeTruthy();
  });

  // Their headers have no room for it yet: the strip stays until they are redrawn.
  it.each([MY_TEAM_PATH, MY_TEAM_SQUAD_PATH, MY_TEAM_TRANSACTIONS_PATH, DRAFT_PATH])("as the strip on %s", async (path) => {
    openApp(path, manager, withNotice);
    await waitFor(() => expect(details()).toBeTruthy());
    expect(screen.queryByRole("button", { name: TAG })).toBeNull();
    expect(screen.getByRole("button", { name: dismissWords })).toBeTruthy();
  });
});

// The site's scoring patches as managers meet them (#356; spec/14 Changes and corrections): a banner
// from a patch's announcement until it takes effect, which each manager can dismiss and which links
// to the patch notes; and the notes, every version's changes, for anyone signed in.

import * as Sentry from "@sentry/react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { DAY_MS } from "../../../convex/shared/time";
import { TABLE_PATH } from "../../../src/frame/menu";
import { mainMenuLabel } from "../../../src/frame/words";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { PatchBanner } from "../../../src/patches/PatchBanner";
import { PATCH_NOTES_PATH } from "../../../src/patches/paths";
import type { VersionNotes, WaitingPatch } from "../../../src/patches/seam";
import {
  bannerWords,
  dismissWords,
  fromWords,
  KIND_WORDS,
  loadingWords,
  noVersionsWords,
  nothingScoresDifferentlyWords,
  PATCH_NOTES_TITLE,
  patchNotesLinkWords,
  tagWords,
} from "../../../src/patches/words";
import { scoringPath } from "../../../src/scoring/paths";
import { SCORING_TITLE } from "../../../src/scoring/words";
import { SIGN_IN_PATH } from "../../../src/signIn/paths";
import { fakePatches } from "../../support/src/patches.harness";
import { league, manager, newcomer, openApp, visitor } from "../../support/src/shell.harness";

const TAKES_EFFECT = Date.parse("2026-11-01T12:00:00Z");
const WAITING: WaitingPatch = { versionId: "version-2" as Id<"siteScoring">, name: "26_27.2", takesEffectAt: TAKES_EFFECT };
const NOTES: VersionNotes[] = [
  { name: "26_27.2", kind: "patch", announcedAt: TAKES_EFFECT - 7 * DAY_MS, takesEffectAt: TAKES_EFFECT, changes: ["Assists: 3 → 4", "Tackles: newly scored, 1 per action"] },
  { name: "26_27.1", kind: "fix", announcedAt: TAKES_EFFECT - 9 * DAY_MS, takesEffectAt: TAKES_EFFECT - 9 * DAY_MS, changes: [] },
];

/** The notice's words, its tag in the title bar pressed first (S14.44). */
const banner = async () => {
  await userEvent.click(await screen.findByRole("button", { name: tagWords(TAKES_EFFECT) }));
  return screen.findByText(bannerWords(TAKES_EFFECT));
};

describe("the banner", () => {
  it("#356 Done: shows the waiting patch and when it takes effect, on a manager's frame", async () => {
    openApp(TABLE_PATH, manager, { patches: { banner: WAITING } });
    expect((await banner()).closest("[role=status]")).toBeTruthy();
  });

  it("tells the moment on London's clock with its zone, as the patch's letter does", () => {
    expect(bannerWords(TAKES_EFFECT)).toBe("Scoring changes from Sunday 1 November at noon GMT.");
    expect(fromWords(TAKES_EFFECT)).toBe("From Sunday 1 November at noon GMT");
  });

  it("shows on the frame of someone in no league too", async () => {
    openApp(LEAGUES_PATH, newcomer, { patches: { banner: WAITING } });
    expect(await banner()).toBeTruthy();
  });

  it("S14.44: leaves the page up, without the banner, where its read fails, and the failure is reported", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const captureException = vi.fn();
    Sentry.getCurrentScope().setClient({ captureException } as unknown as Sentry.BrowserClient);
    const failure = new Error("Server Error");
    const failing = { ...fakePatches(), useBanner: () => { throw failure; } };
    render(<><PatchBanner seam={failing} /><p>The page</p></>);
    expect(screen.getByText("The page")).toBeTruthy();
    expect(screen.queryByRole("button", { name: dismissWords })).toBeNull();
    expect(captureException.mock.calls.map(([reported]) => reported)).toEqual([failure]);
    Sentry.getCurrentScope().setClient(undefined);
    logged.mockRestore();
  });

  it("shows nothing while no patch waits", async () => {
    openApp(TABLE_PATH, manager);
    await screen.findByRole("navigation", { name: mainMenuLabel });
    expect(screen.queryByRole("button", { name: dismissWords })).toBeNull();
  });

  it("#356 Done: links to the patch notes", async () => {
    const app = openApp(TABLE_PATH, manager, { patches: { banner: WAITING, notes: NOTES } });
    const strip = (await banner()).closest("[role=status]") as HTMLElement;
    await userEvent.click(within(strip).getByRole("link", { name: patchNotesLinkWords }));
    expect(app.path()).toBe(PATCH_NOTES_PATH);
  });

  it("#356 Done: its cross asks to dismiss that patch's banner", async () => {
    const app = openApp(TABLE_PATH, manager, { patches: { banner: WAITING } });
    await banner();
    await userEvent.click(screen.getByRole("button", { name: dismissWords }));
    expect(app.patches.dismiss).toHaveBeenCalledWith(WAITING.versionId);
  });

  it("a refused dismissal says why", async () => {
    const app = openApp(TABLE_PATH, manager, { patches: { banner: WAITING } });
    app.patches.dismiss.mockResolvedValue("That patch doesn't exist.");
    await banner();
    await userEvent.click(screen.getByRole("button", { name: dismissWords }));
    expect((await screen.findByRole("alert")).textContent).toBe("That patch doesn't exist.");
  });
});

describe("the patch notes", () => {
  it("#356 Done: list every version, newest first, with what kind, from when, and each change", async () => {
    openApp(PATCH_NOTES_PATH, manager, { patches: { notes: NOTES } });
    expect(await screen.findByRole("heading", { level: 1, name: PATCH_NOTES_TITLE })).toBeTruthy();
    const versions = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(versions).toEqual([
      `${KIND_WORDS.patch}${fromWords(TAKES_EFFECT)}`,
      `${KIND_WORDS.fix}${fromWords(TAKES_EFFECT - 9 * DAY_MS)}`,
    ]);
    expect(versions.join(" ")).not.toContain("26_27");
    const [patch, fix] = screen.getAllByRole("listitem").filter((item) => item.hasAttribute("aria-labelledby"));
    expect(within(patch!).getAllByRole("listitem").map((item) => item.textContent)).toEqual(NOTES[0].changes);
    expect(within(fix!).getByText(nothingScoresDifferentlyWords)).toBeTruthy();
  });

  it("say so before any version", async () => {
    openApp(PATCH_NOTES_PATH, manager);
    expect(await screen.findByText(noVersionsWords)).toBeTruthy();
  });

  it("say they're loading while on their way", async () => {
    openApp(PATCH_NOTES_PATH, manager, { patches: { loading: true } });
    expect(await screen.findByText(loadingWords)).toBeTruthy();
  });

  it("someone in no league reads them too", async () => {
    openApp(PATCH_NOTES_PATH, newcomer, { patches: { notes: NOTES } });
    expect(await screen.findByRole("heading", { level: 1, name: PATCH_NOTES_TITLE })).toBeTruthy();
  });

  it("a visitor is sent to sign in", async () => {
    const app = openApp(PATCH_NOTES_PATH, visitor);
    await waitFor(() => expect(app.path()).toBe(SIGN_IN_PATH));
  });

  it("Player scoring links to them", async () => {
    const app = openApp(scoringPath(league.leagueId), manager);
    const title = await screen.findByRole("heading", { level: 1, name: SCORING_TITLE });
    await userEvent.click(within(title.parentElement!).getByRole("link", { name: patchNotesLinkWords }));
    expect(app.path()).toBe(PATCH_NOTES_PATH);
  });
});

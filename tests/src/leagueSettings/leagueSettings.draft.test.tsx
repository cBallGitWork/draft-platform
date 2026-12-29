// League settings' draft (#1087): its start date (#1476), the pick clock, the missed picks before
// auto-pick and where undrafted players go, saved with the rest; and the draft order, saved a move or a random draw at a time,
// with no switch between random and the commissioner's (Craig, 4 Nov 2026, on #1089: "Drop it").

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { draftOrderRefusals } from "../../../convex/draft/draftOrder";
import { draftStartRefusals } from "../../../convex/draft/draftStart";
import { discardWords, notSavedWords } from "../../../src/rules/words";
import {
  autoPickWords,
  blankMissedPicksWords,
  blankPickClockWords,
  clearDraftStartWords,
  draftStartChangedWords,
  draftOverFixedWords,
  draftOverOrderWords,
  draftStartedFixedWords,
  draftStartLabel,
  draftStartSavedWords,
  draftStartedWords,
  drawOrderWords,
  iPickLabel,
  missedPicksLabel,
  moveDownLabel,
  moveUpLabel,
  neverAutoPickWords,
  orderSavedWords,
  pickClockLabel,
  pickClockUnitWords,
  savedWords,
  teamOrderTitle,
  undraftedWords,
} from "../../../src/leagueSettings/words";
import { REVISION, TEAMS_IN_ORDER } from "../../support/src/leagueSettings.harness";
import { box, dateBox, fill, FIRST_SETTINGS, openedOn, radio, save, saveButton, savedSettings, typeDate } from "../../support/src/leagueSettingsScreen.harness";
import { league } from "../../support/src/shell.harness";
import { CHANGES_FROM } from "../../support/src/scoring.harness";

const autoPickTick = () => screen.getByRole("checkbox", { name: autoPickWords }) as HTMLInputElement;
const orderPanel = () => screen.queryByRole("region", { name: teamOrderTitle });
const withDraft = (draft: Partial<typeof FIRST_SETTINGS.draft>) => ({
  view: { part: { ...FIRST_SETTINGS, draft: { ...FIRST_SETTINGS.draft, ...draft } }, revision: REVISION, changesFrom: CHANGES_FROM },
});

describe("the draft settings (#1087)", () => {
  it("opens on the league's: 90 seconds a pick, auto-pick after 2 missed picks, and waivers, with no draft order switch", async () => {
    await openedOn("draft");

    expect(screen.queryByRole("radio", { name: "Random" })).toBeNull();
    expect(box(pickClockLabel).value).toBe("90");
    expect(radio(pickClockUnitWords.seconds).checked).toBe(true);
    expect(autoPickTick().checked).toBe(true);
    expect(box(missedPicksLabel).value).toBe("2");
    expect(radio(undraftedWords.waivers).checked).toBe(true);
  });

  it("offers waivers or free agents for undrafted players, with no line saying waivers aren't built (#1748)", async () => {
    await openedOn("draft");

    // "Waivers" is the rule's name in League settings (Craig, 18 Nov 2026; the approved Draft tab, #3354).
    expect(radio("Waivers")).toBeTruthy();
    expect(radio(undraftedWords.freeAgents)).toBeTruthy();
    expect(screen.queryByText(/until waivers are built/i)).toBeNull();
  });

  it("saves each one changed with the rest of the settings", async () => {
    const app = await openedOn("draft");
    await fill(pickClockLabel, "8");
    await userEvent.click(radio(pickClockUnitWords.hours));
    await userEvent.click(autoPickTick());
    await userEvent.click(radio(undraftedWords.freeAgents));
    await save();

    expect(savedSettings(app).draft).toEqual({ pickSeconds: 8 * 3600, timeoutsBeforeAutoPick: null, undrafted: "freeAgents" });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(savedWords(CHANGES_FROM)));
  });

  it("shows a clock in the largest unit it is a whole number of, and saves one typed in minutes in seconds", async () => {
    const app = await openedOn("draft",withDraft({ pickSeconds: 2 * 3600 }));
    expect(box(pickClockLabel).value).toBe("2");
    expect(radio(pickClockUnitWords.hours).checked).toBe(true);

    await userEvent.click(radio(pickClockUnitWords.minutes));
    await fill(pickClockLabel, "1.5");
    await save();

    expect(savedSettings(app).draft.pickSeconds).toBe(90);
  });

  it("says never, and shows no box, with auto-pick after missed picks off; turned on, its box is saved", async () => {
    const app = await openedOn("draft",withDraft({ timeoutsBeforeAutoPick: null }));
    expect(screen.getByText(neverAutoPickWords)).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: missedPicksLabel })).toBeNull();

    await userEvent.click(autoPickTick());
    await fill(missedPicksLabel, "15");
    await save();

    expect(savedSettings(app).draft.timeoutsBeforeAutoPick).toBe(15);
  });

  it.each([
    ["the pick clock", () => fill(pickClockLabel, ""), blankPickClockWords],
    ["the missed picks", () => fill(missedPicksLabel, ""), blankMissedPicksWords],
  ])("with %s left without a number, refuses the save itself and asks the server nothing", async (_, leaveBlank, words) => {
    const app = await openedOn("draft");
    await leaveBlank();
    await save();

    expect((await screen.findByRole("alert")).textContent).toBe(words);
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
  });

  it("shows the server's refusal of a clock under 15 seconds", async () => {
    const app = await openedOn("draft");
    const refusal = "The pick clock must be from 15 seconds to 24 hours, in whole seconds, not 10 seconds.";
    app.leagueSettings.save.mockResolvedValueOnce(refusal);
    await fill(pickClockLabel, "10");
    await save();

    expect((await screen.findByRole("alert")).textContent).toBe(refusal);
  });
});

describe("the draft's start date (#1476)", () => {
  /** Sat 15 Aug 2037 at 19:00 in the viewer's own zone, as the date box holds it. */
  const SATURDAY = "2037-08-15T19:00";
  const SUNDAY = "2037-08-16T19:00";
  const clearButton = () => screen.queryByRole("button", { name: clearDraftStartWords });
  const setFor = (value: string) => ({ draftStart: { startsAt: new Date(value).getTime(), started: false } });

  it("shows the date set, in the viewer's own zone, with Clear; with none, an empty box and no Clear", async () => {
    await openedOn("draft",setFor(SATURDAY));
    expect(dateBox().value).toBe(SATURDAY);
    expect(clearButton()).toBeTruthy();

    cleanup();
    await openedOn("draft");
    expect(dateBox().value).toBe("");
    expect(clearButton()).toBeNull();
  });

  it("saves a new date with the settings' Save, leaving the settings unsaved when they haven't changed", async () => {
    const app = await openedOn("draft",setFor(SATURDAY));
    expect(saveButton().disabled).toBe(true);
    typeDate(SUNDAY);
    await save();

    expect(app.leagueSettings.setDraftStart).toHaveBeenCalledExactlyOnceWith(league.leagueId, new Date(SUNDAY).getTime(), new Date(SATURDAY).getTime());
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(draftStartSavedWords));
    expect(screen.queryByText(notSavedWords)).toBeNull();
  });

  it("says a date saved alone was saved, not an earlier settings save's gameweek (#1780)", async () => {
    await openedOn("draft",setFor(SATURDAY));
    await userEvent.click(radio(undraftedWords.freeAgents));
    await save();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(savedWords(CHANGES_FROM)));
    typeDate(SUNDAY);
    await save();

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(draftStartSavedWords));
  });

  it("says a date saved with the settings in the settings' words", async () => {
    await openedOn("draft");
    typeDate(SUNDAY);
    await userEvent.click(radio(undraftedWords.freeAgents));
    await save();

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(savedWords(CHANGES_FROM)));
  });

  it("clears the date, so the draft waits for the commissioner to press start", async () => {
    const app = await openedOn("draft",setFor(SATURDAY));
    await userEvent.click(clearButton()!);
    expect(dateBox().value).toBe("");
    await save();

    expect(app.leagueSettings.setDraftStart).toHaveBeenCalledExactlyOnceWith(league.leagueId, null, new Date(SATURDAY).getTime());
  });

  it("saves a date and the settings together", async () => {
    const app = await openedOn("draft");
    typeDate(SUNDAY);
    await userEvent.click(radio(undraftedWords.freeAgents));
    await save();

    expect(app.leagueSettings.setDraftStart).toHaveBeenCalledExactlyOnceWith(league.leagueId, new Date(SUNDAY).getTime(), null);
    expect(savedSettings(app).draft.undrafted).toBe("freeAgents");
  });

  it("says why a date is refused, and saves no settings with it", async () => {
    const app = await openedOn("draft");
    app.leagueSettings.setDraftStart.mockResolvedValueOnce(draftStartRefusals.tooFewTeams);
    typeDate(SUNDAY);
    await userEvent.click(radio(undraftedWords.freeAgents));
    await save();

    expect((await screen.findByRole("alert")).textContent).toBe(draftStartRefusals.tooFewTeams);
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
  });

  /** Monday, which a co-commissioner sets while he types. */
  const MONDAY = "2037-08-17T15:00";
  const at = (value: string) => new Date(value).getTime();
  /** Opened on Saturday, with Sunday typed and Monday set meanwhile, then saved: told of Monday, or that it was cleared. */
  async function savedOverMonday(setNow: number | null = at(MONDAY)) {
    const app = await openedOn("draft", setFor(SATURDAY));
    typeDate(SUNDAY);
    app.leagueSettings.showDraftStartsAt(setNow);
    app.leagueSettings.setDraftStart.mockResolvedValueOnce({ setNow });
    await userEvent.click(radio(undraftedWords.freeAgents));
    await save();
    expect(app.leagueSettings.setDraftStart).toHaveBeenCalledExactlyOnceWith(league.leagueId, at(SUNDAY), at(SATURDAY));
    expect((await screen.findByRole("alert")).textContent).toBe(draftStartChangedWords(setNow));
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
    return app;
  }

  it.each([
    ["set", at(MONDAY)],
    ["cleared", null],
  ])("tells him of a date %s while he typed, then saves his over it, and his other settings, on the next Save", async (_, setNow) => {
    const app = await savedOverMonday(setNow);
    expect(dateBox().value).toBe(SUNDAY);
    await save();

    expect(app.leagueSettings.setDraftStart).toHaveBeenLastCalledWith(league.leagueId, at(SUNDAY), setNow);
    expect(savedSettings(app).draft.undrafted).toBe("freeAgents");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("once told of the date set meanwhile, saves a new one typed over it", async () => {
    const app = await savedOverMonday();
    const later = "2037-08-18T20:00";
    typeDate(later);
    await save();

    expect(app.leagueSettings.setDraftStart).toHaveBeenLastCalledWith(league.leagueId, at(later), at(MONDAY));
  });

  it("once told of the date set meanwhile, typing that date leaves only the other settings to save, and nothing more said of it", async () => {
    const app = await savedOverMonday();
    typeDate(MONDAY);
    expect(screen.queryByRole("alert")).toBeNull();
    await save();

    expect(app.leagueSettings.setDraftStart).toHaveBeenCalledOnce();
    expect(savedSettings(app).draft.undrafted).toBe("freeAgents");
    typeDate(SUNDAY);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a date typed and put back is as if never typed: it follows the date set since, which the next is typed over", async () => {
    const app = await openedOn("draft", setFor(SATURDAY));
    typeDate(SUNDAY);
    typeDate(SATURDAY);
    app.leagueSettings.showDraftStartsAt(at(MONDAY));
    expect(dateBox().value).toBe(MONDAY);
    await userEvent.click(radio(undraftedWords.freeAgents));
    await save();
    expect(app.leagueSettings.setDraftStart).not.toHaveBeenCalled();
    expect(savedSettings(app).draft.undrafted).toBe("freeAgents");

    typeDate(SUNDAY);
    await save();
    expect(app.leagueSettings.setDraftStart).toHaveBeenCalledExactlyOnceWith(league.leagueId, at(SUNDAY), at(MONDAY));
  });

  it("once a co-commissioner sets the very date typed, the next is typed over that one", async () => {
    const app = await openedOn("draft", setFor(SATURDAY));
    typeDate(SUNDAY);
    app.leagueSettings.showDraftStartsAt(at(SUNDAY));
    typeDate(MONDAY);
    await save();
    expect(app.leagueSettings.setDraftStart).toHaveBeenCalledExactlyOnceWith(league.leagueId, at(MONDAY), at(SUNDAY));
  });

  it("keeps the first date typed again once another is set meanwhile, and saves it once told", async () => {
    const app = await openedOn("draft", setFor(SATURDAY));
    typeDate(SUNDAY);
    app.leagueSettings.showDraftStartsAt(at(MONDAY));
    typeDate(SATURDAY);
    expect(dateBox().value).toBe(SATURDAY);
    app.leagueSettings.setDraftStart.mockResolvedValueOnce({ setNow: at(MONDAY) });
    await save();
    expect((await screen.findByRole("alert")).textContent).toBe(draftStartChangedWords(at(MONDAY)));

    await save();
    expect(app.leagueSettings.setDraftStart).toHaveBeenLastCalledWith(league.leagueId, at(SATURDAY), at(MONDAY));
  });

  it("Discard puts the date back", async () => {
    await openedOn("draft",setFor(SATURDAY));
    typeDate(SUNDAY);
    await userEvent.click(screen.getByRole("button", { name: discardWords }));

    expect(dateBox().value).toBe(SATURDAY);
  });

  it("once the draft has started, says so, with no box", async () => {
    await openedOn("draft",{ draftStart: { startsAt: null, started: true } });

    expect(screen.getByText(draftStartedFixedWords)).toBeTruthy();
    expect(screen.queryByLabelText(draftStartLabel)).toBeNull();
  });

  it("once the draft is over, says so, with no box (#4537)", async () => {
    await openedOn("draft", { draftStart: { startsAt: null, started: true, over: true } });

    expect(screen.getByText(draftOverFixedWords)).toBeTruthy();
    expect(screen.queryByText(draftStartedFixedWords)).toBeNull();
    expect(screen.queryByLabelText(draftStartLabel)).toBeNull();
  });
});

describe("the commissioner's draft order (#1087)", () => {
  const [saka, kroos, pique] = TEAMS_IN_ORDER;

  const bodyRows = () => within(orderPanel()!).getAllByRole("row").slice(1);

  it("lists the teams first pick first, offering no Up for the first and no Down for the last", async () => {
    await openedOn("draftOrder");

    expect(bodyRows().map((row) => row.textContent)).toEqual([`1${saka.name}UpDown`, `2${kroos.name}UpDown`, `3${pique.name}${iPickLabel(pique.name)}UpDown`]);
    expect((screen.getByRole("button", { name: moveUpLabel(saka.name) }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: moveDownLabel(pique.name) }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("S04.31 offers an I'll pick tick only on a team with no manager, and saves a tick at once, without the settings' Save", async () => {
    const app = await openedOn("draftOrder");
    expect(within(orderPanel()!).getAllByRole("checkbox")).toHaveLength(1);
    await userEvent.click(screen.getByRole("checkbox", { name: iPickLabel(pique.name) }));

    expect(app.leagueSettings.markForCommissioner).toHaveBeenCalledExactlyOnceWith(expect.anything(), pique.teamId, true);
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
    expect(await within(orderPanel()!).findByText(orderSavedWords)).toBeTruthy();
  });

  it("S04.31 unticks a team the commissioner picks for", async () => {
    const app = await openedOn("draftOrder", { teamOrder: [saka, { ...pique, commissionerPicks: true }] });
    await userEvent.click(screen.getByRole("checkbox", { name: iPickLabel(pique.name) }));

    expect(app.leagueSettings.markForCommissioner).toHaveBeenCalledExactlyOnceWith(expect.anything(), pique.teamId, false);
  });

  it("saves a move at once, without the settings' Save", async () => {
    const app = await openedOn("draftOrder");
    await userEvent.click(screen.getByRole("button", { name: moveUpLabel(kroos.name) }));

    expect(app.leagueSettings.saveTeamOrder).toHaveBeenCalledExactlyOnceWith(expect.anything(), [kroos.teamId, saka.teamId, pique.teamId]);
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
  });

  it("shows the server's refusal of a move", async () => {
    const app = await openedOn("draftOrder");
    app.leagueSettings.saveTeamOrder.mockResolvedValueOnce(draftOrderRefusals.teamsChanged);
    await userEvent.click(screen.getByRole("button", { name: moveDownLabel(saka.name) }));

    expect((await within(orderPanel()!).findByRole("alert")).textContent).toBe(draftOrderRefusals.teamsChanged);
  });

  it("draws the order at random at once, without the settings' Save", async () => {
    const app = await openedOn("draftOrder");
    await userEvent.click(within(orderPanel()!).getByRole("button", { name: drawOrderWords }));

    expect(app.leagueSettings.drawTeamOrder).toHaveBeenCalledOnce();
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
  });

  it("shows the server's refusal of a draw once the draft has started", async () => {
    const app = await openedOn("draftOrder");
    app.leagueSettings.drawTeamOrder.mockResolvedValueOnce(draftOrderRefusals.started);
    await userEvent.click(screen.getByRole("button", { name: drawOrderWords }));

    expect((await within(orderPanel()!).findByRole("alert")).textContent).toBe(draftOrderRefusals.started);
  });

  it("once the draft has started, shows the order fixed, with no moves, no draw and the ticks fixed", async () => {
    await openedOn("draftOrder", { draftStarted: true });

    expect(bodyRows().map((row) => row.textContent)).toEqual([`1${saka.name}`, `2${kroos.name}`, `3${pique.name}${iPickLabel(pique.name)}`]);
    expect(within(orderPanel()!).getByText(draftStartedWords)).toBeTruthy();
    expect(within(orderPanel()!).queryByRole("button")).toBeNull();
    expect((screen.getByRole("checkbox", { name: iPickLabel(pique.name) }) as HTMLInputElement).disabled).toBe(true);
  });

  it("once the draft is over, says so, with the order still fixed (#4537)", async () => {
    await openedOn("draftOrder", { draftOver: true });

    expect(within(orderPanel()!).getByText(draftOverOrderWords)).toBeTruthy();
    expect(within(orderPanel()!).queryByText(draftStartedWords)).toBeNull();
    expect(within(orderPanel()!).queryByRole("button")).toBeNull();
  });

  it("offers no draw with one team or none", async () => {
    await openedOn("draftOrder", { teamOrder: [saka] });

    expect(screen.queryByRole("button", { name: drawOrderWords })).toBeNull();
  });
});

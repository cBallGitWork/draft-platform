// A league's invites and join requests, for its runners (#73; spec/13 Joining, spec/15 Joining a
// league): what the page shows, and what each control asks of the seam.

import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { joinPath } from "../../../convex/joining/joiningShared";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { commissioner, league, managerIn, openApp, yourLeaguesHeading } from "../../support/src/shell.harness";
import { descriptionOf } from "../../support/src/describedBy";
import { invitesPath } from "../../../src/joining/paths";
import type { InvitesPageData } from "../../../src/joining/seam";
import {
  deliveryWords,
  emailInvitesWords,
  expiredWords,
  forTeamWords,
  inviteHint,
  inviteLinkWords,
  invitesCutWords,
  INVITES_TITLE,
  joinedWords,
  linkHint,
  loadingWords,
  newTeamWords,
  noTeamWords,
  notYoursWords,
  pickATeamWords,
  requestsCutWords,
  requestsWords,
  waitingStrip,
} from "../../../src/joining/words";

const TEAM_2 = "team-2" as Id<"teams">;
const TEAM_3 = "team-3" as Id<"teams">;
const inviteRow = (inviteId: string, email: string) =>
  ({ inviteId: inviteId as Id<"invites">, email, teamName: null, delivery: "sent", expiresAt: Date.now() + DAY_MS, joinedTeamName: null, couldNotJoin: null }) as const;

const page: InvitesPageData = {
  leagueId: league.leagueId,
  leagueName: league.name,
  teams: [
    { teamId: "team-1" as Id<"teams">, name: "Team 1", managerEmail: "dan@example.com" },
    { teamId: TEAM_2, name: "Saka Potatoes", managerEmail: null },
  ],
  hasRoom: true,
  linkToken: "the-token",
  invites: [
    { ...inviteRow("invite-ann", "ann@example.com"), expiresAt: Date.UTC(2030, 9, 27) },
    { ...inviteRow("invite-bob", "bob@example.com"), delivery: "waiting", teamName: "Saka Potatoes" },
    { ...inviteRow("invite-cat", "cat@example.com"), expiresAt: Date.now() - DAY_MS },
    { ...inviteRow("invite-dan", "dan@example.com"), joinedTeamName: "Team 1" },
  ],
  invitesCut: false,
  requests: [{ requestId: "request-eve" as Id<"joinRequests">, email: "eve@example.com", askedAt: Date.UTC(2026, 9, 19) }],
  requestsCut: false,
};

const openPage = (invitesPage: InvitesPageData | null = page) =>
  openApp(invitesPath(league.leagueId), commissioner, { joining: { invitesPage } });
/** The page with two vacated teams, and then with one of them filled by a co-commissioner. */
const TWO_FREE: InvitesPageData = { ...page, teams: [...page.teams, { teamId: TEAM_3, name: "Kroos Control", managerEmail: null }] };
const SAKA_POTATOES_FILLED: InvitesPageData = { ...TWO_FREE, teams: TWO_FREE.teams.map((team) => (team.teamId === TEAM_2 ? { ...team, managerEmail: "hal@example.com" } : team)) };
const inviteItem = (email: string) => within(screen.getByRole("list", { name: emailInvitesWords.listLabel })).getByText(email).closest("li")!;

describe("the invites page", () => {
  it("is reached from the commissioner's leagues, and not offered to a manager", async () => {
    const app = openApp("/leagues", commissioner, { joining: { invitesPage: page } });
    await userEvent.click(await screen.findByRole("link", { name: INVITES_TITLE }));
    expect(app.path()).toBe(invitesPath(league.leagueId));
    cleanup();

    openApp("/leagues", managerIn(league));
    await yourLeaguesHeading();
    expect(screen.queryByRole("link", { name: INVITES_TITLE })).toBeNull();
  });

  it("shows how each invite stands, and says when invites wait for tomorrow", async () => {
    openPage();
    expect(await within(await screen.findByRole("main")).findByText(league.name)).toBeTruthy();
    expect(within(inviteItem("ann@example.com")).getByText(deliveryWords.sent(Date.UTC(2030, 9, 27)))).toBeTruthy();
    expect(within(inviteItem("bob@example.com")).getByText(deliveryWords.waiting(page.invites[1].expiresAt))).toBeTruthy();
    expect(within(inviteItem("bob@example.com")).getByText(forTeamWords("Saka Potatoes"))).toBeTruthy();
    expect(within(inviteItem("cat@example.com")).getByText(expiredWords)).toBeTruthy();
    expect(within(inviteItem("dan@example.com")).getByText(joinedWords("Team 1"))).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(waitingStrip(1));
    expect(screen.queryByText(invitesCutWords)).toBeNull();
    expect(screen.queryByText(requestsCutWords)).toBeNull();
  });

  it("says when more invites or requests exist than it lists (#410)", async () => {
    openPage({ ...page, invitesCut: true, requestsCut: true });
    expect(await screen.findByText(invitesCutWords)).toBeTruthy();
    expect(screen.getByText(requestsCutWords)).toBeTruthy();
  });

  it("an invite that lapses while the page is open shows as expired within a minute", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const expiresAt = Date.now() + HOUR_MS;
    openPage({ ...page, invites: [{ ...inviteRow("invite-hal", "hal@example.com"), expiresAt }] });
    expect(await screen.findByText(deliveryWords.sent(expiresAt))).toBeTruthy();

    // A minute short of the hour, it's still live.
    act(() => vi.advanceTimersByTime(HOUR_MS - MINUTE_MS));
    expect(within(inviteItem("hal@example.com")).getByText(deliveryWords.sent(expiresAt))).toBeTruthy();

    // To the hour, then a minute on: by then the page has redrawn.
    act(() => vi.advanceTimersByTime(2 * MINUTE_MS));
    expect(within(inviteItem("hal@example.com")).getByText(expiredWords)).toBeTruthy();
  });

  it("resends or cancels an invite not yet taken up; one waiting for tomorrow isn't resent", async () => {
    const app = openPage();
    await userEvent.click(await screen.findByRole("button", { name: emailInvitesWords.resendLabel("cat@example.com") }));
    await userEvent.click(screen.getByRole("button", { name: emailInvitesWords.cancelLabel("ann@example.com") }));

    expect(app.joining.resendInvite).toHaveBeenCalledWith("invite-cat");
    expect(app.joining.cancelInvite).toHaveBeenCalledWith("invite-ann");
    expect(screen.queryByRole("button", { name: emailInvitesWords.resendLabel("bob@example.com") })).toBeNull();
    expect(within(inviteItem("dan@example.com")).queryByRole("button")).toBeNull();
  });

  it("says so to someone who doesn't run the league", async () => {
    openPage(null);
    expect(await screen.findByText(notYoursWords)).toBeTruthy();
    expect(within(screen.getByRole("main")).queryByRole("button")).toBeNull();
  });
});

describe("inviting by email", () => {
  it("the email box is described by its hint, for screen readers", async () => {
    openPage();
    expect(descriptionOf(await screen.findByRole("textbox", { name: emailInvitesWords.emailLabel }))).toBe(inviteHint);
  });

  it("invites the email to a new team, or to the vacated team chosen", async () => {
    const app = openPage();
    await userEvent.type(await screen.findByRole("textbox", { name: emailInvitesWords.emailLabel }), "fay@example.com");
    await userEvent.click(screen.getByRole("button", { name: emailInvitesWords.send }));
    expect(app.joining.invite).toHaveBeenLastCalledWith(league.leagueId, "fay@example.com", null);
    expect((screen.getByRole("textbox", { name: emailInvitesWords.emailLabel }) as HTMLInputElement).value).toBe("");

    await userEvent.type(screen.getByRole("textbox", { name: emailInvitesWords.emailLabel }), "gus@example.com");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: emailInvitesWords.teamLabel }), "Saka Potatoes");
    await userEvent.click(screen.getByRole("button", { name: emailInvitesWords.send }));
    expect(app.joining.invite).toHaveBeenLastCalledWith(league.leagueId, "gus@example.com", TEAM_2);
  });

  it("shows the server's refusal, and keeps the email typed", async () => {
    const app = openPage();
    app.joining.invite.mockResolvedValue("fay@example.com already has an invite to this league: resend it instead.");
    await userEvent.type(await screen.findByRole("textbox", { name: emailInvitesWords.emailLabel }), "fay@example.com");
    await userEvent.click(screen.getByRole("button", { name: emailInvitesWords.send }));

    expect((await screen.findByRole("alert")).textContent).toBe("fay@example.com already has an invite to this league: resend it instead.");
    expect((screen.getByRole("textbox", { name: emailInvitesWords.emailLabel }) as HTMLInputElement).value).toBe("fay@example.com");
  });

  it("asks for another team once the one picked has gone, and invites nobody until one is picked", async () => {
    const app = openPage(TWO_FREE);
    await userEvent.type(await screen.findByRole("textbox", { name: emailInvitesWords.emailLabel }), "gus@example.com");
    const box = screen.getByRole<HTMLSelectElement>("combobox", { name: emailInvitesWords.teamLabel });
    await userEvent.selectOptions(box, "Saka Potatoes");
    app.joining.showInvitesPage(SAKA_POTATOES_FILLED);

    const send = screen.getByRole<HTMLButtonElement>("button", { name: emailInvitesWords.send });
    expect(send.disabled).toBe(true);
    expect(box.selectedOptions[0].text).toBe(pickATeamWords);

    // "A new team" is a pick like any other, not the unpicked line.
    await userEvent.selectOptions(box, newTeamWords);
    await userEvent.click(send);
    expect(app.joining.invite).toHaveBeenCalledExactlyOnceWith(league.leagueId, "gus@example.com", null);
  });

  it("asks for a team once the one it first showed has gone, though nobody touched the box: a new team, when the league fills up", async () => {
    const app = openPage(TWO_FREE);
    await userEvent.type(await screen.findByRole("textbox", { name: emailInvitesWords.emailLabel }), "gus@example.com");
    const box = screen.getByRole<HTMLSelectElement>("combobox", { name: emailInvitesWords.teamLabel });
    expect(box.selectedOptions[0].text).toBe(newTeamWords);
    app.joining.showInvitesPage({ ...TWO_FREE, hasRoom: false });

    expect(box.selectedOptions[0].text).toBe(pickATeamWords);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: emailInvitesWords.send }).disabled).toBe(true);
  });

  it("with no team at first, starts on the first that comes free, and holds that one", async () => {
    const app = openPage({ ...TWO_FREE, hasRoom: false, teams: [page.teams[0]] });
    await screen.findByRole("textbox", { name: emailInvitesWords.emailLabel });
    app.joining.showInvitesPage({ ...TWO_FREE, hasRoom: false });
    const box = screen.getByRole<HTMLSelectElement>("combobox", { name: emailInvitesWords.teamLabel });
    expect(box.selectedOptions[0].text).toBe("Saka Potatoes");

    app.joining.showInvitesPage({ ...SAKA_POTATOES_FILLED, hasRoom: false });
    expect(box.selectedOptions[0].text).toBe(pickATeamWords);
  });

  it("in a full league with no vacated team, offers no team and sends nothing", async () => {
    openPage({ ...page, hasRoom: false, teams: [page.teams[0]] });
    expect((await screen.findAllByText(noTeamWords)).length).toBeGreaterThan(0);
    expect((screen.getByRole("button", { name: emailInvitesWords.send }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("the invite link", () => {
  it("is shown whole, to copy, and can be replaced or switched off", async () => {
    const app = openPage();
    const link = (await screen.findByRole("textbox", { name: inviteLinkWords.label })) as HTMLInputElement;
    expect(link.value).toBe(new URL(joinPath("the-token"), window.location.origin).href);
    expect(descriptionOf(link)).toBe(linkHint);

    await userEvent.click(screen.getByRole("button", { name: inviteLinkWords.replace }));
    await userEvent.click(screen.getByRole("button", { name: inviteLinkWords.switchOff }));
    expect(app.joining.makeLink).toHaveBeenCalledWith(league.leagueId);
    expect(app.joining.switchOffLink).toHaveBeenCalledWith(league.leagueId);
  });

  it("can be made when the league has none", async () => {
    const app = openPage({ ...page, linkToken: null });
    await userEvent.click(await screen.findByRole("button", { name: inviteLinkWords.make }));
    expect(app.joining.makeLink).toHaveBeenCalledWith(league.leagueId);
  });
});

describe("join requests", () => {
  it("are approved to the team chosen, a vacated one included, or refused", async () => {
    const app = openPage();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: requestsWords.teamLabel("eve@example.com") }), "Saka Potatoes");
    await userEvent.click(screen.getByRole("button", { name: requestsWords.approveLabel("eve@example.com") }));
    expect(app.joining.approve).toHaveBeenCalledWith("request-eve", TEAM_2);

    await userEvent.click(screen.getByRole("button", { name: requestsWords.refuseLabel("eve@example.com") }));
    expect(app.joining.refuse).toHaveBeenCalledWith("request-eve");
  });

  it("never approves to a team the commissioner didn't pick, once the one he picked has gone", async () => {
    const app = openPage({ ...TWO_FREE, hasRoom: false });
    const box = await screen.findByRole<HTMLSelectElement>("combobox", { name: requestsWords.teamLabel("eve@example.com") });
    await userEvent.selectOptions(box, "Saka Potatoes");
    app.joining.showInvitesPage({ ...SAKA_POTATOES_FILLED, hasRoom: false });

    const approve = screen.getByRole<HTMLButtonElement>("button", { name: requestsWords.approveLabel("eve@example.com") });
    expect(approve.disabled).toBe(true);
    expect(box.selectedOptions[0].text).toBe(pickATeamWords);

    await userEvent.selectOptions(box, "Kroos Control");
    await userEvent.click(approve);
    expect(app.joining.approve).toHaveBeenCalledExactlyOnceWith("request-eve", TEAM_3);
  });

  it("never approves to a team the commissioner never saw, once the one the box first showed has gone", async () => {
    const app = openPage({ ...TWO_FREE, hasRoom: false });
    const box = await screen.findByRole<HTMLSelectElement>("combobox", { name: requestsWords.teamLabel("eve@example.com") });
    expect(box.selectedOptions[0].text).toBe("Saka Potatoes");
    app.joining.showInvitesPage({ ...SAKA_POTATOES_FILLED, hasRoom: false });

    expect(box.selectedOptions[0].text).toBe(pickATeamWords);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: requestsWords.approveLabel("eve@example.com") }).disabled).toBe(true);
  });

  it("show the day each was asked", async () => {
    openPage();
    expect(await screen.findByText(requestsWords.asked(Date.UTC(2026, 9, 19)))).toBeTruthy();
  });
});

describe("while the server answers", () => {
  it("says the page is loading, to screen readers too", async () => {
    openApp(invitesPath(league.leagueId), commissioner, { joining: {} });
    await screen.findByRole("heading", { level: 1, name: INVITES_TITLE });
    expect(screen.getByRole("status").textContent).toBe(loadingWords);
  });
});

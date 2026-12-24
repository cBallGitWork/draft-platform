// A league's invites and join requests, for its runners (#73; spec/13 Joining, spec/15 Joining a
// league): what the page shows, and what each control asks of the seam.

import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { joinPath } from "../../../convex/joining/joiningShared";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { commissioner, league, managerIn, openApp, yourLeaguesHeading } from "../../support/src/shell.harness";
import { invitesPath } from "../../../src/joining/paths";
import type { InvitesPageData } from "../../../src/joining/seam";
import {
  deliveryWords,
  emailInvitesWords,
  emailWord,
  expiredWords,
  freeTeamWords,
  inviteColumns,
  inviteLinkWords,
  invitesCutWords,
  INVITES_TITLE,
  joinedWords,
  loadingWords,
  newTeamWords,
  noRequestsWords,
  noTeamWords,
  notYoursWords,
  pickATeamWords,
  requestsCutWords,
  requestsWords,
  teamsWords,
  waitingStrip,
} from "../../../src/joining/words";
import { dateWords, whenWords } from "../../../src/shared/when/words";

const TEAM_2 = "team-2" as Id<"teams">;
const TEAM_3 = "team-3" as Id<"teams">;
const inviteRow = (inviteId: string, email: string) =>
  ({ inviteId: inviteId as Id<"invites">, email, teamName: null, delivery: "sent", sentAt: Date.now(), expiresAt: Date.now() + DAY_MS, joinedTeamName: null, couldNotJoin: null }) as const;

const page: InvitesPageData = {
  leagueId: league.leagueId,
  leagueName: league.name,
  teams: [
    { teamId: "team-1" as Id<"teams">, name: "Team 1", managerEmail: "dan@example.com" },
    { teamId: TEAM_2, name: "Saka Potatoes", managerEmail: null },
  ],
  maxTeams: 12,
  hasRoom: true,
  linkToken: "the-token",
  invites: [
    { ...inviteRow("invite-ann", "ann@example.com"), expiresAt: Date.UTC(2030, 9, 27) },
    { ...inviteRow("invite-bob", "bob@example.com"), delivery: "waiting", teamName: "Saka Potatoes" },
    { ...inviteRow("invite-cat", "cat@example.com"), expiresAt: Date.now() - DAY_MS },
    { ...inviteRow("invite-dan", "dan@example.com"), joinedTeamName: "Team 1" },
  ],
  invitesCut: false,
  requests: [{ requestId: "request-eve" as Id<"joinRequests">, name: "Eve", email: "eve@example.com", askedAt: Date.UTC(2026, 9, 19) }],
  requestsCut: false,
};

const openPage = (invitesPage: InvitesPageData | null = page) =>
  openApp(invitesPath(league.leagueId), commissioner, { joining: { invitesPage } });
/** The page with two vacated teams, and then with one of them filled by a co-commissioner. */
const TWO_FREE: InvitesPageData = { ...page, teams: [...page.teams, { teamId: TEAM_3, name: "Kroos Control", managerEmail: null }] };
const SAKA_POTATOES_FILLED: InvitesPageData = { ...TWO_FREE, teams: TWO_FREE.teams.map((team) => (team.teamId === TEAM_2 ? { ...team, managerEmail: "hal@example.com" } : team)) };
const invitesTable = () => within(screen.getByRole("table", { name: emailInvitesWords.title }));
const inviteItem = (email: string) => invitesTable().getByText(email).closest("tr")!;
/** Opens the row naming someone, and what its panel holds. */
async function openRow(name: string) {
  await userEvent.click(await screen.findByRole("button", { name }));
  return within(screen.getByRole("region", { name }));
}
/** The panel of the one request, open with the page. */
const eve = async () => within(await screen.findByRole("region", { name: "Eve" }));
/** The box picking whom an invite is for. */
const forBox = () => screen.getByRole<HTMLSelectElement>("combobox", { name: inviteColumns.team.short });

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
    const ann = within(inviteItem("ann@example.com"));
    expect(ann.getByText(deliveryWords.sent.short)).toBeTruthy();
    expect(ann.getByText(newTeamWords)).toBeTruthy();
    expect(ann.getByText(dateWords(Date.UTC(2030, 9, 27)))).toBeTruthy();
    expect(within(inviteItem("bob@example.com")).getByText(deliveryWords.waiting.short)).toBeTruthy();
    expect(within(inviteItem("bob@example.com")).getByText("Saka Potatoes")).toBeTruthy();
    expect(within(inviteItem("cat@example.com")).getByText(expiredWords.short)).toBeTruthy();
    expect(within(inviteItem("dan@example.com")).getByText(joinedWords("Team 1").short)).toBeTruthy();
    expect(screen.getByText(waitingStrip(1)).getAttribute("role")).toBe("status");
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
    expect(await screen.findByText(deliveryWords.sent.short)).toBeTruthy();

    // A minute short of the hour, it's still live.
    act(() => vi.advanceTimersByTime(HOUR_MS - MINUTE_MS));
    expect(within(inviteItem("hal@example.com")).getByText(deliveryWords.sent.short)).toBeTruthy();

    // To the hour, then a minute on: by then the page has redrawn.
    act(() => vi.advanceTimersByTime(2 * MINUTE_MS));
    expect(within(inviteItem("hal@example.com")).getByText(expiredWords.short)).toBeTruthy();
  });

  it("resends or cancels an invite not yet taken up; one waiting for tomorrow isn't resent", async () => {
    const app = openPage();
    const cat = await openRow("cat@example.com");
    expect(cat.getByText(expiredWords.more!)).toBeTruthy();
    await userEvent.click(cat.getByRole("button", { name: emailInvitesWords.resend }));
    expect(app.joining.resendInvite).toHaveBeenCalledExactlyOnceWith("invite-cat");

    await userEvent.click((await openRow("ann@example.com")).getByRole("button", { name: emailInvitesWords.cancel }));
    expect(app.joining.cancelInvite).toHaveBeenCalledExactlyOnceWith("invite-ann");
    expect(screen.queryByRole("region", { name: "ann@example.com" })).toBeNull();

    const bob = await openRow("bob@example.com");
    expect(bob.getByText(deliveryWords.waiting.more!)).toBeTruthy();
    expect(bob.queryByRole("button", { name: emailInvitesWords.resend })).toBeNull();
    expect(bob.getByRole("button", { name: emailInvitesWords.cancel })).toBeTruthy();
    const dan = await openRow("dan@example.com");
    expect(dan.getByText(joinedWords("Team 1").more!)).toBeTruthy();
    expect(dan.queryByRole("button")).toBeNull();
  });

  it("counts the league's teams, and names those with no manager", async () => {
    openPage(TWO_FREE);
    const teams = within(await screen.findByRole("region", { name: teamsWords.title }));
    expect(teams.getByText("3").parentElement!.textContent).toBe("3 of 12");
    expect(teams.getByText("Saka Potatoes, Kroos Control")).toBeTruthy();
  });

  it("says so to someone who doesn't run the league", async () => {
    openPage(null);
    expect(await screen.findByText(notYoursWords)).toBeTruthy();
    expect(within(screen.getByRole("main")).queryByRole("button")).toBeNull();
  });
});

describe("inviting by email", () => {
  it("starts on the team with no manager its address names", async () => {
    openApp(`${invitesPath(league.leagueId)}?team=${TEAM_3}`, commissioner, { joining: { invitesPage: TWO_FREE } });
    await screen.findByRole("textbox", { name: emailWord });
    expect(forBox().selectedOptions[0].text).toBe(freeTeamWords("Kroos Control"));
  });

  it("invites the email to a new team, or to the vacated team chosen", async () => {
    const app = openPage();
    await userEvent.type(await screen.findByRole("textbox", { name: emailWord }), "fay@example.com");
    await userEvent.click(screen.getByRole("button", { name: emailInvitesWords.send }));
    expect(app.joining.invite).toHaveBeenLastCalledWith(league.leagueId, "fay@example.com", null);
    expect((screen.getByRole("textbox", { name: emailWord }) as HTMLInputElement).value).toBe("");

    await userEvent.type(screen.getByRole("textbox", { name: emailWord }), "gus@example.com");
    await userEvent.selectOptions(forBox(), freeTeamWords("Saka Potatoes"));
    await userEvent.click(screen.getByRole("button", { name: emailInvitesWords.send }));
    expect(app.joining.invite).toHaveBeenLastCalledWith(league.leagueId, "gus@example.com", TEAM_2);
  });

  it("shows the server's refusal, and keeps the email typed", async () => {
    const app = openPage();
    app.joining.invite.mockResolvedValue("fay@example.com already has an invite to this league: resend it instead.");
    await userEvent.type(await screen.findByRole("textbox", { name: emailWord }), "fay@example.com");
    await userEvent.click(screen.getByRole("button", { name: emailInvitesWords.send }));

    expect((await screen.findByRole("alert")).textContent).toBe("fay@example.com already has an invite to this league: resend it instead.");
    expect((screen.getByRole("textbox", { name: emailWord }) as HTMLInputElement).value).toBe("fay@example.com");
  });

  it("asks for another team once the one picked has gone, and invites nobody until one is picked", async () => {
    const app = openPage(TWO_FREE);
    await userEvent.type(await screen.findByRole("textbox", { name: emailWord }), "gus@example.com");
    const box = forBox();
    await userEvent.selectOptions(box, freeTeamWords("Saka Potatoes"));
    app.joining.showInvitesPage(SAKA_POTATOES_FILLED);

    const send = screen.getByRole<HTMLButtonElement>("button", { name: emailInvitesWords.send });
    expect(send.disabled).toBe(true);
    expect(box.selectedOptions[0].text).toBe(pickATeamWords);

    // "New team" is a pick like any other, not the unpicked line.
    await userEvent.selectOptions(box, newTeamWords);
    await userEvent.click(send);
    expect(app.joining.invite).toHaveBeenCalledExactlyOnceWith(league.leagueId, "gus@example.com", null);
  });

  it("asks for a team once the one it first showed has gone, though nobody touched the box: a new team, when the league fills up", async () => {
    const app = openPage(TWO_FREE);
    await userEvent.type(await screen.findByRole("textbox", { name: emailWord }), "gus@example.com");
    const box = forBox();
    expect(box.selectedOptions[0].text).toBe(newTeamWords);
    app.joining.showInvitesPage({ ...TWO_FREE, hasRoom: false });

    expect(box.selectedOptions[0].text).toBe(pickATeamWords);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: emailInvitesWords.send }).disabled).toBe(true);
  });

  it("with no team at first, starts on the first that comes free, and holds that one", async () => {
    const app = openPage({ ...TWO_FREE, hasRoom: false, teams: [page.teams[0]] });
    await screen.findByRole("textbox", { name: emailWord });
    app.joining.showInvitesPage({ ...TWO_FREE, hasRoom: false });
    const box = forBox();
    expect(box.selectedOptions[0].text).toBe(freeTeamWords("Saka Potatoes"));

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
  const LINK = new URL(joinPath("the-token"), window.location.origin).href;

  it("is shown whole, and can be replaced or switched off", async () => {
    const app = openPage();
    expect(((await screen.findByRole("textbox", { name: inviteLinkWords.label })) as HTMLInputElement).value).toBe(LINK);

    await userEvent.click(screen.getByRole("button", { name: inviteLinkWords.replace }));
    await userEvent.click(screen.getByRole("checkbox", { name: inviteLinkWords.on, checked: true }));
    expect(app.joining.makeLink).toHaveBeenCalledExactlyOnceWith(league.leagueId);
    expect(app.joining.switchOffLink).toHaveBeenCalledExactlyOnceWith(league.leagueId);
  });

  it("is copied, saying so", async () => {
    const user = userEvent.setup();
    openPage();
    await user.click(await screen.findByRole("button", { name: inviteLinkWords.copy }));
    expect(await screen.findByText(inviteLinkWords.copied)).toBeTruthy();
    expect(await navigator.clipboard.readText()).toBe(LINK);
  });

  it("says what to do when the browser won't copy it", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("not allowed"));
    openPage();
    await user.click(await screen.findByRole("button", { name: inviteLinkWords.copy }));
    expect((await screen.findByRole("alert")).textContent).toBe(inviteLinkWords.copyFailed);
    expect(screen.queryByText(inviteLinkWords.copied)).toBeNull();
  });

  it("can be made when the league has none", async () => {
    const app = openPage({ ...page, linkToken: null });
    await userEvent.click(await screen.findByRole("checkbox", { name: inviteLinkWords.on, checked: false }));
    expect(app.joining.makeLink).toHaveBeenCalledWith(league.leagueId);
    expect(screen.queryByRole("textbox", { name: inviteLinkWords.label })).toBeNull();
  });
});

describe("join requests", () => {
  const FAY = { requestId: "request-fay" as Id<"joinRequests">, name: "Fay", email: "fay@example.com", askedAt: Date.UTC(2026, 9, 20) };

  it("are approved to the team chosen, a vacated one included, or refused", async () => {
    const app = openPage({ ...page, requests: [...page.requests, FAY] });
    await userEvent.selectOptions((await eve()).getByRole("combobox", { name: requestsWords.team }), freeTeamWords("Saka Potatoes"));
    await userEvent.click((await eve()).getByRole("button", { name: requestsWords.approve }));
    expect(app.joining.approve).toHaveBeenCalledExactlyOnceWith("request-eve", TEAM_2);

    await userEvent.click((await openRow("Fay")).getByRole("button", { name: requestsWords.refuse }));
    expect(app.joining.refuse).toHaveBeenCalledExactlyOnceWith("request-fay");
  });

  it("once one is answered, open nobody else, so a second press never lets in whoever was next", async () => {
    openPage({ ...page, requests: [...page.requests, FAY] });
    await userEvent.click((await eve()).getByRole("button", { name: requestsWords.approve }));
    expect(screen.queryByRole("button", { name: requestsWords.approve })).toBeNull();
  });

  it("stay open, saying why, when the answer is refused", async () => {
    const app = openPage();
    app.joining.approve.mockResolvedValue(refusals.notRunner);
    await userEvent.click((await eve()).getByRole("button", { name: requestsWords.approve }));
    expect((await (await eve()).findByRole("alert")).textContent).toBe(refusals.notRunner);
  });

  it("say so when no one is waiting", async () => {
    openPage({ ...page, requests: [] });
    expect(await screen.findByText(noRequestsWords)).toBeTruthy();
  });

  it("never approves to a team the commissioner didn't pick, once the one he picked has gone", async () => {
    const app = openPage({ ...TWO_FREE, hasRoom: false });
    const box = (await eve()).getByRole<HTMLSelectElement>("combobox", { name: requestsWords.team });
    await userEvent.selectOptions(box, freeTeamWords("Saka Potatoes"));
    app.joining.showInvitesPage({ ...SAKA_POTATOES_FILLED, hasRoom: false });

    const approve = screen.getByRole<HTMLButtonElement>("button", { name: requestsWords.approve });
    expect(approve.disabled).toBe(true);
    expect(box.selectedOptions[0].text).toBe(pickATeamWords);

    await userEvent.selectOptions(box, freeTeamWords("Kroos Control"));
    await userEvent.click(approve);
    expect(app.joining.approve).toHaveBeenCalledExactlyOnceWith("request-eve", TEAM_3);
  });

  it("never approves to a team the commissioner never saw, once the one the box first showed has gone", async () => {
    const app = openPage({ ...TWO_FREE, hasRoom: false });
    const box = (await eve()).getByRole<HTMLSelectElement>("combobox", { name: requestsWords.team });
    expect(box.selectedOptions[0].text).toBe(freeTeamWords("Saka Potatoes"));
    app.joining.showInvitesPage({ ...SAKA_POTATOES_FILLED, hasRoom: false });

    expect(box.selectedOptions[0].text).toBe(pickATeamWords);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: requestsWords.approve }).disabled).toBe(true);
  });

  it("show the day each was asked", async () => {
    openPage();
    expect((await eve()).getByText(whenWords(Date.UTC(2026, 9, 19)))).toBeTruthy();
  });
});

describe("while the server answers", () => {
  it("says the page is loading, to screen readers too", async () => {
    openApp(invitesPath(league.leagueId), commissioner, { joining: {} });
    await screen.findByRole("heading", { level: 1, name: INVITES_TITLE });
    expect(screen.getByRole("status").textContent).toBe(loadingWords);
  });
});

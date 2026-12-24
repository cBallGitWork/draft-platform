// Feedback to the admin (#357; spec/12 The frame, spec/15 The admin): the top bar's Feedback link
// opens one text box, which sends to the admin; the admin reads what was sent on his dashboard's
// Feedback tab, with who sent it and when.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { feedbackRefusals } from "../../../convex/feedback/feedback";
import { FEEDBACK_MAX, FEEDBACK_SHOWN } from "../../../convex/feedback/feedbackLimits";
import { JOIN_PATH, joinPath } from "../../../convex/joining/joiningShared";
import { MINUTE_MS } from "../../../convex/shared/time";
import { ADMIN_FEEDBACK_PATH, ADMIN_FEEDS_PATH } from "../../../src/admin/paths";
import {
  ADMIN_TITLE,
  adminTabsLabel,
  feedbackListTitle,
  feedbackLoadingWords,
  feedbackTabWords,
  feedbackWords,
  moreFeedbackWords,
  noFeedbackWords,
} from "../../../src/admin/words";
import { FEEDBACK_PATH } from "../../../src/feedback/paths";
import type { FeedbackList } from "../../../src/feedback/seam";
import { FEEDBACK_TITLE, feedbackHint, feedbackLinkWords, messageLabel, sendFailedWords, sendWords, sentWords } from "../../../src/feedback/words";
import { TABLE_PATH } from "../../../src/frame/menu";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { SIGN_IN_PATH } from "../../../src/signIn/paths";
import { whenWords } from "../../../src/shared/when/words";
import { descriptionOf } from "../../support/src/describedBy";
import { admin, commissioner, expectSentToLeagues, manager, newcomer, openApp, visitor } from "../../support/src/shell.harness";

const SENT_AT = Date.parse("2026-10-24T20:00:00Z");
const entry = (number: number, from: string, message: string, read = false, page: string | null = null): FeedbackList["entries"][number] => ({
  feedbackId: `feedback-${number}` as Id<"feedback">,
  from,
  at: SENT_AT - number * MINUTE_MS,
  message,
  page,
  read,
});

const box = () => screen.getByRole("textbox", { name: messageLabel });

describe("the Feedback link", () => {
  it("#357 Done: a manager's top bar has it, and it opens one text box", async () => {
    const app = openApp(TABLE_PATH, manager);
    await userEvent.click(await screen.findByRole("link", { name: feedbackLinkWords }));
    expect(app.path()).toBe(FEEDBACK_PATH);
    expect(screen.getByRole("heading", { level: 1, name: FEEDBACK_TITLE })).toBeTruthy();
    expect(screen.getAllByRole("textbox")).toEqual([box()]);
    expect(box().getAttribute("maxlength")).toBe(`${FEEDBACK_MAX}`);
  });

  it("someone in no league has it too", async () => {
    const app = openApp(LEAGUES_PATH, newcomer);
    await userEvent.click(await screen.findByRole("link", { name: feedbackLinkWords }));
    expect(app.path()).toBe(FEEDBACK_PATH);
  });

  it("S15.16: the message sent carries the address of the page the link was followed from", async () => {
    const page = `${TABLE_PATH}?view=form`;
    const app = openApp(page, manager);
    await userEvent.click(await screen.findByRole("link", { name: feedbackLinkWords }));
    await userEvent.type(box(), "The form column is blank.");
    await userEvent.click(screen.getByRole("button", { name: sendWords }));
    expect(app.feedback.send).toHaveBeenCalledWith("The form column is blank.", page);
  });

  it("S15.16: followed again from Feedback itself, it keeps the page Feedback came from", async () => {
    const app = openApp(TABLE_PATH, manager);
    await userEvent.click(await screen.findByRole("link", { name: feedbackLinkWords }));
    await userEvent.click(screen.getByRole("link", { name: feedbackLinkWords }));
    await userEvent.type(box(), "Still blank.");
    await userEvent.click(screen.getByRole("button", { name: sendWords }));
    expect(app.feedback.send).toHaveBeenCalledWith("Still blank.", TABLE_PATH);
  });

  it("S15.18: followed from an invite link, it sends the page without the invite's token", async () => {
    const app = openApp(joinPath("secret-token"), manager);
    await userEvent.click(await screen.findByRole("link", { name: feedbackLinkWords }));
    expect(app.path()).toBe(FEEDBACK_PATH);
    await userEvent.type(box(), "The invite looks odd.");
    await userEvent.click(screen.getByRole("button", { name: sendWords }));
    expect(app.feedback.send).toHaveBeenCalledWith("The invite looks odd.", JOIN_PATH);
  });

  it("S15.18: a page in Feedback's own address is kept only as a report keeps it", async () => {
    const app = openApp(`${FEEDBACK_PATH}?page=${encodeURIComponent(joinPath("secret-token"))}`, manager);
    await userEvent.type(await screen.findByRole("textbox", { name: messageLabel }), "Typed.");
    await userEvent.click(screen.getByRole("button", { name: sendWords }));
    expect(app.feedback.send).toHaveBeenCalledWith("Typed.", JOIN_PATH);
  });

  it("a visitor is sent to sign in", async () => {
    const app = openApp(FEEDBACK_PATH, visitor);
    await waitFor(() => expect(app.path()).toBe(SIGN_IN_PATH));
  });
});

describe("sending", () => {
  it("#357 Done: what's typed goes to the admin, the box empties and it says it was sent", async () => {
    const app = openApp(FEEDBACK_PATH, manager);
    await userEvent.type(await screen.findByRole("textbox", { name: messageLabel }), "The table looks wrong.");
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");
    await userEvent.click(screen.getByRole("button", { name: sendWords }));

    expect(app.feedback.send).toHaveBeenCalledWith("The table looks wrong.", undefined);
    await waitFor(() => expect(status.textContent).toBe(sentWords));
    expect(screen.getByRole("status")).toBe(status);
    expect(box()).toHaveProperty("value", "");
  });

  it("the box is described by its hint, for screen readers", async () => {
    openApp(FEEDBACK_PATH, manager);
    expect(descriptionOf(await screen.findByRole("textbox", { name: messageLabel }))).toBe(feedbackHint);
  });

  it("S15.19: the hint says what's sent goes on the public bug list under the team's name", async () => {
    openApp(FEEDBACK_PATH, manager);
    expect(await screen.findByText(feedbackHint)).toBeTruthy();
    expect(feedbackHint).toMatch(/public bug list under your team's name/);
  });

  it("the server's refusal is said in the alert strip, and what was typed stays", async () => {
    const app = openApp(FEEDBACK_PATH, manager);
    app.feedback.send.mockResolvedValue(feedbackRefusals.blank);
    await userEvent.type(await screen.findByRole("textbox", { name: messageLabel }), "   ");
    await userEvent.click(screen.getByRole("button", { name: sendWords }));

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", feedbackRefusals.blank);
    expect(screen.queryByText(sentWords)).toBeNull();
    expect(box()).toHaveProperty("value", "   ");
  });
});

describe("a send that fails (#2306)", () => {
  // The live seam answers a failed send with sendFailedWords (liveFeedback.test.tsx).
  it("UI-131 (spec/12 The frame, the alert strip): plain words say the send failed, and what was typed stays to send again", async () => {
    const app = openApp(FEEDBACK_PATH, manager);
    app.feedback.send.mockResolvedValue(sendFailedWords);
    await userEvent.type(await screen.findByRole("textbox", { name: messageLabel }), "Scores look wrong");
    await userEvent.click(screen.getByRole("button", { name: sendWords }));

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", sendFailedWords);
    expect(screen.queryByText(sentWords)).toBeNull();
    expect(box()).toHaveProperty("value", "Scores look wrong");
  });
});

describe("the admin's Feedback tab", () => {
  const openList = (list: FeedbackList) => openApp(ADMIN_FEEDBACK_PATH, admin, { feedback: { list } });

  it("#357 Done: lists what was sent, newest first, with who sent it and when", async () => {
    openList({ entries: [entry(1, "ann@example.com", "Newest.\nTwo lines."), entry(2, "bob@example.com", "Older.")], more: false });
    const items = within(await screen.findByRole("list", { name: feedbackListTitle })).getAllByRole("listitem");
    const { markRead, remove } = feedbackWords;
    expect(items.map((item) => item.textContent)).toEqual([
      `ann@example.com${whenWords(SENT_AT - MINUTE_MS)}${markRead}${remove}Newest.\nTwo lines.`,
      `bob@example.com${whenWords(SENT_AT - 2 * MINUTE_MS)}${markRead}${remove}Older.`,
    ]);
  });

  it("S15.16: each message shows the page it was sent from beside the time, and one with none shows neither a blank nor a guess", async () => {
    openApp(ADMIN_FEEDBACK_PATH, admin, { feedback: { list: { entries: [entry(1, "ann@example.com", "Blank column.", false, "/table?view=form"), entry(2, "bob@example.com", "Old.")], more: false } } });
    const page = await screen.findByText("/table?view=form");
    expect(page.previousElementSibling?.textContent).toBe(whenWords(SENT_AT - MINUTE_MS));
    expect(screen.getByText(whenWords(SENT_AT - 2 * MINUTE_MS)).nextElementSibling?.querySelector("button")).toBeTruthy();
  });

  it("S15.7: a message marked read says so, and has no Mark read", async () => {
    openList({ entries: [entry(1, "ann@example.com", "Seen it.", true)], more: false });
    const item = within(await screen.findByRole("list", { name: feedbackListTitle })).getByRole("listitem");
    expect(within(item).getByText(feedbackWords.read)).toBeTruthy();
    expect(within(item).queryByRole("button", { name: feedbackWords.markReadLabel("ann@example.com") })).toBeNull();
  });

  it("S15.7: Mark read marks that message read", async () => {
    const app = openList({ entries: [entry(1, "ann@example.com", "Newest."), entry(2, "bob@example.com", "Older.")], more: false });
    await userEvent.click(await screen.findByRole("button", { name: feedbackWords.markReadLabel("bob@example.com") }));
    expect(app.feedback.markRead).toHaveBeenCalledWith("feedback-2");
  });

  it("S15.7: Delete asks first; Keep it deletes nothing, Delete it deletes that message", async () => {
    const app = openList({ entries: [entry(1, "ann@example.com", "Newest.")], more: false });
    await userEvent.click(await screen.findByRole("button", { name: feedbackWords.removeLabel("ann@example.com") }));
    expect(screen.getByText(feedbackWords.confirm("ann@example.com"))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: feedbackWords.no }));
    expect(screen.queryByText(feedbackWords.confirm("ann@example.com"))).toBeNull();
    expect(app.feedback.remove).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: feedbackWords.removeLabel("ann@example.com") }));
    await userEvent.click(screen.getByRole("button", { name: feedbackWords.yes }));
    expect(app.feedback.remove).toHaveBeenCalledWith("feedback-1");
  });

  it("a refused change is said in the alert strip", async () => {
    const app = openList({ entries: [entry(1, "ann@example.com", "Newest.")], more: false });
    app.feedback.markRead.mockResolvedValue(feedbackRefusals.gone);
    await userEvent.click(await screen.findByRole("button", { name: feedbackWords.markReadLabel("ann@example.com") }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", feedbackRefusals.gone);
  });

  it("says when nothing has been sent", async () => {
    openList({ entries: [], more: false });
    expect(await screen.findByText(noFeedbackWords)).toBeTruthy();
    expect(screen.queryByRole("list", { name: feedbackListTitle })).toBeNull();
  });

  it(`says so past the newest ${FEEDBACK_SHOWN}, never a silent cut`, async () => {
    openList({ entries: [entry(1, "ann@example.com", "Newest.")], more: true });
    expect(await screen.findByText(moreFeedbackWords(FEEDBACK_SHOWN))).toBeTruthy();
  });

  it("says so while the list loads", async () => {
    openApp(ADMIN_FEEDBACK_PATH, admin, { feedback: { loading: true } });
    expect(await screen.findByRole("status")).toHaveProperty("textContent", feedbackLoadingWords);
  });

  it("is a tab of the dashboard, reached from the others and marked when on it", async () => {
    const app = openApp(ADMIN_FEEDS_PATH, admin);
    // The admin's top bar has its own Feedback link, so the tab is found among the tabs.
    const tab = async () => within(await screen.findByRole("navigation", { name: adminTabsLabel })).getByRole("link", { name: feedbackTabWords });
    await userEvent.click(await tab());
    expect(app.path()).toBe(ADMIN_FEEDBACK_PATH);
    expect(screen.getByRole("heading", { level: 1, name: ADMIN_TITLE })).toBeTruthy();
    expect((await tab()).getAttribute("aria-current")).toBe("page");
  });

  it("#357 Done: anyone else is sent back to Your leagues", async () => {
    const app = await expectSentToLeagues(ADMIN_FEEDBACK_PATH, commissioner);
    expect(app.feedback.useFeedbackList).not.toHaveBeenCalled();
  });
});

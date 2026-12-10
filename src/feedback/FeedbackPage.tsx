import { Link, useRouterState } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { appPathWithoutSecrets } from "../../convex/signIn/nextPath";
import { FEEDBACK_MAX } from "../../convex/feedback/feedbackLimits";
import { PANEL_BODY, PageSection, Problem, Status } from "../ui/Panel";
import { useChange } from "../shared/useChange";
import { FEEDBACK_PATH, feedbackSearchOf } from "./paths";
import type { FeedbackSeam } from "./seam";
import { FEEDBACK_TITLE, feedbackHint, feedbackLinkWords, messageLabel, sendWords, sentWords } from "./words";

const MESSAGE_ID = "feedback-message";
const HINT_ID = "feedback-hint";

/** How many lines the box shows before it scrolls. */
const MESSAGE_ROWS = 8;

/** The top bar's Feedback link (spec/12 The frame), on either signed-in frame. It carries the page
 *  it was followed from, so the report says where the problem was (#2880); followed from Feedback
 *  itself, it keeps the page that one came from. Never an invite's token or a sign-in code (S15.18). */
export function FeedbackLink() {
  const page = useRouterState({
    select: ({ location }) => (location.pathname === FEEDBACK_PATH ? feedbackSearchOf(location.search).page : appPathWithoutSecrets(location.href)),
  });
  return (
    <Link to={FEEDBACK_PATH} search={{ page }} className="flex min-h-tap items-center px-4 text-lead">
      {feedbackLinkWords}
    </Link>
  );
}

/** What the Feedback link opens (spec/15 The admin): one text box, sent to the admin's dashboard,
 *  with no email. */
export function FeedbackPage({ send, page }: { send: FeedbackSeam["send"]; page: string | undefined }) {
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, problem, run } = useChange();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSent(false);
    if (await run(() => send(message, page))) {
      setSent(true);
      setMessage("");
    }
  }

  return (
    <PageSection title={FEEDBACK_TITLE} className="max-w-xl bg-panel">
      <Problem problem={problem} />
      <Status words={sent ? sentWords : null} className="px-3 pt-2 text-derived" />
      <form onSubmit={submit} className={PANEL_BODY}>
        <p id={HINT_ID} className="text-muted">
          {feedbackHint}
        </p>
        <label htmlFor={MESSAGE_ID} className="font-semibold">
          {messageLabel}
        </label>
        <textarea
          id={MESSAGE_ID}
          required
          maxLength={FEEDBACK_MAX}
          rows={MESSAGE_ROWS}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          aria-describedby={HINT_ID}
          className="text-box py-1"
        />
        <button type="submit" disabled={busy} className="action self-start">
          {sendWords}
        </button>
      </form>
    </PageSection>
  );
}

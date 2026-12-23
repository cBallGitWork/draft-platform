// Error reports to Sentry: off without a DSN, started with one, and nothing personal sent.

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { JOIN_PATH, joinPath } from "../../../convex/joining/joiningShared";
import { SECRET_PARAMS } from "../../../convex/signIn/nextPath";
import { silenceConsoleError, silenceConsoleWarn } from "../../support/console.setup";
import {
  COMMIT_SHA_ENV,
  LOCAL_ENVIRONMENT,
  NO_PERSONAL_DATA,
  REMOVED,
  ReportedApp,
  SENTRY_DSN_ENV,
  UNSCRUBBED_LOG,
  VERCEL_ENV_ENV,
  reportingRootOptions,
  scrubbed,
  startErrorReports,
} from "../../../src/app/errorReports";
import { readFailedWords, retryWords } from "../../../src/frame/words";
import { SIGN_IN_PATH, signInAddress, testSignInAddress } from "../../../src/signIn/paths";

const sentry = vi.hoisted(() => ({ init: vi.fn() }));
vi.mock("@sentry/react", async (importOriginal) => ({ ...(await importOriginal<object>()), init: sentry.init }));

const DSN = "https://key@o1.ingest.sentry.io/2";

test("without a DSN, Sentry never starts and the root keeps React's own options", () => {
  expect(startErrorReports({})).toBe(false);
  expect(startErrorReports({ [SENTRY_DSN_ENV]: "" })).toBe(false);
  expect(sentry.init).not.toHaveBeenCalled();
  expect(reportingRootOptions(false)).toBeUndefined();
});

test("with a DSN, Sentry starts with Vercel's environment and commit, no tracing and no personal data", () => {
  expect(startErrorReports({ [SENTRY_DSN_ENV]: DSN, [VERCEL_ENV_ENV]: "preview", [COMMIT_SHA_ENV]: "abc123" })).toBe(true);
  expect(sentry.init).toHaveBeenCalledWith(
    expect.objectContaining({ dsn: DSN, environment: "preview", release: "abc123", dataCollection: NO_PERSONAL_DATA, tracesSampleRate: 0 }),
  );
  expect(reportingRootOptions(true)?.onCaughtError).toBeTypeOf("function");
});

test("a build outside Vercel reports as local, with no release", () => {
  startErrorReports({ [SENTRY_DSN_ENV]: DSN });
  expect(sentry.init).toHaveBeenCalledWith(expect.objectContaining({ environment: LOCAL_ENVIRONMENT, release: undefined }));
});

test("a report loses its user, every email address and a sign-in link's code", () => {
  const event = {
    user: { email: "craig@example.com", id: "u1" },
    message: "craig@example.com isn't allowed",
    breadcrumbs: [{ data: { from: "/?code=123456&x=1", to: "/" } }],
  };
  const sent = scrubbed(event);
  expect(sent).not.toHaveProperty("user");
  expect(sent?.message).toBe(`${REMOVED} isn't allowed`);
  expect(sent?.breadcrumbs[0]?.data.from).toBe(`/?code=${REMOVED}&x=1`);
});

test.each(SECRET_PARAMS)("a report loses the secret an address carries under %s, plain or inside a sign-in's next", (param) => {
  const address = `/?${param}=TOKEN&x=1`;
  const sent = scrubbed({ from: address, to: signInAddress({ next: address }), later: signInAddress({ next: `/?x=1&${param}=TOKEN` }) });
  expect(sent?.from).toBe(`/?${param}=${REMOVED}&x=1`);
  expect(JSON.stringify(sent)).not.toContain("TOKEN");
  expect(sent?.to).toContain(`${SIGN_IN_PATH}?next=`);
});

test("S20.28: a report loses a test manager's token after the address's #, plain or encoded", () => {
  const address = testSignInAddress("TOKEN");
  const sent = scrubbed({ from: address, to: encodeURIComponent(address), message: `Failed at "${address}"` });
  expect(sent?.from).toBe(testSignInAddress("").concat(REMOVED));
  expect(JSON.stringify(sent)).not.toContain("TOKEN");
});

test("a report loses an invite link's token, plain or inside a sign-in's next", () => {
  const sent = scrubbed({ from: `${joinPath("TOKEN")}?x=1`, to: signInAddress({ next: joinPath("TOKEN") }) });
  expect(sent?.from).toBe(`${JOIN_PATH}/${REMOVED}?x=1`);
  expect(JSON.stringify(sent)).not.toContain("TOKEN");
});

test("a report quoting an address in its message is still sent, without the secret", () => {
  const sent = scrubbed({ message: `Failed at "/?${SECRET_PARAMS[0]}=TOKEN" then "${joinPath("TOKEN")}"` });
  expect(sent?.message).toBe(`Failed at "/?${SECRET_PARAMS[0]}=${REMOVED}" then "${JOIN_PATH}/${REMOVED}"`);
});

test("a report quoting an email address in its message is still sent, without it", () => {
  expect(scrubbed({ message: 'No account for "craig@example.com" here' })?.message).toBe(`No account for "${REMOVED}" here`);
});

test("a report that can't be read as text is dropped, and the console says so", () => {
  const warned = silenceConsoleWarn();
  const looped: { self?: unknown } = {};
  looped.self = looped;
  expect(scrubbed(looped)).toBeNull();
  expect(warned).toHaveBeenCalledWith(UNSCRUBBED_LOG, expect.any(TypeError));
});

test("anything the inner boundaries miss shows the failed-read screen, and Retry draws the app again", async () => {
  silenceConsoleError();
  let broken = true;
  function Breaks() {
    if (broken) throw new Error("drawing failed");
    return <p>drawn</p>;
  }
  render(
    <ReportedApp>
      <Breaks />
    </ReportedApp>,
  );
  expect(screen.getByText(readFailedWords)).toBeTruthy();
  broken = false;
  await userEvent.click(screen.getByRole("button", { name: retryWords }));
  expect(screen.getByText("drawn")).toBeTruthy();
});

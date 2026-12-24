// Regression cases LG-016, LG-020 and LG-023 (#2330, part of #2302): sign-in across a second
// device, a second tab and a server that can't be reached, in a real browser on the throwaway
// server. Each uses people of its own (`newSeed`), leaving the run's seed inside ASKS_PER_HOUR.

import { expect, test } from "@playwright/test";
import { signOutWords } from "../../src/frame/words";
import { linkProblemWords, replyWords, signInWords } from "../../src/signIn/words";
import { askForLink, caughtLink, freshPage, newSeed, showsSignedIn, signInByCaughtEmail, WAIT_MS } from "../support/e2eSignIn";

/** The app's socket to Convex, which Convex Auth's client redeems a link's code over. */
const SYNC_SOCKET = /\/api\/[^/]+\/sync$/;

/** Whether a message the app sends on its socket redeems a link's code (`auth:signIn`; a refresh
 *  goes over HTTP instead). */
function redeemsCode(message: unknown): boolean {
  if (typeof message !== "string") return false;
  const { type, udfPath, args } = JSON.parse(message);
  return type === "Action" && udfPath === "auth:signIn" && args?.[0]?.params?.code !== undefined;
}

test("LG-016 S02.2: a link asked for on the laptop and opened on the phone signs the phone in, and the laptop stays signed out", async ({ page, browser, request, baseURL }) => {
  const [ann] = (await newSeed()).managers;
  await page.goto("/");
  const since = await askForLink(page, ann);
  await expect(page.getByText(replyWords.checkYourEmail)).toBeVisible();
  const link = await caughtLink(request, ann, since, baseURL!);

  const phone = await freshPage(browser, baseURL!);
  await phone.goto(link);
  await showsSignedIn(phone);

  await page.reload();
  await expect(page.getByLabel(signInWords.emailLabel)).toBeVisible({ timeout: WAIT_MS });
  await expect(page.getByRole("button", { name: signOutWords })).toHaveCount(0);
});

test("LG-020 S02.3: signed out in one tab, the other tab drops to the sign-in page, and stays there once reloaded", async ({ page, request, baseURL }) => {
  const [ann] = (await newSeed()).managers;
  await signInByCaughtEmail(page, request, baseURL!, ann);
  const tab2 = await page.context().newPage();
  await tab2.goto("/");
  await showsSignedIn(tab2);

  await page.getByRole("button", { name: signOutWords }).click();

  // Tab 2 hears the token go from the shared store and is seen as nobody, with no reload.
  await expect(tab2.getByLabel(signInWords.emailLabel)).toBeVisible({ timeout: WAIT_MS });
  await expect(tab2.getByRole("button", { name: signOutWords })).toHaveCount(0);
  await tab2.reload();
  await expect(tab2.getByLabel(signInWords.emailLabel)).toBeVisible({ timeout: WAIT_MS });
  await expect(tab2.getByRole("button", { name: signOutWords })).toHaveCount(0);
});

test("LG-023 S02.2: a link opened while the server can't be reached says it couldn't be checked, and opened again once it can, it still signs in", async ({ page, request, baseURL }) => {
  const [ann] = (await newSeed()).managers;
  await page.goto("/");
  const since = await askForLink(page, ann);
  const link = await caughtLink(request, ann, since, baseURL!);

  // The server goes as the code is sent: the socket closes before it arrives, which fails the
  // redeem as a server that can't be reached does, and never reaches the server to spend the link.
  let serverDown = true;
  await page.routeWebSocket(SYNC_SOCKET, (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => (serverDown && redeemsCode(message) ? socket.close() : server.send(message)));
  });
  await page.goto(link);
  await expect(page.getByText(linkProblemWords.unchecked)).toBeVisible({ timeout: WAIT_MS });
  await expect(page.getByRole("button", { name: signOutWords })).toHaveCount(0);

  serverDown = false;
  await page.goto(link);
  await showsSignedIn(page);
});

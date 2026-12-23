import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { ASKS_PER_HOUR } from "../../../convex/signIn/signInLinks";
import { TEST_SIGN_IN_LIFETIME_MS } from "../../../convex/signIn/testManager";
import { ADMIN, ask, fakeResend, openLink, sentToday, signInDeployment, SITE_URL, type SentEmail } from "../../support/convex/signIn.harness";
import { everyRow, type TestConvex } from "../../support/convex/test.harness";

// The admin's way in to staging with no email (spec/20 S20.50): the ordinary sign-in link, made for
// the command that opens it.

let t: TestConvex;
let sent: SentEmail[];
beforeEach(async () => {
  t = await signInDeployment();
  sent = fakeResend();
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
});

const make = () => t.mutation(internal.signIn.adminLink.make, {});
const codeIn = (link: string) => new URL(link).searchParams.get("code")!;
const signedIn = () =>
  t.run(async (ctx) => Promise.all((await ctx.db.query("authSessions").collect()).map(async ({ userId }) => (await ctx.db.get("users", userId))?.email)));

test("S20.50: the link opens staging signed in as the admin, once, and emails nobody", async () => {
  const link = await make();
  expect(new URL(link).origin).toBe(SITE_URL);

  expect(await openLink(t, codeIn(link))).not.toBeNull();
  expect(await signedIn()).toEqual([ADMIN]);
  expect(await openLink(t, codeIn(link))).toBeNull();
  expect(sent).toEqual([]);
  expect(await sentToday(t)).toBe(0);
});

test("S20.50: it signs in the account the admin already has", async () => {
  await openLink(t, codeIn(await make()));
  await openLink(t, codeIn(await make()));
  expect(await t.run((ctx) => ctx.db.query("users").collect())).toHaveLength(1);
});

test("S20.50: it works for a minute", async () => {
  const link = await make();
  vi.setSystemTime(Date.now() + TEST_SIGN_IN_LIFETIME_MS + 1);
  expect(await openLink(t, codeIn(link))).toBeNull();
  expect(await signedIn()).toEqual([]);
});

test("S20.50: it takes none of the links the admin may ask for in an hour, and is kept nowhere as it is", async () => {
  for (let i = 0; i < ASKS_PER_HOUR; i += 1) {
    const link = await make();
    expect(JSON.stringify(await everyRow(t))).not.toContain(codeIn(link));
  }
  expect(await ask(t, ADMIN)).toBe("checkYourEmail");
  expect(sent).toHaveLength(1);
});

test("S20.50: without the test-only setting, as on live, it refuses and writes nothing", async () => {
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  const before = await everyRow(t);
  await expect(make()).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
  expect(await everyRow(t)).toEqual(before);
});

import { beforeEach, expect, test } from "vitest";
import { bylineOf } from "../../../convex/mail/letters";
import { adminByline } from "../../../convex/mail/letterWords";
import { ADMIN, ANN } from "../../support/convex/leagues.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";

// How whoever did something is named in letters, refusals and the Transactions tab: the admin by
// adminByline, anyone else by their email.

beforeEach(async () => {
  await signInDeployment();
});

test("the admin's email is named by the admin's byline", () => {
  expect(bylineOf(ADMIN)).toBe(adminByline);
});

test("S16.11: anyone else is named by their display name, never their email", () => {
  expect(bylineOf(ANN)).toBe(ANN.split("@")[0]);
});

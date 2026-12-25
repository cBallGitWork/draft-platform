import { beforeEach, expect, test } from "vitest";
import { bylineOf } from "../../../convex/mail/letters";
import { letterAsRead } from "../../../convex/mail/letterMoments";
import { adminByline } from "../../../convex/mail/letterWords";
import { ADMIN, ANN } from "../../support/convex/leagues.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";

// How whoever did something is named in letters: the admin by adminByline, anyone else by their
// display name as the letter is read.

beforeEach(async () => {
  await signInDeployment();
});

test("the admin's email is named by the admin's byline", () => {
  expect(bylineOf(ADMIN)).toBe(adminByline);
});

test("S16.11, S25.13: anyone else is named by their display name as the letter is read, never their email", () => {
  const read = letterAsRead({ subject: bylineOf(ANN), body: "" }, undefined, new Map([[ANN, "Ann the Gaffer"]]));
  expect(read.subject).toBe("Ann the Gaffer");
});

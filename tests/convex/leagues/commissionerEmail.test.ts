import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { PRODUCT_NAME } from "../../../convex/shared/product";
import { SIGN_IN_SUBJECT_START } from "../../../convex/signIn/signInEmail";
import { COMMISSIONER, LEAGUE_NAME, MANAGERS, actingAs, adminCreatesLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { SITE_URL, ask, fakeResend, linkCode, signInDeployment, type SentEmail } from "../../support/convex/signIn.harness";
import { everyJobRuns } from "../../support/convex/test.harness";

// A newly named commissioner's first email says which league they're running (spec/13 S13.24).

const RUNNING = `You're running ${LEAGUE_NAME}`;

/** Whether `email` says it is for running the test league, in its subject and its first line,
 *  and still carries a sign-in link. */
function namesTheLeague(email: SentEmail): boolean {
  const [first] = email.text.split("\n");
  return email.subject.startsWith(`${RUNNING} on ${PRODUCT_NAME}`) && first.startsWith(RUNNING) && linkCode(email).length > 0;
}

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
});

describe("a new commissioner's first email", () => {
  test("S13.24: naming one with no account sends an email naming the league before the sign-in link", async () => {
    const sent = fakeResend();
    await adminCreatesLeague(t);

    expect(sent.map((email) => email.to)).toEqual([COMMISSIONER]);
    expect(namesTheLeague(sent[0])).toBe(true);
  });

  test("S13.24: one named later is told by name which league they're running too", async () => {
    fakeResend();
    const leagueId = await adminCreatesLeague(t);
    const sent = fakeResend();
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.leagues.leagues.nameCommissioner, { leagueId, email: MANAGERS[0] });
    await everyJobRuns(t);

    expect(sent.map((email) => email.to)).toEqual([MANAGERS[0]]);
    expect(namesTheLeague(sent[0])).toBe(true);
  });

  test("S13.24: a sign-in link asked for on the sign-in page is the ordinary email, naming no league", async () => {
    fakeResend();
    await adminCreatesLeague(t);
    const sent = fakeResend();
    await ask(t, COMMISSIONER);

    expect(sent).toHaveLength(1);
    expect(sent[0].subject.startsWith(SIGN_IN_SUBJECT_START)).toBe(true);
    expect(sent[0].text).not.toContain(LEAGUE_NAME);
    expect(sent[0].text).toContain(`${SITE_URL}/?code=`);
  });
});

// The router's guards on a league's own pages: its invites open only for whoever runs the league,
// and a league being deleted is frozen and hidden (spec/13, Deleting), so its invites and Rules send
// even its commissioner back to Your leagues.

import { cleanup } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Session } from "../../../src/signIn/seam";
import { invitesPath } from "../../../src/joining/paths";
import { rulesPath } from "../../../src/leagueSettings/paths";
import { adminSeeing, beingDeleted, commissioned, deleterOf, expectSentToLeagues, league, manager, withNoPart } from "../../support/src/shell.harness";

const deleting = beingDeleted(commissioned);

/** Opens each page in turn and expects to land on Your leagues, its settings never asked for. */
async function expectEachSentToLeagues(pages: string[], session: Session) {
  for (const page of pages) {
    const app = await expectSentToLeagues(page, session);
    expect(app.leagueSettings.useSettings).not.toHaveBeenCalled();
    cleanup();
  }
}

describe("a league being deleted", () => {
  it.each([
    ["its commissioner", deleterOf(deleting)],
    ["the admin", adminSeeing(withNoPart(deleting))],
  ])("sends %s opening its invites or Rules back to Your leagues", async (_, session) => {
    await expectEachSentToLeagues([invitesPath(deleting.leagueId), rulesPath(deleting.leagueId)], session);
  });
});

describe("a league someone only manages in", () => {
  it("sends them opening its invites back to Your leagues", async () => {
    await expectEachSentToLeagues([invitesPath(league.leagueId)], manager);
  });
});

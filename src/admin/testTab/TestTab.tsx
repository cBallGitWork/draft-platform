import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { Loading, PAGE_STACK, PanelNote } from "../../ui/Panel";
import type { AdminSeam } from "../seam";
import { loadingWords } from "../words";
import { EveryLeague } from "./EveryLeague";
import { LeaguesPanel, type TestTabLeague } from "./LeaguesPanel";
import { PickedLeague } from "./PickedLeague";
import { testModeOffWords } from "./words";

// The dashboard's Test tab (spec/20 S20.25 to S20.28; docs/design/approved/admin/1440-test.png), on
// staging only: what moves every league on, the leagues, and the picked one's own jobs. The server
// refuses anyone but the admin, and refuses even him on the live site.

/** The three panels, while test mode is on. */
export function TestTab({ seam }: { seam: AdminSeam }) {
  const on = seam.useTestModeOn();
  if (on === undefined) return <Loading>{loadingWords}</Loading>;
  if (!on) return <PanelNote>{testModeOffWords}</PanelNote>;
  return (
    <div className={PAGE_STACK}>
      <div className="grid items-start gap-2 rule-controls lg:grid-cols-test-tab">
        <EveryLeague seam={seam} />
        <Leagues seam={seam} />
      </div>
    </div>
  );
}

/** The leagues and the picked one, the first until a row is pressed. */
function Leagues({ seam }: { seam: AdminSeam }) {
  const found = seam.useTestLeagues();
  const withBots = seam.testLeague.useBots();
  const [picked, pick] = useState<Id<"leagues"> | null>(null);
  if (found === undefined) return <Loading>{loadingWords}</Loading>;
  const leagues = found.leagues.map((league): TestTabLeague => ({ ...league, bots: withBots?.leagues.find(({ leagueId }) => leagueId === league.leagueId)?.bots ?? [] }));
  const open = leagues.find(({ leagueId }) => leagueId === picked) ?? leagues[0];
  return (
    <>
      <LeaguesPanel leagues={leagues} more={found.more} bots={withBots === undefined ? "loading" : withBots.more ? "more" : "all"} open={open} pick={pick} seam={seam.testLeague} />
      {open !== undefined && <PickedLeague key={open.leagueId} league={open} seam={seam} />}
    </>
  );
}

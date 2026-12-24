import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { useChange } from "../../shared/useChange";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { Loading, Notice, PANEL_BODY, Panel, PanelNote, Problem } from "../../ui/Panel";
import { PickButton, PickRow } from "../../ui/PickRow";
import type { BotLeagues, TestLeagueSeam } from "../testLeague/seam";
import { leagueSeededWords, seedLeagueHint, seedLeagueWords } from "../testLeague/words";
import { loadingWords } from "../words";
import { leagueColumns, leaguesTitle, moreBotsWords, moreTestLeaguesWords, noTestLeaguesWords } from "./words";

/** A league on the list, with the bots in it: none for one of real managers. */
export type TestTabLeague = { leagueId: Id<"leagues">; name: string; bots: BotLeagues["leagues"][number]["bots"] };

const cellOf = (column: keyof typeof leagueColumns) => `px-3 ${column === "bots" ? "text-right" : "text-left"}`;

/** The Test tab's middle panel: the leagues, a row opening one on the right, and making a test league
 *  (S20.27), which opens once made. `more` says there were more than the server read; `bots` whether
 *  the bots are still loading, or were read for only some leagues. */
export function LeaguesPanel({
  leagues,
  more,
  bots,
  open,
  pick,
  seam,
}: {
  leagues: readonly TestTabLeague[];
  more: boolean;
  bots: "loading" | "more" | "all";
  open: TestTabLeague | undefined;
  pick: (leagueId: Id<"leagues">) => void;
  seam: TestLeagueSeam;
}) {
  return (
    <Panel title={leaguesTitle} aside={leagues.length > 0 && <span className="text-soft">{leagues.length}</span>}>
      {leagues.length === 0 ? (
        <PanelNote>{noTestLeaguesWords}</PanelNote>
      ) : (
        <table aria-label={leaguesTitle} className="w-full border-collapse">
          <ColumnHeads columns={leagueColumns} classOf={cellOf} />
          <tbody>
            {leagues.map((league) => (
              <PickRow key={league.leagueId} picked={league === open}>
                <th scope="row" className={`${cellOf("league")} font-normal`}>
                  <PickButton picked={league === open} onPick={() => pick(league.leagueId)}>
                    {league.name}
                  </PickButton>
                </th>
                <td className={`${cellOf("bots")} text-soft`}>{bots === "loading" ? <Loading>{loadingWords}</Loading> : league.bots.length > 0 && league.bots.length}</td>
              </PickRow>
            ))}
          </tbody>
        </table>
      )}
      {more && <PanelNote>{moreTestLeaguesWords}</PanelNote>}
      {bots === "more" && <PanelNote>{moreBotsWords}</PanelNote>}
      <MakeTestLeague seam={seam} pick={pick} />
    </Panel>
  );
}

function MakeTestLeague({ seam, pick }: { seam: TestLeagueSeam; pick: (leagueId: Id<"leagues">) => void }) {
  const change = useChange();
  const [made, setMade] = useState<string | null>(null);
  function seed() {
    setMade(null);
    void change.run(
      () => seam.seed(),
      (league) => {
        setMade(leagueSeededWords(league));
        pick(league.leagueId);
      },
    );
  }
  return (
    <div className={PANEL_BODY}>
      <button type="button" onClick={seed} disabled={change.busy} className="secondary-action self-start">
        {seedLeagueWords}
      </button>
      <Problem problem={change.problem} />
      {made !== null && <Notice>{made}</Notice>}
      <span className="text-muted">{seedLeagueHint}</span>
    </div>
  );
}

import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { useChange } from "../../shared/useChange";
import { testSignInAddress } from "../../signIn/paths";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { NextGlyph } from "../../ui/MoreLink";
import { PanelNote, Problem } from "../../ui/Panel";
import type { BotLeagues, TestLeagueSeam } from "./seam";
import { botColumns, openAsHint, openAsWords, signInAsLabel, signInAsTitle } from "./words";

type Bot = BotLeagues["leagues"][number]["bots"][number];

const cellOf = (column: keyof typeof botColumns) => `px-3 ${column === "link" ? "text-right" : "text-left"}`;

/** A league's bots (spec/20 S20.28; #3088): a name asks for the link that opens him, which shows in
 *  his row alone. The link is the admin's to press, as a tab the page opened itself could be stopped
 *  as a pop-up, and it hands the new tab nothing of this one's (`noopener`), whose session is kept
 *  apart (src/app/testSignIn.tsx). */
export function SignInAsBot({ bots, seam }: { bots: readonly Bot[]; seam: TestLeagueSeam }) {
  const change = useChange();
  const [link, setLink] = useState<{ teamId: Id<"teams">; address: string } | null>(null);
  function ask(teamId: Id<"teams">) {
    setLink(null);
    void change.run(
      () => seam.signInAs(teamId),
      ({ token }) => setLink({ teamId, address: testSignInAddress(token) }),
    );
  }
  return (
    <div className="border-b border-panel-rule">
      <table aria-label={signInAsTitle} className="w-full border-collapse">
        <ColumnHeads columns={botColumns} classOf={cellOf} unseen={["link"]} />
        <tbody>
          {bots.map(({ teamId, teamName, managerName }) => (
            <tr key={teamId} className="h-row border-b border-panel-rule">
              <th scope="row" className={cellOf("manager")}>
                <button
                  type="button"
                  aria-label={signInAsLabel(managerName)}
                  disabled={change.busy}
                  onClick={() => ask(teamId)}
                  className="min-h-tap min-w-tap text-left font-semibold lg:min-h-0 lg:min-w-0"
                >
                  {managerName}
                </button>
              </th>
              <td className={`${cellOf("team")} text-soft`}>{teamName}</td>
              <td className={cellOf("link")}>
                {link?.teamId === teamId && (
                  <a href={link.address} target="_blank" rel="noopener" className="inline-flex min-h-tap items-center gap-1 font-semibold lg:min-h-0">
                    {openAsWords(managerName)}
                    <NextGlyph />
                  </a>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Problem problem={change.problem} />
      <PanelNote>{openAsHint}</PanelNote>
    </div>
  );
}

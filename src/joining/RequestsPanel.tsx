import { whenWords } from "../shared/when/words";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { Panel, PanelNote } from "../ui/Panel";
import { PickButton, PickRow } from "../ui/PickRow";
import type { InvitesPageData } from "./seam";
import { noRequestsWords, requestColumns, requestsWords } from "./words";

const WIDTHS: Partial<Record<keyof typeof requestColumns, string>> = { name: "lg:w-55", asked: "lg:w-45" };
const cellOf = (column: keyof typeof requestColumns) => `${cellClassOf(true)} ${WIDTHS[column] ?? ""}`;

/** spec/15, Joining a league: the requests the invite link made; a row opens its answer. */
export function RequestsPanel({ requests, picked, onPick }: { requests: InvitesPageData["requests"]; picked: string | undefined; onPick: (requestId: string) => void }) {
  return (
    <Panel title={requestsWords.title} aside={<span className="font-bold text-figure">{requests.length}</span>}>
      {requests.length === 0 ? (
        <PanelNote>{noRequestsWords}</PanelNote>
      ) : (
        <div className="p-2">
          <table aria-label={requestsWords.title} className="w-full border-collapse">
            <ColumnHeads columns={requestColumns} classOf={cellOf} />
            <tbody>
              {requests.map(({ requestId, name, email, askedAt }) => (
                <PickRow key={requestId} picked={requestId === picked}>
                  <th scope="row" className={cellOf("name")}>
                    <PickButton picked={requestId === picked} onPick={() => onPick(requestId)}>
                      {name}
                    </PickButton>
                  </th>
                  <td className={`${cellOf("email")} text-soft wrap-anywhere`}>{email}</td>
                  <td className={`${cellOf("asked")} text-soft`}>{whenWords(askedAt)}</td>
                </PickRow>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

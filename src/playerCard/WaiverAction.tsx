import { useState, type ReactNode } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { BesideLabel } from "../ui/BesideLabel";
import { Problem, Status } from "../ui/Panel";
import { useChange } from "../shared/useChange";
import type { CardAction, PlayerCard, PlayerCardSeam } from "./seam";
import {
  bidInWords,
  bidOrderWords,
  bidsClosedWords,
  bidsLockedWords,
  cancelSignWords,
  chooseDropWords,
  claimWords,
  confirmDropWords,
  confirmSignWords,
  dropGoesWords,
  dropLockedWords,
  dropNobodyWords,
  dropWords,
  keepWords,
  notDraftedWords,
  pickUpWords,
  promisedDropWords,
  signedHimWords,
  signLockedWords,
  undraftedHeldWords,
  whoGoesLabel,
  withdrawOneWords,
  withdrawWords,
} from "./words";

const WHO_GOES_ID = "waiver-who-goes";

/** The card's claim or drop (#1200; spec/12, the player card's actions; spec/08): Drop for a player
 *  in the manager's squad, asked once more before he goes; Claim for one on waivers, saying the run
 *  that can first take him; Pick up for a free agent; the last two naming who goes, or nobody while the squad has room: once it is full
 *  neither can be pressed until he names someone (S08.19). A bid naming a man in a trade under review
 *  is warned of, never refused (S08.57). Sign asks once more where a man goes, and signs at one press
 *  where nobody does (S08.59), its question's words where the button was, so a second press there
 *  presses nothing; then it says he is the manager's, and who went (S08.60).
 *  Before the league's draft is over, each says free agency waits for it (S08.1).
 *  One nobody drafted, still to go on waivers, says bids aren't open yet (S08.38), and one whose bids
 *  have closed but not settled says so (S08.39), unless he has one in, still his to withdraw. From the
 *  deadline until the gameweek's last match is over, Drop, Bid and Sign give way to a line saying
 *  they are shut, a bid in still his to withdraw (spec/08, `S08.14`). A bid
 *  he has in says so whenever the card is opened, with Withdraw (S08.32); more than one, each
 *  dropping someone else, has a Withdraw each.
 *  Nothing for another team's player, for someone who runs no team, nor while it loads. The server
 *  still judges each change, so a refusal says why. Scouting's selected player's
 *  panel offers it too, and Scouting's compare its claim or pickup alone, with who goes `fixed`.
 *  Both have other buttons `beside` it: they share its row, whatever it offers, its lines and who
 *  goes on lines above. */
export function WaiverAction({
  leagueId,
  card,
  seam,
  fixed,
  dropping,
  before,
  beside,
  bidSaid = false,
  className = "",
}: {
  leagueId: Id<"leagues">;
  card: Pick<PlayerCard, "playerId" | "name">;
  seam: Pick<PlayerCardSeam, "useCardAction" | "useWaiverChanges">;
  /** Who goes, fixed rather than chosen: `drops` when he is in the manager's squad, else nobody;
   *  the button says it (`label`), and Drop isn't offered. */
  fixed?: { drops: { playerId: number; name: string } | null; label: (kind: "claim" | "pickUp", dropName: string | null) => string };
  /** Who the choice of who goes opens on, the manager's own man he came to replace (`S08.45`). */
  dropping?: number;
  /** A button before his Drop on its row, which the row's others make way with for "Drop Saka?" (`S08.45`). */
  before?: ReactNode;
  beside?: ReactNode;
  /** Whether the screen says itself where his bid stands, so only Withdraw shows here. */
  bidSaid?: boolean;
  className?: string;
}) {
  const action = seam.useCardAction(leagueId, card.playerId);
  const changes = seam.useWaiverChanges();
  const change = useChange();
  const [asking, setAsking] = useState<"drop" | "pickUp" | null>(null);
  const [signed, setSigned] = useState<string | null>(null);
  const [choice, setChoice] = useState<{ kind: CardAction["kind"]; playerId: number | null }>({ kind: "none", playerId: null });
  // Once he has gone (or left by a trade), Drop asks again the next time he is in the squad (#1437).
  // So does it once the lock has shut Drop meanwhile.
  if (asking !== null && (action?.kind !== asking || action.shut === true)) setAsking(null);
  const alone = asking === "drop" && before !== undefined;
  const buttonRow = (own: ReactNode) => (
    <div className="flex flex-wrap items-center gap-2">
      {!alone && before}
      {own}
      {!alone && beside}
    </div>
  );
  // Said only while he is the manager's, so never of one he let go since.
  const signedLine = action?.kind === "drop" ? signed : null;
  /** The action's box: why the last change was refused, then that he signed, its live region there
   *  before its words are so they are read out, out of the way while it says nothing. */
  const box = (offered: ReactNode) => (
    <div className={`flex flex-col gap-1 ${className}`}>
      <Problem problem={change.problem} />
      <div className={signedLine === null ? "sr-only" : undefined}>
        <Status words={signedLine} className="text-derived" />
      </div>
      {offered}
    </div>
  );
  if (action === undefined || action.kind === "none" || (fixed !== undefined && action.kind === "drop")) {
    // A refusal stays said once another team has him: he went first, and the manager is told so.
    return beside === undefined && signedLine === null && change.problem === null ? null : box(beside !== undefined && buttonRow(null));
  }
  if (action.kind === "held" || action.kind === "notDrafted") {
    return (
      <div className={`flex flex-col gap-2 ${className}`}>
        <p className="text-soft">{action.kind === "held" ? undraftedHeldWords(card.name) : notDraftedWords}</p>
        {beside !== undefined && buttonRow(null)}
      </div>
    );
  }
  // A choice made for a claim is dropped once the player turns free agent, and the other way round.
  const kind = action.kind;
  const setWhoGoes = (playerId: number | null) => setChoice({ kind, playerId });
  // Nobody goes in place of one who has left the squad, as when he is dropped in another tab.
  const inSquad = (code: number | null | undefined) => action.kind !== "drop" && action.squad.some(({ playerId }) => playerId === code);
  const fixedDrops = inSquad(fixed?.drops?.playerId) ? (fixed?.drops ?? null) : null;
  const chosen = choice.kind === kind ? choice.playerId : (dropping ?? null);
  const whoGoes = fixed !== undefined ? (fixedDrops?.playerId ?? null) : inSquad(chosen) ? chosen : null;

  // A full squad names who goes before the button can be pressed (S08.19).
  const mustChoose = fixed === undefined && action.kind !== "drop" && action.full && whoGoes === null;

  // Who goes for him by name, which Sign's question and its line once he has signed both say.
  const goesName = whoGoes === null || action.kind === "drop" ? null : (fixedDrops?.name ?? action.squad.find(({ playerId }) => playerId === whoGoes)?.playerName ?? null);
  // The man the question names has gone since: there is nothing left to ask.
  if (asking === "pickUp" && goesName === null) setAsking(null);

  function keep() {
    setAsking(null);
    change.clear();
  }

  function ask(about: "drop" | "pickUp") {
    setSigned(null);
    setAsking(about);
  }

  async function claimOrPickUp(kind: "claim" | "pickUp") {
    setSigned(null);
    if (!(await change.run(() => changes[kind](leagueId, card.playerId, whoGoes)))) return;
    setWhoGoes(null);
    setAsking(null);
    if (kind === "pickUp") setSigned(signedHimWords(card.name, goesName));
  }

  if (action.kind === "drop") {
    return box(
      buttonRow(
        action.shut === true ? (
          <span className="text-soft">{dropLockedWords}</span>
        ) : asking !== "drop" ? (
          <button type="button" onClick={() => ask("drop")} className="secondary-action">
            {dropWords}
          </button>
        ) : (
          <>
            <span>{confirmDropWords(card.name)}</span>
            {action.goes !== "gone" && <span className="text-soft">{dropGoesWords[action.goes]}</span>}
            <button type="button" disabled={change.busy} onClick={() => void change.run(() => changes.drop(leagueId, card.playerId))} className="danger-action">
              {dropWords}
            </button>
            <button type="button" onClick={keep} className="secondary-action">
              {keepWords}
            </button>
          </>
        ),
      ),
    );
  }

  const shut = action.shut === true;
  const closed = shut || (action.kind === "claim" && action.closed);
  const bids = action.kind === "claim" ? action.bids : [];
  const terms = shut
    ? <span className="text-soft">{action.kind === "claim" ? bidsLockedWords : signLockedWords}</span>
    : closed
    ? bids.length === 0 && <span className="text-soft">{bidsClosedWords(card.name)}</span>
    // Beside other buttons the choice stays while Sign asks, so none of them moves up under the press.
    : fixed === undefined && (asking === null || beside !== undefined) && (
        <>
          {action.kind === "claim" && <span className="text-soft">{bidOrderWords(action.firstRun, action.order, action.wonBid)}</span>}
          <WhoGoes squad={action.squad} full={action.full} whoGoes={whoGoes} choose={setWhoGoes} />
        </>
      );
  const promised = action.kind === "claim" && !closed && whoGoes !== null && action.promised.includes(whoGoes) ? action.squad.find(({ playerId }) => playerId === whoGoes) : undefined;
  const warning = promised !== undefined && <p role="status" className="text-event">{promisedDropWords(promised.playerName)}</p>;
  // A signing that drops a man asks first, as Drop does; a bid moves nobody yet, so it never asks.
  // Its words fill the line Sign was on, as tall as it, with the buttons under them: the card's plate
  // has the room for one line from lg, where Cancel is what comes under the press.
  const onCard = fixed === undefined && beside === undefined;
  const asksFirst = action.kind === "pickUp" && goesName !== null;
  const take = !closed && (asking === "pickUp" && goesName !== null ? (
    <>
      <span className={`flex min-h-tap basis-full items-center lg:min-h-row ${onCard ? "lg:basis-auto" : ""}`}>{confirmSignWords(card.name, goesName)}</span>
      <button type="button" disabled={change.busy} onClick={() => void claimOrPickUp("pickUp")} className="danger-action">
        {pickUpWords}
      </button>
      <button type="button" disabled={change.busy} onClick={keep} className="secondary-action">
        {cancelSignWords}
      </button>
    </>
  ) : (
    <button type="button" disabled={mustChoose || change.busy} onClick={() => (asksFirst ? ask("pickUp") : void claimOrPickUp(action.kind))} className={mustChoose ? "action-idle" : "action"}>
      {fixed !== undefined ? fixed.label(action.kind, fixedDrops?.name ?? null) : action.kind === "claim" ? claimWords : pickUpWords}
    </button>
  ));
  return box(
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Status words={action.kind === "claim" && bids.length > 0 && !bidSaid ? bidInWords(action.firstRun, bids.length) : null} className="text-derived" />
        {bids.map(({ claimId, dropName }) => (
          <button key={claimId} type="button" disabled={change.busy} onClick={() => void change.run(() => changes.withdraw(leagueId, claimId))} className="secondary-action">
            {bids.length === 1 ? withdrawWords : withdrawOneWords(dropName)}
          </button>
        ))}
      </div>
      {beside === undefined ? (
        <div className="flex flex-wrap items-center gap-2">
          {terms}
          {warning}
          {take}
        </div>
      ) : (
        <>
          {terms && <div className="flex flex-wrap items-center gap-2 pb-1">{terms}</div>}
          {warning}
          {buttonRow(take)}
        </>
      )}
    </>,
  );
}

type Squad = Extract<CardAction, { squad: unknown }>["squad"];

/** Who the manager names to go with a claim or a pickup: nobody, while there is room, or one of his
 *  squad by name. */
function WhoGoes({ squad, full, whoGoes, choose }: { squad: Squad; full: boolean; whoGoes: number | null; choose: (code: number | null) => void }) {
  if (squad.length === 0) return null;
  return (
    <BesideLabel id={WHO_GOES_ID} label={whoGoesLabel}>
      <select id={WHO_GOES_ID} value={whoGoes ?? ""} onChange={(event) => choose(event.target.value === "" ? null : Number(event.target.value))} className="text-box">
        <option value="" disabled={full}>
          {full ? chooseDropWords : dropNobodyWords}
        </option>
        {squad.map(({ playerId, playerName }) => (
          <option key={playerId} value={playerId}>
            {playerName}
          </option>
        ))}
      </select>
    </BesideLabel>
  );
}

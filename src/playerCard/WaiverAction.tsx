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
  chooseDropWords,
  claimWords,
  confirmDropWords,
  dropNobodyWords,
  dropWords,
  keepWords,
  pickUpWords,
  undraftedHeldWords,
  whoGoesLabel,
  withdrawWords,
} from "./words";

const WHO_GOES_ID = "waiver-who-goes";

/** The card's claim or drop (#1200; spec/12, the player card's actions; spec/08): Drop for a player
 *  in the manager's squad, asked once more before he goes; Claim for one on waivers, saying the run
 *  that can first take him; Pick up for a free agent; the last two naming who goes, or nobody while the squad has room: once it is full
 *  neither can be pressed until he names someone (S08.19).
 *  One nobody drafted, still to go on waivers, says bids aren't open yet (S08.38), and one whose bids
 *  have closed but not settled says so (S08.39), unless he has just put one in, still his to withdraw.
 *  Nothing for another team's player, for someone who runs no team, nor while it loads. Whether the
 *  change is open now is the server's to say, so a refusal says why. Scouting's selected player's
 *  panel offers it too, and Scouting's compare its claim or pickup alone, with who goes `fixed`.
 *  Both have other buttons `beside` it: they share its row, whatever it offers, its lines and who
 *  goes on lines above. */
export function WaiverAction({
  leagueId,
  card,
  seam,
  fixed,
  beside,
  className = "",
}: {
  leagueId: Id<"leagues">;
  card: Pick<PlayerCard, "code" | "name">;
  seam: Pick<PlayerCardSeam, "useCardAction" | "useWaiverChanges">;
  /** Who goes, fixed rather than chosen: `drops` when he is in the manager's squad, else nobody;
   *  the button says it (`label`), and Drop isn't offered. */
  fixed?: { drops: { code: number; name: string } | null; label: (kind: "claim" | "pickUp", dropName: string | null) => string };
  beside?: ReactNode;
  className?: string;
}) {
  const action = seam.useCardAction(leagueId, card.code);
  const changes = seam.useWaiverChanges();
  const change = useChange();
  const [confirming, setConfirming] = useState(false);
  const [choice, setChoice] = useState<{ kind: CardAction["kind"]; code: number | null }>({ kind: "none", code: null });
  // The claim just put in, which Withdraw takes back (#2648).
  const [claimed, setClaimed] = useState<Id<"waiverClaims"> | null>(null);
  // Once he has gone (or left by a trade), Drop asks again the next time he is in the squad (#1437).
  if (confirming && action?.kind !== "drop") setConfirming(false);
  const buttonRow = (own: ReactNode) => (
    <div className="flex flex-wrap items-center gap-2">
      {own}
      {beside}
    </div>
  );
  if (action === undefined || action.kind === "none" || (fixed !== undefined && action.kind === "drop")) {
    return beside === undefined ? null : <div className={className}>{buttonRow(null)}</div>;
  }
  if (action.kind === "held") {
    return (
      <div className={`flex flex-col gap-2 ${className}`}>
        <p className="text-soft">{undraftedHeldWords(card.name)}</p>
        {beside !== undefined && buttonRow(null)}
      </div>
    );
  }
  // A choice made for a claim is dropped once the player turns free agent, and the other way round.
  const kind = action.kind;
  const setWhoGoes = (code: number | null) => setChoice({ kind, code });
  // Nobody goes in place of one who has left the squad, as when he is dropped in another tab.
  const inSquad = (code: number | null | undefined) => action.kind !== "drop" && action.squad.some(({ playerCode }) => playerCode === code);
  const fixedDrops = inSquad(fixed?.drops?.code) ? (fixed?.drops ?? null) : null;
  const whoGoes = fixed !== undefined ? (fixedDrops?.code ?? null) : choice.kind === kind && inSquad(choice.code) ? choice.code : null;

  // A full squad names who goes before the button can be pressed (S08.19).
  const mustChoose = fixed === undefined && action.kind !== "drop" && action.full && whoGoes === null;

  function keep() {
    setConfirming(false);
    change.clear();
  }

  async function claimOrPickUp(kind: "claim" | "pickUp") {
    setClaimed(null);
    let claimId: Id<"waiverClaims"> | null = null;
    const made = await (kind === "pickUp"
      ? change.run(() => changes.pickUp(leagueId, card.code, whoGoes))
      : change.run(
          () => changes.claim(leagueId, card.code, whoGoes),
          (answer) => {
            claimId = answer.claimId;
          },
        ));
    if (!made) return;
    setWhoGoes(null);
    setClaimed(claimId);
  }

  async function withdraw(claimId: Id<"waiverClaims">) {
    if (await change.run(() => changes.withdraw(leagueId, claimId))) setClaimed(null);
  }

  if (action.kind === "drop") {
    return (
      <div className={`flex flex-col gap-1 ${className}`}>
        <Problem problem={change.problem} />
        {buttonRow(
          !confirming ? (
            <button type="button" onClick={() => setConfirming(true)} className="secondary-action">
              {dropWords}
            </button>
          ) : (
            <>
              <span>{confirmDropWords(card.name)}</span>
              <button type="button" disabled={change.busy} onClick={() => void change.run(() => changes.drop(leagueId, card.code))} className="action">
                {dropWords}
              </button>
              <button type="button" onClick={keep} className="secondary-action">
                {keepWords}
              </button>
            </>
          ),
        )}
      </div>
    );
  }

  const closed = action.kind === "claim" && action.closed;
  const terms = closed
    ? claimed === null && <span className="text-soft">{bidsClosedWords(card.name)}</span>
    : fixed === undefined && (
        <>
          {action.kind === "claim" && <span className="text-soft">{bidOrderWords(action.firstRun, action.order, action.wonBid)}</span>}
          <WhoGoes squad={action.squad} full={action.full} whoGoes={whoGoes} choose={setWhoGoes} />
        </>
      );
  const take = !closed && (
    <button type="button" disabled={mustChoose || change.busy} onClick={() => void claimOrPickUp(action.kind)} className={mustChoose ? "action-idle" : "action"}>
      {fixed !== undefined ? fixed.label(action.kind, fixedDrops?.name ?? null) : action.kind === "claim" ? claimWords : pickUpWords}
    </button>
  );
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <Problem problem={change.problem} />
      <div className="flex flex-wrap items-center gap-2">
        <Status words={claimed !== null && action.kind === "claim" ? bidInWords(action.firstRun) : null} className="text-derived" />
        {claimed !== null && action.kind === "claim" && (
          <button type="button" disabled={change.busy} onClick={() => void withdraw(claimed)} className="secondary-action">
            {withdrawWords}
          </button>
        )}
      </div>
      {beside === undefined ? (
        <div className="flex flex-wrap items-center gap-2">
          {terms}
          {take}
        </div>
      ) : (
        <>
          {terms && <div className="flex flex-wrap items-center gap-2 pb-1">{terms}</div>}
          {buttonRow(take)}
        </>
      )}
    </div>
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
        {squad.map(({ playerCode, playerName }) => (
          <option key={playerCode} value={playerCode}>
            {playerName}
          </option>
        ))}
      </select>
    </BesideLabel>
  );
}

import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { TRADES_PATH } from "../frame/menu";
import { useChange } from "../shared/useChange";
import { NoTeam } from "../ui/NoTeam";
import {
  Loading,
  Notice,
  PAGE_STACK,
  PageSection,
  Panel,
  PANEL_BODY,
  PanelNote,
  Problem,
} from "../ui/Panel";
import { NoteBox, PartnerPicker } from "./OfferControls";
import { Fact, OfferSide } from "../ui/OfferParts";
import {
  askedOf,
  counterOf,
  myTeamOf,
  partnersOf,
  whyNoPartnerWords,
  type Asked,
  type Countered,
  type Start,
} from "./offerStart";
import { useKeptOffer } from "./keptOffer";
import { pickNamed, useOfferTicks } from "./offerTicks";
import { shutTo } from "../../convex/trades/tradeShutWords";
import { PicksTable } from "./PicksTable";
import type { ScreenTeam, TradeChanges, TradesSeam, TradesView } from "./seam";
import { SquadTable } from "./SquadTable";
import {
  clearWords,
  pickEachWords,
  youAreAwayWords,
  sendCounterWords,
  sendOfferWords,
  shutWords,
  squadAfterWords,
  squadCountWords,
  theirSquadWords,
  tickToOfferWords,
  toTeamWords,
  TRADES_TITLE,
  tradesLoadingWords,
  youGetWords,
  youGiveWords,
  YOUR_COUNTER_TITLE,
  YOUR_OFFER_TITLE,
  yourSquadWords,
} from "./words";

/** Trades' New offer tab (#383; docs/design/approved/trades/1440-new.png): both squads side by side
 *  with ticks, each with its Picks block under it before the draft (#1096), the team to trade with
 *  picked in Their squad's plate, and the offer summed up on the
 *  right with a one-line note. `counter` names an offer to the manager it answers, filling it in;
 *  `asked`, from a player card's Offer a trade, the team to trade with and their player he asks
 *  for (#1027). */
export function NewOfferPage({
  league,
  seam,
  counter,
  asked = {},
}: {
  league: LeagueSummary;
  seam: TradesSeam;
  counter?: Id<"tradeOffers">;
  asked?: Asked;
}) {
  if (league.teamName === null) {
    return <NoTeam title={TRADES_TITLE} className="max-w-4xl" />;
  }
  return <Loaded leagueId={league.leagueId} seam={seam} counter={counter} asked={asked} />;
}

function Loaded({
  leagueId,
  seam,
  counter,
  asked,
}: {
  leagueId: Id<"leagues">;
  seam: TradesSeam;
  counter?: Id<"tradeOffers">;
  asked: Asked;
}) {
  const view = seam.useTrades(leagueId);
  const changes = seam.useTradeChanges();
  if (view === undefined) {
    return (
      <PageSection title={TRADES_TITLE} className="max-w-4xl bg-panel">
        <Loading className="px-3 py-2">{tradesLoadingWords}</Loading>
      </PageSection>
    );
  }
  const countered = counterOf(view, counter);
  const way = counter ?? `${asked.team ?? "new"} ${asked.player ?? ""}`;
  return (
    <NewOffer
      key={way}
      keptAs={`${leagueId} ${way}`}
      leagueId={leagueId}
      view={view}
      seam={seam}
      changes={changes}
      counter={countered}
      start={countered ?? askedOf(view, asked)}
    />
  );
}

function NewOffer({
  leagueId,
  view,
  seam,
  changes,
  counter: counterNow,
  start,
  keptAs,
}: {
  leagueId: Id<"leagues">;
  view: TradesView;
  seam: TradesSeam;
  changes: TradeChanges;
  counter: Countered | null;
  start: Start | null;
  /** Where the half-made offer is kept while the manager is on another page (#4178). */
  keptAs: string;
}) {
  const { kept, keep, drop } = useKeptOffer(keptAs, start !== null);
  // A counter stays one once its offer closes on screen, so the server refuses it rather than it
  // going as a new offer (#1437), and once it closes while the manager is on another page (#4303).
  const [counter] = useState(kept !== undefined ? kept.counter : counterNow);
  const navigate = useNavigate();
  const mine = myTeamOf(view);
  const partners = partnersOf(view);
  const [partnerId, setPartnerId] = useState<Id<"teams"> | null>(
    kept !== undefined ? kept.partnerId : (start?.teamId ?? partners[0]?.teamId ?? null),
  );
  const partner = partners.find((team) => team.teamId === partnerId) ?? null;
  const myFigures = seam.useSquadFigures(leagueId, mine.teamId);
  const theirFigures = seam.useSquadFigures(leagueId, partner?.teamId ?? null);
  const ticks = useOfferTicks(kept ?? start ?? { gives: [], gets: [] }, { mine, theirs: partner });
  const [note, setNote] = useState(kept?.note ?? "");
  const change = useChange();
  const { gives, gets, givePick, getPick, ready: ticked } = ticks;
  useEffect(() => keep({ partnerId, gives, gets, givePick, getPick, note, counter }));

  const choosePartner = (teamId: Id<"teams">) => {
    setPartnerId(teamId);
    ticks.clearTheirs();
  };
  const clear = () => {
    ticks.clear();
    setNote("");
    change.clear();
  };
  const send = async () => {
    if (partner === null) return;
    const terms = { ...ticks.terms, note: note.trim() === "" ? null : note };
    const sent = await change.run(() =>
      counter === null
        ? changes.offer(leagueId, partner.teamId, terms)
        : changes.counter(leagueId, counter.offerId, terms),
    );
    if (sent) {
      drop();
      void navigate({ to: TRADES_PATH });
    }
  };

  const picked = (team: ScreenTeam | null, codes: readonly number[]) =>
    (team?.players ?? []).filter((player) => codes.includes(player.code));
  // Nothing ticked: a line says the box picks a man, not his name (Craig on #4163); before the
  // draft, with picks to trade, it asks for a pick each side instead, the only trade open (S08.7).
  const nothingTicked = gives.length === 0 && gets.length === 0 && givePick === null && getPick === null;
  const picksOnly = view.shut === "beforeDraft" && mine.picks.length > 0;
  const tickLine = nothingTicked
    ? picksOnly ? pickEachWords : tickToOfferWords
    : !ticked && partner !== null && ticks.onePickOnly ? pickEachWords : null;
  const canSend =
    ticked && partner !== null && !shutTo(view.shut, ticks.terms.picks !== undefined) && !mine.onAutoTeam;
  return (
    <PageSection title={TRADES_TITLE} className={PAGE_STACK}>
      {view.shut !== null && <Notice>{shutWords[view.shut]}</Notice>}
      {!shutTo(view.shut, true) && mine.onAutoTeam &&<Notice>{youAreAwayWords}</Notice>}
      <div className="grid items-start gap-2 lg:grid-cols-new-offer">
        <Panel
          title={yourSquadWords}
          aside={
            <span className="text-soft">
              {squadCountWords(mine.players.length, view.squadMaximum)}
            </span>
          }
        >
          <SquadTable leagueId={leagueId} team={mine} figures={myFigures} ticked={gives} tick={ticks.tickGives} />
          <PicksTable
            team={mine}
            ticked={ticks.givePick}
            tick={ticks.tickGivePick}
          />
        </Panel>
        <Panel
          title={theirSquadWords}
          aside={
            <PartnerPicker
              partners={partners}
              partnerId={partner?.teamId ?? null}
              choose={choosePartner}
              locked={counter !== null}
              count={
                partner === null
                  ? null
                  : squadCountWords(partner.players.length, view.squadMaximum)
              }
            />
          }
        >
          {partner === null ? (
            <PanelNote>{whyNoPartnerWords(view, counter)}</PanelNote>
          ) : (
            <>
              <SquadTable leagueId={leagueId} team={partner} figures={theirFigures} ticked={gets} tick={ticks.tickGets} />
              <PicksTable
                team={partner}
                ticked={ticks.getPick}
                tick={ticks.tickGetPick}
              />
            </>
          )}
        </Panel>
        <Panel
          title={counter === null ? YOUR_OFFER_TITLE : YOUR_COUNTER_TITLE}
          aside={
            partner === null ? undefined : (
              <span className="text-soft">{toTeamWords(partner.teamName)}</span>
            )
          }
        >
          <OfferSide
            label={youGetWords}
            players={picked(partner, gets)}
            leagueId={leagueId}
            pick={pickNamed(partner, ticks.getPick)}
          />
          <OfferSide
            label={youGiveWords}
            players={picked(mine, gives)}
            leagueId={leagueId}
            pick={pickNamed(mine, ticks.givePick)}
          />
          <NoteBox note={note} setNote={setNote} />
          <dl className="grid grid-cols-facts">
            <Fact label={yourSquadWords}>
              {squadAfterWords(
                mine.players.length - gives.length + gets.length,
                view.squadMaximum,
              )}
            </Fact>
            {partner !== null && (
              <Fact label={theirSquadWords}>
                {squadAfterWords(
                  partner.players.length - gets.length + gives.length,
                  view.squadMaximum,
                )}
              </Fact>
            )}
          </dl>
          <div className={PANEL_BODY}>
            <Problem problem={change.problem} />
            {tickLine !== null && <p className="text-muted">{tickLine}</p>}
            <span className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={change.busy || !canSend}
                onClick={() => void send()}
                className={canSend ? "action" : "action-idle"}
              >
                {counter === null ? sendOfferWords : sendCounterWords}
              </button>
              <button
                type="button"
                onClick={clear}
                className="secondary-action"
              >
                {clearWords}
              </button>
            </span>
          </div>
        </Panel>
      </div>
    </PageSection>
  );
}

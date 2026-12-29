import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { Countered } from "./offerStart";
import type { TradePick } from "./seam";

// A half-made offer on Trades' New offer tab is kept while the manager looks at another page
// (#4178): its team, ticks and note, until it is sent. Held beside the router (ShellApp.tsx), so it
// lasts as long as the tab is open, and is gone on a reload. Where a card's or a counter's link
// starts it filled in, one with nothing ticked and no note is not kept, so after Clear it starts
// filled in again (#4302); on the plain tab the chosen team is kept all the same (#4405).

/** The New offer tab as the manager left it. */
export type KeptOffer = {
  partnerId: Id<"teams"> | null;
  gives: readonly number[];
  gets: readonly number[];
  givePick: TradePick | null;
  getPick: TradePick | null;
  note: string;
  /** The offer it answers, if a counter: it stays one should that offer close meanwhile (#4303). */
  counter: Countered | null;
};

const KeptOffers = createContext<Map<string, KeptOffer> | null>(null);

export function KeptOffersProvider({ children }: { children: ReactNode }) {
  const [kept] = useState(() => new Map<string, KeptOffer>());
  return <KeptOffers.Provider value={kept}>{children}</KeptOffers.Provider>;
}

const blank = (offer: KeptOffer) =>
  offer.gives.length === 0 &&
  offer.gets.length === 0 &&
  offer.givePick === null &&
  offer.getPick === null &&
  offer.note.trim() === "";

/** The offer kept under `key` (one per league and way in: new, a counter, a card's ask), how to
 *  keep it as it stands (a blank one drops what was kept when the way in `startsFilled`), and how
 *  to drop it once sent, after which nothing more is kept. Without the provider nothing is kept. */
export function useKeptOffer(key: string, startsFilled: boolean) {
  const kept = useContext(KeptOffers);
  const sent = useRef(false);
  const [first] = useState(() => kept?.get(key));
  return {
    kept: first,
    keep: (offer: KeptOffer) => {
      if (sent.current) return;
      if (startsFilled && blank(offer)) kept?.delete(key);
      else kept?.set(key, offer);
    },
    drop: () => {
      sent.current = true;
      kept?.delete(key);
    },
  };
}

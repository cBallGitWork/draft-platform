// Where a letter's one link goes (S16.2): each place to its own screen, an offer to Trades with it
// selected, a recap to its gameweek; and a league's settings only for whoever runs that league, as a
// change that shows nowhere the reader can reach has no link (S16.10).

import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { LETTER_PLACES } from "../../../convex/mail/letterShape";
import {
  DRAFT_PATH,
  MY_TEAM_PATH,
  MY_TEAM_SQUAD_PATH,
  MY_TEAM_TRANSACTIONS_PATH,
  SCOUTING_PATH,
  TABLE_PATH,
  TRADES_PATH,
} from "../../../src/frame/menu";
import { RECAP_PATH } from "../../../src/home/paths";
import { settingsPath } from "../../../src/leagueSettings/paths";
import { letterLinkTarget } from "../../../src/mail/letterLinks";
import { letterLinkWords, openOfferWords } from "../../../src/mail/words";
import { PATCH_NOTES_PATH } from "../../../src/patches/paths";

const leagueId = "league-1" as Id<"leagues">;
const offer = "offer-1" as Id<"tradeOffers">;
const runsIt = () => true;
const runsNone = () => false;

describe("letterLinkTarget", () => {
  it("S16.2: sends each place to its own screen, in its own words", () => {
    const paths = {
      trades: TRADES_PATH,
      transactions: MY_TEAM_TRANSACTIONS_PATH,
      tactics: MY_TEAM_PATH,
      squad: MY_TEAM_SQUAD_PATH,
      scouting: SCOUTING_PATH,
      table: TABLE_PATH,
      draft: DRAFT_PATH,
      patchNotes: PATCH_NOTES_PATH,
    };
    for (const place of LETTER_PLACES) {
      expect(letterLinkTarget({ to: place }, runsNone)).toEqual({ target: { to: paths[place] }, words: letterLinkWords[place] });
    }
  });

  it("S16.2: opens a trade offer on Trades with it selected", () => {
    expect(letterLinkTarget({ offer }, runsNone)).toEqual({ target: { to: TRADES_PATH, search: { offer } }, words: openOfferWords });
  });

  it("S16.2: opens a gameweek's recap at that gameweek", () => {
    expect(letterLinkTarget({ to: "recap", gameweek: 7 }, runsNone)).toEqual({
      target: { to: RECAP_PATH, search: { gameweek: 7 } },
      words: letterLinkWords.recap,
    });
  });

  it("S16.10: links a league's settings for whoever runs that league", () => {
    expect(letterLinkTarget({ to: "settings", leagueId }, runsIt)).toEqual({
      target: { to: settingsPath(leagueId) },
      words: letterLinkWords.settings,
    });
  });

  it("S16.10: gives no link to a league's settings for a reader who doesn't run it", () => {
    const asked: Id<"leagues">[] = [];
    const runs = (id: Id<"leagues">) => (asked.push(id), false);
    expect(letterLinkTarget({ to: "settings", leagueId }, runs)).toBeNull();
    expect(asked).toEqual([leagueId]);
  });
});

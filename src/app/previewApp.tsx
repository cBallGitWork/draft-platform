// The frame on the made-up data every screen's preview module holds, for the session `?preview=`
// names (src/app/preview.ts). Only main.tsx's dev-server import() loads this file; nothing else may
// import it, or the preview's data ships (scripts/bundle-has-no-preview.mjs fails the build).

import type { ReactNode } from "react";
import { previewAdmin } from "../admin/preview";
import { previewDraft } from "../draft/preview";
import { previewFeedback } from "../feedback/preview";
import { previewGameweeks } from "../gameweeks/preview";
import { previewGuide } from "../guide/preview";
import { previewHome, previewStarterNeedingYou } from "../home/preview";
import { previewJoining } from "../joining/preview";
import { previewLeagueSettings } from "../leagueSettings/preview";
import { previewMail, previewTopBarWith } from "../mail/preview";
import { previewMatchup } from "../matchup/preview";
import { previewMyTeam } from "../myTeam/preview";
import { previewClaims, previewPendingClaims } from "../myTeam/claims/preview";
import { previewPatches } from "../patches/preview";
import { previewAuth, previewLeagues, previewSession } from "./preview";
import { previewScoringFor } from "../scoring/preview";
import { previewPlayerCard } from "../playerCard/preview";
import { previewCompetition } from "../competition/preview";
import { previewScouting } from "../scouting/preview";
import { previewBeside, previewClubSquad } from "./previewScoutingBeside";
import { previewMatchPage } from "./previewFinishedMatch";
import { ShellApp } from "./ShellApp";
import { previewSquads } from "../squads/preview";
import { previewTable } from "../table/preview";
import { previewTrades } from "../trades/preview";

/** The frame on the preview's data, or null when the address names no preview session. */
export function previewApp(): ReactNode | null {
  const session = previewSession();
  if (!session) return null;
  return (
    <ShellApp
      session={session}
      auth={previewAuth}
      leagues={previewLeagues}
      mail={previewMail}
      joining={previewJoining}
      topBar={{ ...previewTopBarWith(previewStarterNeedingYou), pendingClaims: previewPendingClaims }}
      gameweeks={previewGameweeks}
      squads={previewSquads}
      scoring={previewScoringFor(session)}
      leagueSettings={previewLeagueSettings}
      table={previewTable}
      scouting={{ ...previewScouting, ...previewBeside, usePendingClaims: previewClaims.usePendingClaims, useWaivers: previewClaims.useWaivers, useCardAction: previewPlayerCard.useCardAction, useWaiverChanges: previewPlayerCard.useWaiverChanges }}
      playerCard={previewPlayerCard}
      home={previewHome}
      myTeam={previewMyTeam}
      matchup={previewMatchup}
      competition={{ ...previewCompetition, useClubSquad: previewClubSquad, useMatch: previewMatchPage }}
      admin={previewAdmin}
      feedback={previewFeedback}
      patches={previewPatches}
      draft={previewDraft}
      trades={previewTrades}
      guide={previewGuide}
    />
  );
}

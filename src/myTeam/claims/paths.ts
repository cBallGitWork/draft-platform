// Where Transactions opens on every team's pending claims: the view in the address's search, so the
// Waivers panel's See them › lands there (spec/08 S08.31; Craig, 24 Dec 2026, on #3405:
// "Transactions, every team"). A commissioner who runs no team has no Transactions, so his lands
// on League settings' Waivers tab, where he sees them (Craig, 11 Nov 2026, on #1487; #3757).

import { COMMISSIONER_SETTINGS_PATH, MY_TEAM_TRANSACTIONS_PATH } from "../../frame/menu";
import type { SettingsTab } from "../../leagueSettings/words";
import { claimsViews, type ClaimsView } from "./words";

/** The address's search: the claims view open, left out for the manager's own. */
type TransactionsSearch = { claims?: ClaimsView };

/** A link's `to` and `search` for Transactions open on every team's claims. */
export const everyTeamClaimsLink = { to: MY_TEAM_TRANSACTIONS_PATH, search: { claims: "everyTeam" } satisfies TransactionsSearch } as const;

/** A link's `to` and `hash` for Commissioner › Settings open on its Waivers tab. */
const settingsWaiversLink = { to: COMMISSIONER_SETTINGS_PATH, hash: "waivers" satisfies SettingsTab } as const;

/** Where someone running `teamName` sees every team's claims: Transactions, or with no team, League settings. */
export const everyTeamClaimsLinkFor = (teamName: string | null) => (teamName === null ? settingsWaiversLink : everyTeamClaimsLink);
export type EveryTeamClaimsLink = ReturnType<typeof everyTeamClaimsLinkFor>;

/** The search as the address holds it: a view the panel doesn't have is dropped. */
export const transactionsSearchOf = ({ claims }: Record<string, unknown>): TransactionsSearch => ({ claims: claimsViews.find((known) => known === claims) });

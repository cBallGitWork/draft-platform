# Deleting a person by hand

The sign-in page tells everyone to ask us if they want their details deleted (`spec/02` S02.6).
Until strangers join, that deletion is done by hand on the Convex dashboard (Craig, 10 Dec 2026,
on #2878). This is every table that holds a person's email, so none is missed. Emails are stored
trimmed and lower-cased.

Before deleting, a person who is a league's commissioner hands the role on first, and a person who
manages a team leaves the league (`spec/13` Leaving), so their team stays and the auto team runs it.

## Rows that are theirs: delete them

| Table | Field | Schema |
| --- | --- | --- |
| `users` | `email` (Convex Auth) | `@convex-dev/auth` `authTables` |
| `authAccounts` | `providerAccountId` is the email; its `userId` is the `users` row | `authTables` |
| `authSessions`, `authRefreshTokens` | by `userId`, then `sessionId` | `authTables` |
| `authVerificationCodes`, `authVerifiers` | by `accountId`, then `sessionId` | `authTables` |
| `authRateLimits` | `identifier` is the email | `authTables` |
| `allowedEmails` | `email` | `convex/schema/signIn.ts` |
| `signInAsks` | `email` | `convex/schema/signIn.ts` |
| `timeZones` | `email` | `convex/schema/signIn.ts` |
| `displayNames` | `email`: the name they gave us | `convex/schema/signIn.ts` |
| `lastLeagues` | `email` | `convex/schema/leagues.ts` |
| `patchBannerDismissals` | `email` | `convex/schema/scoring.ts` |
| `letters` | `to` (their copies) | `convex/schema/mail.ts` |
| `feedback` | `from` | `convex/schema/feedback.ts` |
| `invites` | `email` (invites to them) | `convex/schema/joining.ts` |
| `joinRequests` | `email` (their requests) | `convex/schema/joining.ts` |
| `commissionerAsks` | `email` (their asks) | `convex/schema/leagues.ts` |
| `unemailedDeletions` | `email` | `convex/schema/leagues.ts` |
| `waiverClaims` | `by` (claims they put in) | `convex/schema/waivers.ts` |

## Rows that name them in a league's record: blank the email

These rows belong to a league, so deleting them would change what others see. Replace the email
with another word, the same one in every row.

| Table | Fields | Schema |
| --- | --- | --- |
| `leagues` | `commissionerEmail`, `coCommissionerEmail`, `setUpBy`, `commissionerLink.email`, `deletion.by`, `pinnedLetter.from` | `convex/schema/leagues.ts` |
| `teams` | `managerEmail`, `autoTeam.by` | `convex/schema/leagues.ts` |
| `leagueEvents` | `by`, and in `event`: `email`, `replaced`, `invitedBy` | `convex/schema/leagues.ts`, `joining.ts` |
| `letters` | `from` (letters they wrote, in others' Mail) | `convex/schema/mail.ts` |
| `invites` | `invitedBy` | `convex/schema/joining.ts` |
| `joinRequests` | `decidedBy` | `convex/schema/joining.ts` |
| `unemailedDeletions` | `by` | `convex/schema/leagues.ts` |
| `tradeOffers` | `by`, `review.acceptedBy`, `review.reviewer.by` or `review.reviewer.against` | `convex/schema/trades.ts` |
| `closedTradeOffers` | `by` | `convex/schema/trades.ts` |
| `pointsOverrides`, `teamOverrides` | `by` | `convex/schema/table.ts` |
| `abandonedMatches` | `by` (the admin only) | `convex/schema/matchStats.ts` |

A new table or field that holds an email is added here in the same pull request.

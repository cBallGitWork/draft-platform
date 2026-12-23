# Deleting a person by hand

The sign-in page tells everyone to ask us if they want their details deleted (`spec/02` S02.6).
Anyone who can sign in does it on the Account page (`spec/25` S25.8), which clears every place
below itself. By hand is for someone who can't sign in (Craig, 10 Dec 2026, on #2878), on the Convex
dashboard, in this order. Emails are stored trimmed and lower-cased.

## 1. Take them out of their leagues

A person who runs a league hands the role on first, and a person who manages a team leaves the
league (`spec/13` Leaving), so their team stays, in Away mode.

## 2. Delete what lets them sign in

`endSignIn` (`convex/signIn/deleteAccount.ts`) and `eraseEmail` (`convex/signIn/emailErase.ts`)
delete these when a person deletes their own account, all but the two marked. By hand, delete each
row; the `auth` tables are Convex Auth's own.

| Table | Rows |
| --- | --- |
| `authSessions`, `authRefreshTokens` | by `userId`, then `sessionId` |
| `authVerificationCodes` | by `accountId` |
| `authVerifiers` (by hand only) | by `sessionId` |
| `authRateLimits` (by hand only) | `identifier` is the email |
| `authAccounts` | `providerAccountId` is the email |
| `users` | `email` |
| `allowedEmails`, `signInAsks` | `email` |
| `emailChanges` | `from`, and `to` where they asked to move to it |

## 3. Erase their email everywhere else

Run the internal function `signIn/emailErase:erasePage` with their email in place of this one:

```json
{ "email": "someone@example.com", "table": "leagues", "cursor": null }
```

It starts at the first table and carries on by itself through every one in `EMAIL_PLACES`
(`convex/signIn/emailMove.ts`), the one list of where saved data holds an email: a row that was only
theirs is deleted (`ONLY_HIS`, in `emailErase.ts`), and a league's own record keeps its row with the
email blanked. A test holds that list to the schema (`tests/convex/signIn/emailMove.test.ts`), so a
new table or field that holds an email is added there, never here.

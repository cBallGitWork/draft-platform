# 2. Sign-in

Feature 2 of [SPEC.md](../SPEC.md). Only Craig's answers: the first `/grill` and
`/grill sign-in` (20 Oct 2026).

- An emailed sign-in link. No passwords.
- In the closed beta a link goes only to an email on the admin's allowed list
  ([13](13-setting-up-a-league.md#joining)). Everyone who asks gets the same "check your email"
  reply, on the list or not, so no one can tell which emails are on it. Someone who opens a
  league's invite link can sign in whether or not they're on the list, to ask to join. `S02.1`
- A link works once and lasts 1 hour. It can be opened on another device from the one it was
  asked for on. `S02.2`
- Signed in, a manager stays signed in on that device for 30 days. Sign out is in the top bar. `S02.3`
- One email can ask for at most 3 links an hour; past that, "try again later". When the day's
  email limit is reached, the sign-in page says links are paused until tomorrow.
- Sign-in links come first when Resend's 100 a day runs short; other mail can wait. No Resend
  upgrade for now (Craig, 8 Dec 2026, #2881: "sign-in links first (free)"). `S02.5`
- A used or expired link opens the sign-in page saying the link has expired, to send a new one. `S02.7`
- A sign-in link the site can't check, because the connection dropped, leaves a manager who is
  already signed in signed in. It says the link couldn't be checked, and to try again (Craig, 30 Dec
  2026, on #4698: "You stay signed in"). `S02.8`
- Signed in but in no league: a page saying so. The admin sees "Create a league" there instead;
  in the beta only the admin creates leagues (anyone can, later, when signups open). `S02.4`
- One test account signs in with a secret instead of a link, so Claude can test the live site:
  "take that email for the site, and you log in with it, make our own rule for it" (Craig, 1 Nov
  2026). It is a dummy account, not Craig's admin email, managing the second team in Alpha: "theres
  two teams in that league with teams, the only ones, create a dummy for it and use it". The secret
  works for that one account only; any other email still needs a link.
- The sign-in page carries a short privacy note: "We keep your email and the name you give us, so
  you can sign in and your league knows who you are. Only your league and the site's admin see
  them. We never sell or share them. Want them deleted? Ask us and we'll do it." "Ask us" links to
  the site's Feedback; no email address is shown. Deletion is by hand until strangers join (Craig,
  10 Dec 2026, on #2878). `S02.6`
- The page and email wording is Claude's, written plainly; Craig changes it in the pull request.

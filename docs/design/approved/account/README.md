# Account

Route: `/account`, opened from Account beside Sign out in the top bar (`spec/25`, S25.1), checked on
`/account?preview=manager` and `/account?preview=commissioner`.

## The pictures

- `1440.png`: at rest, a manager's view (source `Account.dc.html`).
- `1440-confirm.png`: Delete account at its second "are you sure" (`Account-Confirm.dc.html`).
- `1440-commissioner.png`: a commissioner, who can't delete until he hands his league on
  (`Account-Commissioner.dc.html`).

## Approved

10 Dec 2026: Craig, "Approve", in a session he watched from his phone. It settles the two review
questions on #3104 and #3065: the Account page had no picture.

## The Football Manager idea

FM's Preferences: plain labelled rows in titled panels, the destructive thing on its own. Built from
Team settings' rows (`docs/design/approved/team/`, Settings). Its organisation, never its colours.

## Interaction notes

- Account, in the top bar beside Sign out: opens this page and is marked while it is open.
- Display name and Save name: 1 to 30 characters, unique in each of his leagues (S25.3, S25.13);
  "Name saved." or the server's reason shows beside it.
- Change email: a box for the new address and Send link; nothing changes until he opens the link,
  and the old address gets a note (S25.5, S25.6).
- Emails: the two tick boxes, both on to start (S25.4); every other email always comes.
- Delete account: first "Delete your account?" with Yes and No, then "Really delete it? You can't
  get it back." with Delete it, the danger action, and Keep it (S25.8). Then gone at once.
- A commissioner: Delete account is greyed, and the panel names the leagues he must hand on (S25.10).

## Placeholders

None: the email and name are samples.

# 11. Email

Feature 11 of [SPEC.md](../SPEC.md). Only Craig's answers.

- The only way the app reaches a manager outside it: sign-in links (spec/02), on the clock in the
  draft, and waiver results; and from setting up a league ([13](13-setting-up-a-league.md)),
  invites, the email once a join request is approved, and the email once a league has been
  deleted (24 Oct 2026).
- "On the clock" is sent only when the pick clock is long (over 10 minutes): in a live draft
  managers are on the draft page.
- Waiver results: one email per waiver run, only to managers who had a bid in it, listing what they
  won and lost (Craig, 23 Dec 2026, on #3234: "yes" to Claude's recommendation). A manager can
  switch it off (`S25.4`). `S11.1`
- Waiver results emails past the day's email limit wait and go the next day, as invites do; none is
  sent twice, and sign-in links keep their share of the day (Craig, 24 Dec 2026, on #3704: "Send
  them the next day"). `S11.2`

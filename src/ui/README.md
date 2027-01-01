# src/ui: the shared controls and panel parts

What every screen draws the same way, built once (`ARCHITECTURE.md`, Where code lives). Each line
names the [plate.md](../../docs/design/plate.md) section it draws; the values are the tokens in
`src/styles.css`. Before building a control or a panel part, look here for it.

## Components

- `Panel.tsx`, `Panel`: a panel under its title plate, a team's name in the second face (Shape; Type).
- `Panel.tsx`, `PageSection`: a page's section under its page title plate (Shape).
- `Panel.tsx`, `Problem`: why the last change was refused, in the alert strip (Colour roles: alert, event).
- `Panel.tsx`, `Notice`: a standing warning in the alert strip (Colour roles: alert, event).
- `Panel.tsx`, `Status`: a live region for a passing word (Colour roles).
- `Panel.tsx`, `Loading`, `PanelNote`: a muted line: loading, a hint (Colour roles: muted).
- `Panel.tsx`, `CloseButton`: the cross that closes a panel, its full tap area (Shape).
- `Panel.tsx`, `PANEL_BODY`, `PANEL_LIST_ROW`, `PANEL_FACT_ROW`, `PAGE_STACK`, `PANEL_COLUMNS`: panels' insides and their 8px gaps (Shape).
- `Panel.tsx`, `TOP_BAR`, `TOP_BAR_ROW`, `TOP_BAR_GIVES`, `TOP_BAR_LINK`: the top bar's plate and row, its parts cut before it wraps, and its plain links (Colour roles: bar; Shape).
- `pageTabs.tsx`: a menu section's tabs, handed by the frame to its pages' title plates, which `PageSection` draws in the plate or under it (Shape).
- `pageNotice.tsx`: the scoring notice's place in a page's title bar, handed by the frame; `PageSection` draws it, and a page with its own head puts a `PageNotice` in it (Shape).
- `FindPlayerPanel.tsx`: the "Find a player" panel, a name box and the players found, each its caller's row (Shape; Controls), on the admin's dashboard and Squads.
- `NoTeam.tsx`: a page for someone who runs no team in the league, its title and saying so (Shape; Colour roles: muted).
- `ColumnHeads.tsx`: a data table's head band, short words with long ones as tooltips (Colour roles: column head).
- `TickBox.tsx`: a tick box, the sunken well and drawn tick (Controls: Tick box).
- `BesideLabel.tsx`: a label beside its one control (Controls), on Scouting's filters, the draft room's Find box and a claim's who goes.
- `Choice.tsx`: one of a few options, butted keys (Controls: Keys).
- `SectionTabs.tsx`: a section's butted tabs as buttons in a row under its title plate, on Scoring and the Commissioner section's Settings (`SectionTabButtons`), and the count after a tab's name (`CountBadge`), on Mail and Transactions (Shape; Colour roles: event).
- `PlateTabs.tsx`: a page's tabs on its title plate after the title, the chosen one pressed (Shape), on Table, Mail and Scouting; `PlateTabLink`, the same for tabs with their own addresses, on Trades and the Commissioner section.
- `Confirm.tsx`: a confirm whose yes is the danger action (Colour roles: danger action; Decided: Destructive confirms).
- `GameweekStepper.tsx`: CM's `◄ GW ►` stepper (Colour roles: stepper).
- `OwnerName.tsx`: a player's owner, or a muted "Free agent" or "Released" (Colour roles: fact, muted).
- `PositionChip.tsx`: one position's coloured chip.
- `PositionCodes.tsx`: position codes, each named in full on hover, in a line (Tables and panels: Roles in full).
- `StarRating.tsx`: a player's stars for a role, in half-star steps, or "?" and "–" unrated (Marks: Stars).
- `ClubName.tsx`: a club's name, or its three letters (`ClubShort`), and its mark (`ClubMark`): a square in its two colours, never a crest image (Marks: A club's mark); the mark and letters together after a player's name (`ClubTag`).
- `ShortFor.tsx`: a short word standing for a long one, such as a club's code: the long one on hover, in a plate beside it on a tap, and read out after it; `TAKES_THE_TAP` marks a row whose tap is its own (Tables and panels).
- `match/MatchParts.tsx`: one of a man's matches as his breakdown names it, "NFO 1–0 BRE 67'", on the matchup and My team.
- `readOnly.ts`: where settings are only read, `Choice`, `TickBox`, `SettingRow` and the rules' `NumberBox` are the words they hold (Controls), on the league's Rules.
- `useEntrySearch.ts`: a link's way to a Guide entry by its key, on Home and the league's Rules.
- `PointsFigure.tsx`: a bold points figure, or a muted "–" saying why on hover, as a table's cell, a fact's value or a span (Colour roles: figure, muted).
- `StatBox.tsx`: the stat box, every stat of the catalogue and the site's own, as a box or a title-bar button (Controls), on Scouting and the draft room.
- `FormChips.tsx`: a team's or a club's form, its last results as square chips (`FormChips`), and one result's chip (`ResultChip`) (Marks: form), on My team, League home, the table and a club's page.
- `StatusChip.tsx`: a man's status chip after his name, a red cross out, a red card banned, an orange knock doubtful or a grey bar no game, its hover saying why (Tables and panels: Status chips; Marks: A doubt), on every page that marks one.
- `AutoTeamChip.tsx`: a team on the auto team, the event chip after its name, its hover saying what it does (Colour roles: event), on the table and the matchup.
- `MoreLink.tsx`: a panel's way on, "All mail ›", "Player card ›", its words then the hidden glyph at one spacing; `NextGlyph` gives a button or other link the same glyph, or with `arrow` the solid ► of a button to another view.
- `OverrideFields.tsx`: an override form's points box, to a tenth, and its reason (Controls), on the player card's override and the matchup's team override.
- `pitch/`: the pitch (Marks: the pitch), on Tactics, the Squad tab's eleven, a role card and the matchup: its measurements and room (`pitchMarkings.ts`, `pitch.css`), how its rows share its length (`rowLayout.ts`), its grass and markings (`PitchLines.tsx`), the roles' runs (`runs.ts`, `RoleRuns.tsx`), and a player's shirt in his club's colours (`Shirt.tsx`), also on the player card.
- `Placeholder.tsx`: data not held yet, a 1px muted outline in its place and size, its hover saying what will show (Marks: A placeholder).
- `LoadingMark.tsx`: a figure still loading, a muted "…" in its cell (Marks: A figure loading), on Tactics and Trades.

## Utilities in controls.css

- `action`: Continue, a page's one main button (Colour roles: action).
- `action-idle`: the action with nothing to do, Save with nothing to save (Colour roles: action; Controls: Discard and Save).
- `secondary-action`: Discard, Undo (Colour roles: secondary action).
- `danger-action`: the yes on a confirm that deletes or removes (Colour roles: danger action).
- `alert-strip`: something that needs you, under its orange edge (Colour roles: alert).
- `text-box`: a box to type in (Controls).
- `number-box`: a box for one number of a rule, in the figure colour (Colour roles: figure).
- `tick-well`: the tick box's well (Controls: Tick box).
- `radio-well`: a radio whose lines each hold more than a word, the tick well round (the auto team's switch).
- `key`: one of a row of butted keys, the chosen one pressed in (Controls: Keys).
- `text-align-inherit`: a button's words keep its cell's side (Tables and panels).

`display-face`, the second face (Type), and the row height `h-row` (Type, `--spacing-row`) live in
`src/styles.css`.

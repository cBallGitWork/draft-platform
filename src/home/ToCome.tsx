import { PanelNote } from "../ui/Panel";
import { Placeholder } from "../ui/Placeholder";
import { FoldingPanel } from "./FoldingPanel";
import { recapTitle, recapToComeWords, toComeLabel } from "./words";

// League home's panel whose data is still to come (docs/design/approved/home/,
// Placeholders): each in its place and size, an outline with what it waits for written inside,
// never a made-up figure (plate.md, Marks; Craig, 13 Nov 2026, on #1976).

/** The recap's panel before the gameweek's recap is written. */
export function RecapToCome({ gameweek }: { gameweek: number }) {
  const title = recapTitle(gameweek);
  const label = toComeLabel(title);
  return (
    <FoldingPanel title={title}>
      <div className="px-3 py-2">
        <Placeholder label={label} className="h-32 w-full" written={label} />
      </div>
      <PanelNote>{recapToComeWords(gameweek)}</PanelNote>
    </FoldingPanel>
  );
}

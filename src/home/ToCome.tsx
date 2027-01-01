import { PanelNote } from "../ui/Panel";
import { Placeholder } from "../ui/Placeholder";
import { FoldingPanel } from "./FoldingPanel";
import type { LeagueHome } from "./seam";
import { recapTitle, recapToComeWords, toComeLabel } from "./words";

// League home's panel whose data is still to come (docs/design/approved/home/,
// Placeholders): each in its place and size, an outline with what it waits for written inside,
// never a made-up figure (plate.md, Marks; Craig, 13 Nov 2026, on #1976).

/** Where the recap can still come from: the outline stays only while one is on its way. */
const ON_ITS_WAY: readonly RecapStage[] = ["waiting", "writing", "late"];
type RecapStage = NonNullable<LeagueHome["recapToCome"]>;

/** The recap's panel before the gameweek's recap is written, saying where it stands (S12.88). */
export function RecapToCome({ gameweek, stage }: { gameweek: number; stage: RecapStage }) {
  const title = recapTitle(gameweek);
  const label = toComeLabel(title);
  return (
    <FoldingPanel title={title}>
      {ON_ITS_WAY.includes(stage) && (
        <div className="px-3 py-2">
          <Placeholder label={label} className="h-32 w-full" written={label} />
        </div>
      )}
      <PanelNote>{recapToComeWords[stage](gameweek)}</PanelNote>
    </FoldingPanel>
  );
}

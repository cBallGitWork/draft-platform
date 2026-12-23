import { nextGameweekLabel, nextGlyph, previousGameweekLabel, previousGlyph } from "../shared/controls/words";
import { gameweekShort, gameweekWords } from "../shared/when/words";

// CM's ◄ GW ► stepper (plate.md, Colour roles: stepper), over a list of gameweeks: the league's
// fixtures (#33) and the Premier League's (#49) step through theirs with it.

const stepClasses = "flex min-w-tap items-center justify-center border-l border-plate-rule bg-stepper text-lead font-bold hover:bg-plate disabled:text-muted disabled:hover:bg-stepper lg:min-w-8";

/** The gameweek shown on the plate between the two keys as "GW9" (the approved pictures), its full
 *  name on hover, announced as it changes; an arrow is off at either end. */
export function GameweekStepper({
  gameweek,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
}: {
  gameweek: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex min-h-tap items-stretch lg:min-h-subtab">
      <button type="button" aria-label={previousGameweekLabel} disabled={!hasPrevious} onClick={onPrevious} className={stepClasses}>
        <span aria-hidden="true">{previousGlyph}</span>
      </button>
      <h3 aria-live="polite" aria-label={gameweekWords(gameweek)} title={gameweekWords(gameweek)} className="flex grow items-center justify-center border-l border-plate-rule px-3 font-bold">
        {gameweekShort(gameweek)}
      </h3>
      <button type="button" aria-label={nextGameweekLabel} disabled={!hasNext} onClick={onNext} className={stepClasses}>
        <span aria-hidden="true">{nextGlyph}</span>
      </button>
    </div>
  );
}

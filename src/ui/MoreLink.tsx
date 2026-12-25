import { Link } from "@tanstack/react-router";
import { nextGlyph, wayOnGlyph } from "../shared/controls/words";

/** The glyph after a way on ("Player card ›"), hidden from screen readers. A control that isn't a
 *  MoreLink but ends in the same glyph puts it after its words with `gap-1`, as here;
 *  `arrow` is the solid one a button to a whole other view takes ("All formations ►"). */
export function NextGlyph({ arrow = false }: { arrow?: boolean }) {
  return <span aria-hidden="true">{arrow ? nextGlyph : wayOnGlyph}</span>;
}

/** A panel's way on to the screen holding the whole of what it shows: "Matchup ›", "All mail ›",
 *  "Player card ›". One spacing before the glyph everywhere; the caller's classes place it. */
export function MoreLink({
  to,
  search,
  hash,
  className,
  "aria-label": label,
  children,
}: {
  to: string;
  search?: Record<string, unknown>;
  hash?: string;
  className?: string;
  "aria-label"?: string;
  children: string;
}) {
  return (
    <Link to={to} search={search} hash={hash} aria-label={label} className={`flex min-h-tap items-center gap-1 font-semibold${className === undefined ? "" : ` ${className}`}`}>
      {children}
      <NextGlyph />
    </Link>
  );
}

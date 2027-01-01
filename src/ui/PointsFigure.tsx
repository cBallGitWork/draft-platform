import { LoadingMark } from "./LoadingMark";
import { figureWords, noFigureWords } from "../shared/words";

/** A player's points figure: "—", saying why on hover (`why`), while none is priced, and the
 *  loading mark while it is undefined. Drawn as the
 *  element its place needs: a table's cell, a fact's value or a span. */
export function PointsFigure({
  points,
  why,
  as: Element = "span",
  className = "",
}: {
  points: number | null | undefined;
  why: string;
  as?: "span" | "dd" | "td";
  className?: string;
}) {
  if (points === undefined)
    return (
      <Element className={className}>
        <LoadingMark />
      </Element>
    );
  return points === null ? (
    <Element title={why} className={`${className} text-muted`}>
      {noFigureWords}
    </Element>
  ) : (
    <Element className={`${className} font-bold text-figure`}>{figureWords(points)}</Element>
  );
}

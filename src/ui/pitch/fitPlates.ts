// A small pitch's name plates (#4544): each surname whole on one line under his shirt, never cut
// (plateNames.ts). A plate wider than his place takes the room his neighbours' plates leave empty,
// half each where both want it, never past the pitch's edge; only a name that still doesn't fit is
// drawn in smaller letters, and everyone else's stay as they are.

import { useLayoutEffect, type RefObject } from "react";

/** The attributes that mark, inside the pitch, a man's place, his plate and the name on it. */
export const PLATE_PLACE = { "data-plate-place": "" } as const;
export const PLATE = { "data-plate": "" } as const;
export const PLATE_NAME = { "data-plate-name": "" } as const;

type Place = { middle: number; row: number; width: number; plate: HTMLElement; name: HTMLElement };

/** Fits the plates inside `pitch` as it is drawn, again whenever it changes size or its type loads. */
export function useFittedPlates(pitch: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = pitch.current;
    if (element === null) return;
    fitPlates(element);
    const resized = new ResizeObserver(() => fitPlates(element));
    resized.observe(element);
    let gone = false;
    void document.fonts?.ready.then(() => gone || fitPlates(element));
    return () => {
      gone = true;
      resized.disconnect();
    };
  });
}

function fitPlates(pitch: HTMLElement) {
  const names = pitch.querySelectorAll<HTMLElement>("[data-plate-name]");
  for (const name of names) name.style.fontSize = "";
  const places: Place[] = [...pitch.querySelectorAll<HTMLElement>("[data-plate-place]")].flatMap((place) => {
    const plate = place.querySelector<HTMLElement>("[data-plate]");
    const name = plate?.querySelector<HTMLElement>("[data-plate-name]");
    if (!plate || !name) return [];
    const box = place.getBoundingClientRect();
    return [{ middle: box.left + box.width / 2, row: Math.round(box.top + box.height / 2), width: plate.getBoundingClientRect().width, plate, name }];
  });
  const frame = pitch.getBoundingClientRect();
  const left = frame.left + pitch.clientLeft;
  const right = left + pitch.clientWidth;
  const rows = new Map<number, Place[]>();
  for (const place of places) rows.set(place.row, [...(rows.get(place.row) ?? []), place]);
  for (const row of rows.values()) {
    row.sort((a, b) => a.middle - b.middle);
    row.forEach((place, index) => {
      // Half the width his plate may take, either side of his middle.
      const neighbours = [row[index - 1], row[index + 1]].filter((other) => other !== undefined);
      const half = Math.min(
        place.middle - left,
        right - place.middle,
        ...neighbours.map((other) => {
          const apart = Math.abs(other.middle - place.middle);
          return Math.max(apart - other.width / 2, apart / 2);
        }),
      );
      if (place.width <= 2 * half) return;
      const text = place.name.getBoundingClientRect().width;
      const padding = place.width - text;
      const size = parseFloat(getComputedStyle(place.name).fontSize);
      // A hair under, so rounding never tips him over.
      place.name.style.fontSize = `${Math.floor(((size * (2 * half - padding)) / text) * 10) / 10 - 0.1}px`;
    });
  }
}

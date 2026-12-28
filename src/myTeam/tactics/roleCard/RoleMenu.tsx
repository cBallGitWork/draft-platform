import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type RefObject } from "react";
import { rolesFor, roleIn, type Formation } from "../../../../convex/lineup/roles";
import { starsIn } from "../../../../convex/stars/bestRole";
import { POINTER_DOWN, RESIZE } from "../../../shared/browserEvents";
import { NextGlyph } from "../../../ui/MoreLink";
import { StarRating } from "../../../ui/StarRating";
import type { SquadMember, Starter } from "../lineupEdits";
import { moreAboutRolesWords, ROLE_FIT_SUBJECT, roleMenuLabel } from "../words";

/** The space between the role pressed and its menu, in pixels. */
const MENU_GAP = 4;
const ROW = "flex min-h-tap w-full items-center px-3 text-left font-semibold hover:bg-row-picked lg:min-h-row";

/** A starter's role menu (spec/05 `S05.45`; the approved role menu): dropped from the role pressed,
 *  on the pitch or in his row, the roles his slot offers with his stars, the one he plays lit, and
 *  More about roles, his role card. One press plays him in a role. It opens over the role where
 *  there is no room under it, and stays inside `within`, which holds the whole tab. A press anywhere
 *  else closes it, as the keyboard leaving it does; Escape is the hand's (useTacticsHand.ts). */
export function RoleMenu({
  player,
  starter,
  formation,
  anchor,
  within,
  onRole,
  onMore,
  onClose,
}: {
  player: SquadMember;
  starter: Starter;
  formation: Formation;
  /** The role pressed. */
  anchor: HTMLElement;
  within: RefObject<HTMLElement | null>;
  onRole(role: string): void;
  onMore(): void;
  onClose(): void;
}) {
  const labelId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: 0, top: 0 });
  const playing = roleIn(starter, starter.role).key;

  useLayoutEffect(() => {
    const place = () => {
      const role = anchor.getBoundingClientRect();
      const tab = within.current!.getBoundingClientRect();
      const { offsetWidth, offsetHeight } = menu.current!;
      const under = role.bottom + MENU_GAP;
      const over = role.top - MENU_GAP - offsetHeight;
      const top = under + offsetHeight > window.innerHeight && over >= 0 ? over : under;
      setAt({ left: Math.max(0, Math.min(role.left - tab.left, tab.width - offsetWidth)), top: top - tab.top });
    };
    place();
    window.addEventListener(RESIZE, place);
    return () => window.removeEventListener(RESIZE, place);
  }, [anchor, within]);

  // The keyboard starts on the role he plays.
  useEffect(() => menu.current?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus({ preventScroll: true }), []);

  useEffect(() => {
    const closeOutside = ({ target }: PointerEvent) => {
      // The role itself closes it on its own press.
      if (target instanceof Node && !menu.current?.contains(target) && !anchor.contains(target)) onClose();
    };
    document.addEventListener(POINTER_DOWN, closeOutside);
    return () => document.removeEventListener(POINTER_DOWN, closeOutside);
  }, [anchor, onClose]);

  const closeOnLeaving = ({ currentTarget, relatedTarget }: FocusEvent) => {
    if (relatedTarget !== null && !currentTarget.contains(relatedTarget) && !relatedTarget.contains(anchor)) onClose();
  };

  return (
    <div ref={menu} role="group" aria-labelledby={labelId} onBlur={closeOnLeaving} style={at} className="absolute z-10 w-role-menu border border-muted bg-panel-solid text-fact">
      <h3 id={labelId} className="sr-only">
        {roleMenuLabel(player.name)}
      </h3>
      <ul>
        {rolesFor(starter, formation, player.positions).map(({ key, name }) => (
          <li key={key} aria-current={key === playing || undefined} className="aria-current:bg-row-picked aria-current:shadow-current-edge">
            <button type="button" aria-pressed={key === playing} onClick={() => (key === playing ? onClose() : onRole(key))} className={ROW}>
              {name}{" "}
              <span className="ml-auto">
                <StarRating stars={starsIn(starter, key, player.stars)} subject={ROLE_FIT_SUBJECT} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" aria-haspopup="dialog" onClick={onMore} className={`${ROW} gap-1 border-t border-group-rule`}>
        {moreAboutRolesWords}
        <NextGlyph />
      </button>
    </div>
  );
}

// Who can stand where, for the score checker, written out from spec/05 (The pitch, Roles) and spec/06
// (The labels), importing nothing of the site's (values.mjs says why).

export const KEEPER_AREA = "goalkeeper";
export const DEFENCE_AREA = "defence";
const WIDE = ["left", "right"];
const CENTRE = ["leftCentre", "centre", "rightCentre"];
const ANY = [...WIDE, ...CENTRE];

/** The position a slot stands for, wide then centre (spec/14, How a rule scores), under the labels
 *  the site saves: CDM and CAM are the DM and AM a manager reads (spec/06 S06.13). */
const POSITION_OF_SLOT = {
  goalkeeper: { wide: "GK", centre: "GK" },
  defence: { wide: "FB", centre: "CB" },
  defensiveMidfield: { wide: "WB", centre: "CDM" },
  midfield: { wide: "WM", centre: "CM" },
  attackingMidfield: { wide: "W", centre: "CAM" },
  attack: { wide: "ST", centre: "ST" },
};

export const positionOf = ({ area, lane }) => POSITION_OF_SLOT[area][WIDE.includes(lane) ? "wide" : "centre"];

/** The lanes each position plays in each area (spec/06 S06.6), a forward behind the striker in the
 *  middle and never the wide slots (S06.18), a central midfielder in the middle of the rows either
 *  side of his (S06.19). */
const PLAYS = {
  GK: { goalkeeper: ANY },
  CB: { defence: ANY },
  FB: { defence: ANY },
  WB: { defence: ANY, defensiveMidfield: WIDE, midfield: WIDE },
  CDM: { defensiveMidfield: ANY, midfield: ANY },
  CM: { midfield: ANY, defensiveMidfield: CENTRE, attackingMidfield: CENTRE },
  WM: { midfield: ANY, attackingMidfield: WIDE },
  CAM: { attackingMidfield: ANY, attack: ANY },
  W: { attackingMidfield: ANY, midfield: WIDE },
  SS: { attackingMidfield: ANY, attack: ANY },
  ST: { attack: ANY, attackingMidfield: CENTRE },
};

export const canPlay = (positions, { area, lane }) => positions.some((position) => PLAYS[position]?.[area]?.includes(lane));

/** The areas a position only fills in: a forward's behind the striker, a central midfielder's either
 *  side of his own row (S06.18, S06.19). */
const FILLS_IN = { ST: ["attackingMidfield"], CM: ["defensiveMidfield", "attackingMidfield"] };

/** Whether none of his positions has the slot's area for its own: he only fills in there. */
export const onlyFillsIn = (positions, { area }) => positions.every((position) => !PLAYS[position]?.[area] || FILLS_IN[position]?.includes(area));

/** Each slot's roles, its first the one a starter with none saved plays (spec/05, Roles). */
const ROLES = {
  GK: ["shotStopper", "sweeperKeeper", "distributor", "commandingKeeper"],
  FB: ["overlappingFullBack", "invertedFullBack", "playmakingFullBack", "defensiveFullBack"],
  CB: ["stopper", "ballPlayingDefender", "noNonsenseCentreBack", "attackingCentreBack", "sweeper", "libero"],
  WB: ["attackingWingBack", "holdingWingBack", "completeWingBack", "invertedWingBack", "goalscoringWingBack"],
  CDM: ["metronome", "quarterback", "halfBack", "engine", "tower", "destroyer"],
  CM: ["boxToBox", "ballWinner", "attackingEight", "midfieldEngine"],
  WM: ["wideMidfielder", "defensiveWinger", "wideMidfieldPlaymaker", "crosser"],
  CAM: ["numberTen", "attackingMidfieldShadowStriker", "carrier", "pressingTen"],
  W: ["winger", "dribbler", "insideForward", "widePlaymaker", "pressingWinger", "trackingWinger"],
  ST: ["poacher", "targetMan", "inBehindStriker", "pressingForward", "falseNine"],
};

/** Back to front, and left to right: the lineup's order (spec/05, The pitch). */
const AREAS = Object.keys(POSITION_OF_SLOT);
const LANES = ["left", "leftCentre", "centre", "rightCentre", "right"];
const orderOf = ({ area, lane }) => [AREAS.indexOf(area), LANES.indexOf(lane)];
export const byLineupOrder = (one, other) => {
  const [[area, lane], [otherArea, otherLane]] = [orderOf(one), orderOf(other)];
  return area - otherArea || lane - otherLane;
};
const sameSlot = (one, other) => one.area === other.area && one.lane === other.lane;

/** Sweeper and libero need this many centre-backs (spec/05, Roles). */
const BACK_THREE = 3;
const BACK_THREE_ROLES = ["sweeper", "libero"];
const FALSE_NINE = "falseNine";
const PRESSING_WINGER = "pressingWinger";

export const firstRoleAt = (slot) => ROLES[positionOf(slot)][0];

/** Whether a man may play the role (S05.29): the attack's are a striker's or a support striker's, but
 *  false 9 an attacking midfielder's too; the pressing winger's a winger's. */
export function takesRole(positions, role) {
  if (role === PRESSING_WINGER) return positions.includes("W");
  if (!ROLES.ST.includes(role) || positions.includes("ST") || positions.includes("SS")) return true;
  return role === FALSE_NINE && positions.includes("CAM");
}

/** The roles he may play in the slot, `others` being where the rest of the eleven stand. */
export function rolesHeTakes(positions, slot, others) {
  const backThree = [...others, slot].filter((each) => positionOf(each) === "CB").length >= BACK_THREE;
  return ROLES[positionOf(slot)].filter((role) => takesRole(positions, role) && (backThree || !BACK_THREE_ROLES.includes(role)));
}

/** The outfield slots nobody stands in, nearest `to` first: the fewest areas away, then lanes. */
export function freeSlotsNear(to, others) {
  const [area, lane] = orderOf(to);
  const away = (slot) => [Math.abs(orderOf(slot)[0] - area), Math.abs(orderOf(slot)[1] - lane)];
  return AREAS.filter((each) => each !== KEEPER_AREA)
    .flatMap((each) => LANES.map((eachLane) => ({ area: each, lane: eachLane })))
    .filter((slot) => !others.some((taken) => sameSlot(taken, slot)))
    .sort((one, other) => away(one)[0] - away(other)[0] || away(one)[1] - away(other)[1] || byLineupOrder(one, other));
}

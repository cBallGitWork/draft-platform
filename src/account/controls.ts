// The Account page's buttons and boxes at the size its approved picture draws them on the desk
// (docs/design/approved/account): 32px tall, a full tap on the phone.

const DESK_HEIGHT = "lg:min-h-8";
export const NAME_ACTION = `action ${DESK_HEIGHT}`;
export const ROW_BOX = `text-box w-full lg:w-75 ${DESK_HEIGHT}`;
const SMALL = `lg:px-3 lg:text-data lg:font-normal ${DESK_HEIGHT}`;
export const SMALL_ACTION = `secondary-action ${SMALL}`;
/** The same, greyed: it can't be pressed now, and what is beside it says why. */
export const GREYED_ACTION = `action-idle cursor-default ${SMALL}`;
/** The two "are you sure"s: ui/Confirm.tsx's question and buttons in an orange-edged strip. */
export const CONFIRM_STRIP = "alert-strip flex flex-col gap-2.5 py-2.5 *:first:font-semibold *:first:text-fact lg:[&_button]:min-h-8 lg:[&_button]:px-3 lg:[&_button]:text-data lg:[&_.secondary-action]:font-normal";

// The two widths a screen is shot at: the desk's, and the phone's when Craig asks for it
// (docs/design/plate.md; the approved pictures are the desk's first, docs/design/approved/README.md).

export const PHONE = { width: 390, height: 844 };
export const DESK = { width: 1440, height: 900 };

// The two widths between them where a page is likeliest to outgrow its window, which the browser
// tests check too: Tailwind's sm, where a table's figures come back, and its lg, where the desk's
// columns first sit side by side.
export const JUST_PAST_PHONE = { width: 640, height: 900 };
export const NARROWEST_DESK = { width: 1024, height: 900 };

// A small laptop's window, narrower than the pictures'.
export const LAPTOP = { width: 1280, height: 800 };

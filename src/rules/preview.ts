// What the rules screens' previews (src/app/preview.ts) share: the rules row their part is read from,
// and the gameweek a change saved now would take effect from.

import { previewGameweek } from "../shared/preview";
import type { Revision } from "./rulesEdits";

export const PREVIEW_REVISION = "preview-rules" as Revision;
/** The first gameweek not begun: the preview's own has passed its deadline. */
export const PREVIEW_CHANGES_FROM = previewGameweek + 1;

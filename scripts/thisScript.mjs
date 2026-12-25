// What every script asks of itself (#1723): was it run directly, and where is the checkout it sits in.

import { realpathSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The checkout's root: the folder above scripts/. */
export const CHECKOUT = dirname(dirname(fileURLToPath(import.meta.url)));

/** Whether the module at `metaUrl` (its `import.meta.url`) is the one node was run with, not an import.
 *  node resolves links in `metaUrl` but not in `argv[1]` (a Mac's /tmp is a link), so the real path is compared. */
export const ranDirectly = (metaUrl) =>
  process.argv[1] !== undefined && metaUrl === pathToFileURL(realpathSync(process.argv[1])).href;

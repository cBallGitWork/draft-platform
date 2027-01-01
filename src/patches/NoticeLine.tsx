import { Link } from "@tanstack/react-router";
import { CloseButton, Problem } from "../ui/Panel";
import { useChange } from "../shared/useChange";
import { PATCH_NOTES_PATH } from "./paths";
import type { PatchesSeam, WaitingPatch as Waiting } from "./seam";
import { bannerWords, dismissWords, patchNotesLinkWords } from "./words";

/** The link to the patch notes, from the scoring notice and from Player scoring. */
export function PatchNotesLink() {
  return (
    <Link to={PATCH_NOTES_PATH} className="flex min-h-tap items-center text-fact underline">
      {patchNotesLinkWords}
    </Link>
  );
}

/** The patch waiting to take effect; null while there is none, or it loads. */
export const useWaitingPatch = (seam: PatchesSeam): Waiting | null => seam.useBanner() ?? null;

/** What changes and when, the patch notes, and a cross, which hides the notice for whoever is signed
 *  in; why, if that is refused. What the tag opens (PatchTag.tsx). */
export function NoticeLine({ seam, waiting }: { seam: PatchesSeam; waiting: Waiting }) {
  const { busy, problem, run } = useChange();
  return (
    <>
      <div role="status" className="alert-strip flex flex-wrap items-center gap-x-3 py-0">
        <p className="py-2 font-bold">{bannerWords(waiting.takesEffectAt)}</p>
        <PatchNotesLink />
        <CloseButton label={dismissWords} disabled={busy} close={() => void run(() => seam.dismiss(waiting.versionId))} className="ml-auto text-lead font-bold text-fact" />
      </div>
      <Problem problem={problem} />
    </>
  );
}

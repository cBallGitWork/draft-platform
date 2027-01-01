import { Link } from "@tanstack/react-router";
import { CloseButton, Problem } from "../ui/Panel";
import { QuietBoundary } from "../shared/QuietBoundary";
import { useChange } from "../shared/useChange";
import { PATCH_NOTES_PATH } from "./paths";
import type { PatchesSeam, WaitingPatch as Waiting } from "./seam";
import { bannerWords, dismissWords, patchNotesLinkWords } from "./words";

/** The link to the patch notes, from the banner and from Player scoring. */
export function PatchNotesLink() {
  return (
    <Link to={PATCH_NOTES_PATH} className="flex min-h-tap items-center text-fact underline">
      {patchNotesLinkWords}
    </Link>
  );
}

/** The notice across the page from a patch's announcement until it takes effect (spec/14, Changes
 *  and corrections), on the draft room and My team, whose heads have no room for the tag every other
 *  page has (PatchTag.tsx). Nothing while no patch waits, and nothing where its read fails: it never
 *  takes a page down. */
export function PatchBanner({ seam }: { seam: PatchesSeam }) {
  return (
    <QuietBoundary>
      <WaitingPatch seam={seam} />
    </QuietBoundary>
  );
}

function WaitingPatch({ seam }: { seam: PatchesSeam }) {
  const waiting = useWaitingPatch(seam);
  return (
    waiting && (
      <div className="mb-2">
        <NoticeLine seam={seam} waiting={waiting} />
      </div>
    )
  );
}

/** The patch waiting to take effect; null while there is none, or it loads. */
export const useWaitingPatch = (seam: PatchesSeam): Waiting | null => seam.useBanner() ?? null;

/** What changes and when, the patch notes, and a cross, which hides the notice for whoever is signed
 *  in; why, if that is refused. The strip's line, and what the tag opens. */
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

import { Link } from "@tanstack/react-router";
import { CloseButton, Problem } from "../ui/Panel";
import { QuietBoundary } from "../shared/QuietBoundary";
import { useChange } from "../shared/useChange";
import { PATCH_NOTES_PATH } from "./paths";
import type { PatchesSeam } from "./seam";
import { bannerWords, dismissWords, patchNotesLinkWords } from "./words";

/** The link to the patch notes, from the banner and from Player scoring. */
export function PatchNotesLink() {
  return (
    <Link to={PATCH_NOTES_PATH} className="flex min-h-tap items-center text-fact underline">
      {patchNotesLinkWords}
    </Link>
  );
}

/** The banner under the top bar from a patch's announcement until it takes effect (spec/14, Changes
 *  and corrections): what and when, the patch notes, and a cross, which hides it for whoever is
 *  signed in. Nothing while no patch waits, and nothing where its read fails: it stands on every
 *  page, so it never takes one down. */
export function PatchBanner({ seam }: { seam: PatchesSeam }) {
  return (
    <QuietBoundary>
      <WaitingPatch seam={seam} />
    </QuietBoundary>
  );
}

function WaitingPatch({ seam }: { seam: PatchesSeam }) {
  const waiting = seam.useBanner();
  const { busy, problem, run } = useChange();
  if (!waiting) return null;
  return (
    <div className="mb-2">
      <div role="status" className="alert-strip flex flex-wrap items-center gap-x-3 py-0">
        <p className="py-2 font-bold">{bannerWords(waiting.takesEffectAt)}</p>
        <PatchNotesLink />
        <CloseButton label={dismissWords} disabled={busy} close={() => void run(() => seam.dismiss(waiting.versionId))} className="ml-auto text-lead font-bold text-fact" />
      </div>
      <Problem problem={problem} />
    </div>
  );
}

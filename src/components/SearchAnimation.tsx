import { lazy, Suspense, useEffect, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { Search } from "lucide-react";

const Lottie = lazy(() => import("lottie-react").then((module) => ({ default: module.LottieLight })));

function StaticSearch() {
  return <div className="mx-auto flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden" aria-hidden="true"><Search className="h-full w-full text-primary" strokeWidth={1.5} /></div>;
}

/** Decorative, locally bundled animation; never starts for reduced motion. */
export function SearchAnimation() {
  const [reducedMotion, setReducedMotion] = useState(true);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  return (
    <div className="flex flex-col items-center">
      <div className="mx-auto h-[72px] w-[72px] shrink-0 overflow-hidden [&_svg]:!h-full [&_svg]:!w-full">
      {reducedMotion || paused ? <StaticSearch /> : (
        <ClientOnly fallback={<StaticSearch />}>
          <Suspense fallback={<StaticSearch />}>
            <Lottie src="/animations/customer-search.json" autoplay loop className="h-full w-full" style={{ width: "100%", height: "100%" }} aria-hidden="true" />
          </Suspense>
        </ClientOnly>
      )}
      </div>
      {!reducedMotion && <button type="button" className="min-h-11 px-3 text-xs text-muted-foreground underline underline-offset-4" onClick={() => setPaused((value) => !value)}>{paused ? "Play animation" : "Pause animation"}</button>}
    </div>
  );
}
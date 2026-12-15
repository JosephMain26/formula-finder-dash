import { lazy, Suspense, useEffect, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { Search } from "lucide-react";

const Lottie = lazy(() => import("lottie-react").then((module) => ({ default: module.LottieLight })));

function StaticSearch() {
  return <div className="flex h-[120px] w-[120px] items-center justify-center" aria-hidden="true"><Search className="h-16 w-16 text-primary" strokeWidth={1.5} /></div>;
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
      {reducedMotion || paused ? <StaticSearch /> : (
        <ClientOnly fallback={<StaticSearch />}>
          <Suspense fallback={<StaticSearch />}>
            <Lottie src="/animations/customer-search.json" autoplay loop className="h-[120px] w-[120px]" aria-hidden="true" />
          </Suspense>
        </ClientOnly>
      )}
      {!reducedMotion && <button type="button" className="min-h-11 px-3 text-xs text-muted-foreground underline underline-offset-4" onClick={() => setPaused((value) => !value)}>{paused ? "Play animation" : "Pause animation"}</button>}
    </div>
  );
}
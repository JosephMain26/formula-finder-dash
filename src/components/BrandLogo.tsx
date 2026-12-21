import { cn } from "@/lib/utils";

/**
 * The Jobz Track logo. A text placeholder for now: replace the contents of this one component
 * with the real SVG when it arrives and every place that shows the logo follows.
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span role="img" aria-label="Jobz Track" className={cn("font-display text-2xl leading-none tracking-tight", className)}>
      <span className="font-semibold text-sidebar-foreground">Jobz</span>
      <span className="font-normal text-finish-teal">track</span>
    </span>
  );
}

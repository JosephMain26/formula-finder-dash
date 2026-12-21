import { cn } from "@/lib/utils";

/** The replaceable Jobz Track logo: reversed for navy, color for light backgrounds. */
export function BrandLogo({
  variant = "reversed",
  className,
}: {
  variant?: "reversed" | "color";
  className?: string;
}) {
  const reversed = variant === "reversed";
  return (
    <img
      src={reversed ? "/logo-horizontal-reversed.png" : "/logo-horizontal.png"}
      alt="Jobz Track"
      width={reversed ? 417 : 428}
      height={80}
      fetchPriority="high"
      className={cn("h-8 w-auto", className)}
    />
  );
}

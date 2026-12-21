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
  const light = (
    <img
      src={reversed ? "/logo-horizontal-reversed.png" : "/logo-horizontal.png"}
      alt="Jobz Track"
      width={reversed ? 417 : 428}
      height={80}
      fetchPriority="high"
      className={cn("h-8 w-auto", !reversed && "dark:hidden", className)}
    />
  );
  if (reversed) return light;
  // The colour logo's navy lettering disappears on dark surfaces, so dark mode shows the reversed one.
  return (
    <>
      {light}
      <img
        src="/logo-horizontal-reversed.png"
        alt="Jobz Track"
        width={417}
        height={80}
        className={cn("hidden h-8 w-auto dark:block", className)}
      />
    </>
  );
}

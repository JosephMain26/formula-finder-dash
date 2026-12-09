import { useEffect, useState } from "react";
import { Package } from "lucide-react";
import { getProductPhotoUrl } from "@/lib/products";
import { cn } from "@/lib/utils";

const cache = new Map<string, string>();

/** Square product photo from the private product-photos storage, with an empty-photo box fallback. */
export function ProductPhotoThumb({ path, alt, className }: { path: string | null | undefined; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(path ? cache.get(path) ?? null : null);

  useEffect(() => {
    if (!path) { setUrl(null); return; }
    const hit = cache.get(path);
    if (hit) { setUrl(hit); return; }
    let active = true;
    getProductPhotoUrl(path).then((u) => {
      if (u) cache.set(path, u);
      if (active) setUrl(u);
    });
    return () => { active = false; };
  }, [path]);

  return (
    <div className={cn("shrink-0 rounded-md border bg-muted flex items-center justify-center overflow-hidden", className)}>
      {url ? (
        <img src={url} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Package className="h-1/3 w-1/3 text-muted-foreground" aria-hidden />
      )}
    </div>
  );
}

import { MapPin } from "lucide-react";

/** Embedded map of the job address (no API key). The map is hidden in print; the link stays. */
export function AddressMap({ address }: { address: string | null | undefined }) {
  const a = (address || "").trim();
  if (!a) return null;
  const q = encodeURIComponent(a);
  return (
    <div className="space-y-1">
      <iframe
        title="Map of the job address"
        src={`https://www.google.com/maps?q=${q}&output=embed`}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className="h-[200px] w-full rounded-md border print:hidden"
      />
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${q}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        <MapPin className="h-3 w-3" /> Open in Google Maps
      </a>
    </div>
  );
}

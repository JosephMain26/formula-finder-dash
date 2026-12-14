import { cn } from "@/lib/utils";

type Row = { name: string; value: number };

/** Wrapping legend shown under pie/donut charts on phones and tablets: name, amount and share. */
export function PieLegend({
  data, colors, format, className,
}: { data: Row[]; colors: string[]; format: (n: number) => string; className?: string }) {
  const total = data.reduce((s, r) => s + Math.max(0, Number(r.value) || 0), 0);
  return (
    <ul className={cn("flex flex-wrap gap-x-3 gap-y-1 text-xs leading-snug", className)}>
      {data.map((r, i) => (
        <li key={`${r.name}-${i}`} className="flex min-w-0 max-w-full items-baseline gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 translate-y-px rounded-full" style={{ background: colors[i % colors.length] }} />
          <span className="min-w-0 break-words">{r.name}</span>
          <span className="shrink-0 font-semibold">{format(Number(r.value) || 0)}</span>
          {total > 0 && (
            <span className="shrink-0 text-muted-foreground">{Math.round((Math.max(0, Number(r.value) || 0) / total) * 100)}%</span>
          )}
        </li>
      ))}
    </ul>
  );
}

import { Card } from "@/components/ui/card";
import { AutoFitText } from "@/components/AutoFitText";
import type { StatValue } from "@/components/home/stats";
import { cn } from "@/lib/utils";

/** One number card. `onOpen` makes the whole card a button (Open jobs, Quotes given). */
export function StatWidget({ label, stat, onOpen }: { label: string; stat: StatValue; onOpen?: (() => void) | undefined }) {
  const Icon = stat.icon;
  const body = (
    <div className="flex h-full min-h-0 items-stretch gap-3 p-4 text-left">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="truncate text-xs font-medium text-muted-foreground">{label}</div>
        <div className="min-h-0 flex-1">
          <AutoFitText text={stat.value} max={30} min={12} className="font-display font-semibold" />
        </div>
        {stat.sub && <div className="truncate text-xs text-muted-foreground" title={stat.sub}>{stat.sub}</div>}
      </div>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary text-primary">
        <Icon className="h-4 w-4" />
      </span>
    </div>
  );
  return (
    <Card className={cn("h-full min-h-0 overflow-hidden shadow-xs", onOpen && "transition-shadow hover:ring-2 hover:ring-ring")}>
      {onOpen ? (
        <button type="button" onClick={onOpen} className="block h-full w-full rounded-card focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          {body}
        </button>
      ) : body}
    </Card>
  );
}

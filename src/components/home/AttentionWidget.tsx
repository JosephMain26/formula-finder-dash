import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ATTENTION_LABELS, type AttentionKey } from "@/lib/homeAttention";
import { cn } from "@/lib/utils";

const ROW = "grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-lg px-2 py-3 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

function Count({ n }: { n: number }) {
  return (
    <span className={cn("min-w-8 rounded-full px-2 py-0.5 text-center font-display text-sm font-semibold tabular-nums", n > 0 ? "status-pending" : "bg-muted text-muted-foreground")}>
      {n}
    </span>
  );
}

/**
 * Counts that open the matching list. `billing` is null for people without Billing,
 * who then only see the quotes line (built from the jobs they can already see).
 */
export function AttentionWidget({ billing, quotesDue, onOpenQuotes }: {
  billing: Record<AttentionKey, number> | null; quotesDue: number; onOpenQuotes: () => void;
}) {
  const billingRow = (key: AttentionKey) => billing && (
    <li key={key}>
      <Link to="/billing" search={{ filter: key }} className={ROW}>
        <span className="truncate">{ATTENTION_LABELS[key]}</span>
        <Count n={billing[key]} />
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </Link>
    </li>
  );
  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden shadow-xs">
      <h2 className="p-4 pb-1 text-base font-semibold">Needs attention</h2>
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto px-2 pb-2">
        {billingRow("awaiting")}
        {billingRow("overdue")}
        <li>
          <button type="button" onClick={onOpenQuotes} className={ROW}>
            <span className="truncate">Quotes needing follow-up</span>
            <Count n={quotesDue} />
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>
        </li>
        {billingRow("deposit")}
      </ul>
    </Card>
  );
}

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { accountLabel, markPriceAlertsSeen, money, type PriceAlert } from "@/lib/expenses";
import { formatLocalDate } from "@/lib/utils";

/** Price changes found on supplier invoices. Internal cost data — admins and managers only. */
export function PriceAlertsDialog({
  open,
  onOpenChange,
  alerts,
  onChanged,
  onOpenExpense,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  alerts: PriceAlert[];
  onChanged: () => void;
  onOpenExpense: (expenseId: string) => void;
}) {
  const unseen = alerts.filter((a) => !a.seen);

  async function markSeen(ids: string[]) {
    try {
      await markPriceAlertsSeen(ids);
      onChanged();
    } catch (e: any) {
      toast.error(e?.message || "Could not update alerts");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[calc(100vw-2rem)] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Price alerts</DialogTitle>
          <DialogDescription>Products whose price changed since the last time you bought them.</DialogDescription>
        </DialogHeader>

        {unseen.length > 1 && (
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={() => markSeen(unseen.map((a) => a.id))}>
              <Check className="h-4 w-4 mr-1" /> Mark all seen
            </Button>
          </div>
        )}

        {alerts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No price changes yet.</p>
        ) : (
          <ul className="space-y-2">
            {alerts.map((a) => {
              const up = Number(a.new_unit_price) > Number(a.previous_unit_price);
              const oldAccount = accountLabel(a.previous_account) || "No account";
              const newAccount = accountLabel(a.account) || "No account";
              return (
                <li key={a.id} className={`rounded-md border p-3 text-sm ${a.seen ? "opacity-60" : ""}`}>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{a.products?.name || "Product"}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {a.vendors?.name || "Unknown vendor"}
                        {a.expense?.invoice_date ? ` · ${formatLocalDate(a.expense.invoice_date)}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="flex items-center justify-end gap-1 font-medium">
                        {money(a.previous_unit_price)} <ArrowRight className="h-3.5 w-3.5" /> {money(a.new_unit_price)}
                      </p>
                      {a.pct_change != null && (
                        <Badge className={`${up ? "bg-destructive text-destructive-foreground hover:bg-destructive" : "bg-green-500 text-white hover:bg-green-500"}`}>
                          {a.pct_change > 0 ? "+" : ""}{a.pct_change}%
                        </Badge>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {oldAccount === newAccount ? `Account: ${newAccount}` : `Account: ${oldAccount} → ${newAccount}`}
                  </p>
                  {a.cheapest_unit_price != null && (
                    <p className="mt-1 text-xs font-medium">
                      Cheaper elsewhere: {money(a.cheapest_unit_price)} via {accountLabel(a.cheapest_account) || "another account"}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {a.previous_expense_id && (
                      <Button size="sm" variant="outline" onClick={() => onOpenExpense(a.previous_expense_id as string)}>
                        Previous invoice{a.previous_expense?.invoice_number ? ` #${a.previous_expense.invoice_number}` : ""}
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => onOpenExpense(a.expense_id)}>
                      New invoice{a.expense?.invoice_number ? ` #${a.expense.invoice_number}` : ""}
                    </Button>
                    {!a.seen && (
                      <Button size="sm" variant="ghost" className="ml-auto" onClick={() => markSeen([a.id])}>
                        <Check className="h-4 w-4 mr-1" /> Mark seen
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { processExpense } from "./expenseParse.server";

const ParseInput = z.object({ expenseId: z.string().uuid() });

/**
 * Reads every uploaded page of an expense with AI, fills its fields + line items,
 * then checks for price changes. Runs as the signed-in user, so only admins and
 * managers get past the expense tables' access rules.
 */
export const parseExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ParseInput.parse(input))
  .handler(async ({ data, context }) => {
    let origin: string | undefined;
    try {
      origin = new URL(getRequest().url).origin;
    } catch {
      origin = undefined;
    }
    const result = await processExpense(context.supabase as any, data.expenseId, context.userId, origin);
    return { ok: true as const, pageCount: result.pageCount, alertsCount: result.alertsCount, duplicateOf: result.duplicateOf };
  });

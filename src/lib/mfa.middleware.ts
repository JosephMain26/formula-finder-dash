import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Signed in AND passed the second sign-in step. Use this instead of requireSupabaseAuth for app server functions. */
export const requireMfa = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { data } = await (context.supabase as any).rpc("mfa_ok");
    if (data !== true) throw new Response("Two-step sign-in required", { status: 403 });
    return next();
  });

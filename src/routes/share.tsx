import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { joinShared, stashShare } from "@/lib/shareTarget";

// Android share target (see public/manifest.webmanifest): text shared into the installed app lands here,
// is kept for after sign-in, and opens Parse message pre-filled (BottomNav picks it up).
export const Route = createFileRoute("/share")({
  validateSearch: (search: Record<string, unknown>): { title?: string; text?: string; url?: string } => {
    const out: { title?: string; text?: string; url?: string } = {};
    const title = search["title"];
    const text = search["text"];
    const url = search["url"];
    if (typeof title === "string" && title) out.title = title;
    if (typeof text === "string" && text) out.text = text;
    if (typeof url === "string" && url) out.url = url;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Share to ExpertUS" },
      { name: "description", content: "Send a shared message to Parse message." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SharePage,
});

function SharePage() {
  const search = Route.useSearch();
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    stashShare(joinShared(search));
    if (user) navigate({ to: "/", replace: true });
  }, [search, user, navigate]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6 text-sm text-muted-foreground">
      Opening Parse message…
    </div>
  );
}

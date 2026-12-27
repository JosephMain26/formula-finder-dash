import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { HomePage } from "@/components/home/HomePage";
import { useJobOpener } from "@/components/JobOpener";

const JOB_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/")({
  // ?job=<id> opens that job (used when a notification is tapped).
  validateSearch: (s: Record<string, unknown>): { job?: string } => {
    const job = s["job"];
    return typeof job === "string" && JOB_ID.test(job) ? { job } : {};
  },
  component: Home,
  head: () => ({
    meta: [
      { title: "Home — Jobz Track" },
      { name: "description", content: "Today's jobs, key numbers and what needs attention, in one place." },
      { property: "og:title", content: "Home — Jobz Track" },
      { property: "og:description", content: "Today's jobs, key numbers and what needs attention, in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function Home() {
  const { job } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { openJob, dialog } = useJobOpener();

  useEffect(() => {
    if (!job) return;
    void openJob(job);
    void navigate({ to: "/", search: {}, replace: true });
  }, [job, openJob, navigate]);

  return (
    <>
      <HomePage />
      {dialog}
    </>
  );
}

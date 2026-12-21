import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/components/home/HomePage";

export const Route = createFileRoute("/jobs")({
  component: Jobs,
  head: () => ({
    meta: [
      { title: "Jobs — Jobz Track" },
      { name: "description", content: "Search, filter, sort and export every job." },
      { property: "og:title", content: "Jobs — Jobz Track" },
      { property: "og:description", content: "Search, filter, sort and export every job." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function Jobs() {
  return <HomePage jobsOnly />;
}

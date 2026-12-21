import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/components/home/HomePage";

export const Route = createFileRoute("/")({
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
  return <HomePage />;
}

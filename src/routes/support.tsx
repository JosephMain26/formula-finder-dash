import { createFileRoute, Link } from "@tanstack/react-router";
import { ContactLines, LegalPage, LegalSection } from "@/components/LegalPage";

export const Route = createFileRoute("/support")({
  head: () => ({
    meta: [
      { title: "Support | ExpertUS" },
      { name: "description", content: "Get help with the ExpertUS app: contact details and answers to common account questions." },
      { property: "og:title", content: "Support | ExpertUS" },
      { property: "og:description", content: "Get help with the ExpertUS app: contact details and answers to common account questions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SupportPage,
});

function SupportPage() {
  return (
    <LegalPage title="Support" dated={false}>
      <LegalSection title="Contact us">
        <p>Need help with ExpertUS? Reach our team here:</p>
        <ContactLines />
      </LegalSection>
      <LegalSection title="Common questions">
        <ul>
          <li><strong className="text-foreground">I can't sign in.</strong> Check the email address you were invited with, or ask your company admin to resend your invitation.</li>
          <li><strong className="text-foreground">I can't see a page.</strong> What you see depends on the role your company admin gave you. Ask them to change it.</li>
          <li><strong className="text-foreground">I want to delete my account.</strong> See <Link to="/delete-account" className="text-primary underline-offset-4 hover:underline">Delete account</Link>.</li>
        </ul>
      </LegalSection>
    </LegalPage>
  );
}

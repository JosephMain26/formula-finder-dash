import { createFileRoute, Link } from "@tanstack/react-router";
import { ContactLines, LegalPage, LegalSection } from "@/components/LegalPage";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Use | ExpertUS" },
      { name: "description", content: "The terms for using the ExpertUS app for jobs, scheduling, estimates, invoices and expenses." },
      { property: "og:title", content: "Terms of Use | ExpertUS" },
      { property: "og:description", content: "The terms for using the ExpertUS app for jobs, scheduling, estimates, invoices and expenses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <LegalSection title="Using ExpertUS">
        <p>
          ExpertUS is a business tool for managing service jobs, schedules, estimates, invoices, expenses and messages.
          By using it you agree to these terms. If you don't agree, don't use the app.
        </p>
      </LegalSection>
      <LegalSection title="Accounts">
        <ul>
          <li>Accounts are for people invited by a company that uses ExpertUS. Keep your password private and tell us if someone else has used your account.</li>
          <li>Your company admin decides what you can see and do, and can remove your access.</li>
          <li>You can delete your account at any time: see <Link to="/delete-account" className="text-primary underline-offset-4 hover:underline">Delete account</Link>.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Your content">
        <p>
          The jobs, client details, documents, photos and messages entered in ExpertUS belong to the company that entered
          them. You are responsible for having the right to enter that information, including your customers' contact
          details, and for the accuracy of estimates, invoices and reports you send.
        </p>
      </LegalSection>
      <LegalSection title="Text messages">
        <p>
          Only send text messages to people who expect to hear from your business about their service. Message and data
          rates may apply to the people you message.
        </p>
      </LegalSection>
      <LegalSection title="Acceptable use">
        <ul>
          <li>Don't use the app for anything unlawful or to send spam.</li>
          <li>Don't try to access other companies' data or interfere with the service.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Automatic reading of documents">
        <p>
          Some features read invoices, forms and messages automatically and suggest values. These suggestions can be
          wrong. Review them before you save or send anything.
        </p>
      </LegalSection>
      <LegalSection title="Availability and liability">
        <p>
          The app is provided as is. We work to keep it available and correct but don't promise it will be free of
          errors or interruptions. To the extent the law allows, we are not liable for indirect or consequential losses
          from using it.
        </p>
      </LegalSection>
      <LegalSection title="Changes">
        <p>We may update these terms. The date at the top shows the latest version. Continuing to use the app means you accept it.</p>
      </LegalSection>
      <LegalSection title="Contact">
        <ContactLines />
        <p>See also our <Link to="/privacy" className="text-primary underline-offset-4 hover:underline">Privacy Policy</Link>.</p>
      </LegalSection>
    </LegalPage>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { ContactLines, LegalPage, LegalSection } from "@/components/LegalPage";
import { DeleteAccountCard } from "@/components/DeleteAccountCard";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/delete-account")({
  head: () => ({
    meta: [
      { title: "Delete your account | ExpertUS" },
      { name: "description", content: "How to delete your ExpertUS account, what is removed and what the company keeps." },
      { property: "og:title", content: "Delete your account | ExpertUS" },
      { property: "og:description", content: "How to delete your ExpertUS account, what is removed and what the company keeps." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DeleteAccountPage,
});

function DeleteAccountPage() {
  const { user } = useAuth();
  return (
    <LegalPage title="Delete your account" dated={false}>
      <LegalSection title="Delete it yourself in the app">
        <ul>
          <li>Sign in to ExpertUS.</li>
          <li>On a phone or tablet, open <strong className="text-foreground">More</strong> and choose <strong className="text-foreground">Delete account</strong>. Admins also find it under Settings, in My Profile.</li>
          <li>Choose <strong className="text-foreground">Delete my account</strong>, type DELETE and confirm.</li>
        </ul>
        {user ? (
          <div className="pt-2 text-foreground"><DeleteAccountCard /></div>
        ) : (
          <p>
            <Link to="/auth" className="font-medium text-primary underline-offset-4 hover:underline">Sign in</Link> to delete your account now.
          </p>
        )}
      </LegalSection>
      <LegalSection title="Or ask us to delete it">
        <p>If you can't sign in, contact us from the phone number or email address on your account and we will delete it for you:</p>
        <ContactLines />
      </LegalSection>
      <LegalSection title="What is deleted">
        <ul>
          <li>Your sign-in (email and password, or the link to your Google account).</li>
          <li>Your profile: name, phone numbers, job title, time zone and picture.</li>
          <li>Your role, permissions and saved preferences.</li>
        </ul>
        <p>Deletion happens right away and cannot be undone.</p>
      </LegalSection>
      <LegalSection title="What the company keeps">
        <p>
          Business records belong to the company you worked with and stay with it: jobs, clients, estimates, invoices,
          expenses, messages and uploaded photos. Your account is no longer linked to them as their creator. A technician
          record with your name can remain on past jobs and reports; ask the company admin to remove it.
        </p>
      </LegalSection>
    </LegalPage>
  );
}

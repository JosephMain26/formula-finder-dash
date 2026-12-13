import { createFileRoute, Link } from "@tanstack/react-router";
import { ContactLines, LegalPage, LegalSection } from "@/components/LegalPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy | ExpertUS" },
      { name: "description", content: "What information the ExpertUS app collects, how it is used, who receives it and how to delete it." },
      { property: "og:title", content: "Privacy Policy | ExpertUS" },
      { property: "og:description", content: "What information the ExpertUS app collects, how it is used, who receives it and how to delete it." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

const link = "text-primary underline-offset-4 hover:underline";

function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <LegalSection title="Summary">
        <p>
          ExpertUS is a business tool for service companies. We collect the information needed to run it, we don't sell
          it, and we don't use it for advertising.
        </p>
      </LegalSection>

      <LegalSection title="Information we collect">
        <ul>
          <li><strong className="text-foreground">Account details:</strong> your email address and name, and, if you add them, your phone numbers, job title, time zone and profile picture.</li>
          <li><strong className="text-foreground">Business data you enter:</strong> jobs, schedules, clients and their contact details and addresses, estimates, invoices, signatures on approved estimates, expenses, supplier invoices, and tax forms (W-9) for technicians and partners.</li>
          <li><strong className="text-foreground">Photos and files you upload:</strong> job photos, photos of checks, supplier invoices and product photos.</li>
          <li><strong className="text-foreground">Phone numbers and messages:</strong> the numbers you text from the app and the content of those text messages.</li>
        </ul>
      </LegalSection>

      <LegalSection title="How we use it">
        <ul>
          <li>To sign you in and show you the pages your role allows.</li>
          <li>To run the features you use: scheduling, documents, reports, reminders, emails and text messages.</li>
          <li>To read uploaded invoices, forms and messages automatically and suggest values for you to review.</li>
          <li>To keep the service secure and fix problems.</li>
        </ul>
        <p>We do not sell personal information and we do not share it for advertising.</p>
      </LegalSection>

      <LegalSection title="Who receives it">
        <ul>
          <li><strong className="text-foreground">Your company:</strong> admins and managers of the company you work with can see the business data in their account.</li>
          <li><strong className="text-foreground">Lovable:</strong> hosts the app and stores its database, uploaded files and sign-in accounts, sends the app's emails, and passes documents and messages to AI models from Google and OpenAI for automatic reading.</li>
          <li><strong className="text-foreground">Google:</strong> if you choose "Continue with Google", Google confirms your identity to us. Estimates and invoices show a Google Maps view of the job address, so that address is sent to Google when the document is opened.</li>
          <li><strong className="text-foreground">Twilio:</strong> delivers text messages, and receives the phone numbers and message content.</li>
          <li><strong className="text-foreground">OpenStreetMap and the U.S. Census Bureau geocoder:</strong> receive job addresses to place them on the schedule map and to check addresses.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Storage on your device">
        <ul>
          <li>When you sign in, your session is saved in your browser's storage so you stay signed in. It is removed when you sign out.</li>
          <li>The app saves a few preferences in your browser, such as "Remember me" and choices you dismissed.</li>
          <li>Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.</li>
          <li>If you install the app, it keeps a copy of its own program files and an offline page on your device. It does not keep your business data there.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Visit statistics">
        <p>
          We use Lovable's visitor analytics. It uses no cookies, stores nothing on your device, doesn't keep IP
          addresses and doesn't identify you. Lovable collects this data for us.{" "}
          <a className={link} href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer">Lovable's privacy policy</a>{" "}
          explains how it handles it.
        </p>
        <p>
          It records the pages visited, where visitors came from, their country, browser, operating system and device
          type, how long they stay, how fast pages load, errors, and which buttons and links are clicked. Detailed data
          is kept for 90 days and daily summaries for a year.
        </p>
        <p>
          We record clicks for every visitor, unless your browser sends a Global Privacy Control signal. We count basic
          visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies
          and doesn't identify you.
        </p>
      </LegalSection>

      <LegalSection title="Camera and photos">
        <p>
          The app uses your camera or photo library only when you choose to add a photo, for example to scan a supplier
          invoice or add a product or job photo. Only the photos you pick are uploaded.
        </p>
      </LegalSection>

      <LegalSection title="Keeping and deleting data">
        <p>
          Business records are kept for as long as the company uses ExpertUS. You can delete your own account at any
          time: see <Link to="/delete-account" className={link}>Delete account</Link>. To have business records
          corrected or removed, ask the company you work with, or contact us.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>ExpertUS is for businesses and is not directed to children under 13.</p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>We will update this page when our practices change. The date at the top shows the latest version.</p>
      </LegalSection>

      <LegalSection title="Contact">
        <ContactLines />
      </LegalSection>
    </LegalPage>
  );
}

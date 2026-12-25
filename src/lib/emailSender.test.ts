import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { EMAIL_SENDER_NAME, withEmailSenderName } from "./emailSender";
import { queueAppEmail } from "./emailQueue.server";
import { EMAIL_LOGO_URL, withEmailLogo } from "./emailTemplates";

describe("outgoing email sender", () => {
  it("uses Jobz Track for existing sender names without changing addresses", () => {
    assert.equal(EMAIL_SENDER_NAME, "Jobz Track");
    for (const name of ["Automations", "Estimates", "Reports", "Reminders", "Alerts", "Price alerts", "Jobz Track"]) {
      assert.equal(withEmailSenderName(`${name} <notifications@noreply.jobztrack.com>`), "Jobz Track <notifications@noreply.jobztrack.com>");
    }
    assert.equal(withEmailSenderName("auth@example.com"), "Jobz Track <auth@example.com>");
  });

  it("queues app emails from Jobz Track at the notifications address and noreply domain", async () => {
    let queued: any;
    const admin = {
      from(table: string) {
        return {
          select() { return this; },
          eq() { return this; },
          async limit() { return { data: [] }; },
          async maybeSingle() { return { data: table === "email_unsubscribe_tokens" ? { token: "existing-token", used_at: null } : null }; },
        };
      },
      async rpc(name: string, args: any) {
        assert.equal(name, "enqueue_email");
        queued = args;
        return { error: null };
      },
    };
    assert.equal(await queueAppEmail(admin, {
      to: "client@example.com", subject: "Estimate", html: "<p>Review your estimate.</p>",
      label: "automation", idempotencyKey: "sender-test",
    }), true);
    assert.equal(queued.payload.from, "Jobz Track <notifications@noreply.jobztrack.com>");
    assert.equal(queued.payload.sender_domain, "noreply.jobztrack.com");
    assert.equal(queued.payload.subject, "Estimate");
    assert.equal(queued.payload.html, withEmailLogo("<p>Review your estimate.</p>"));
    assert.ok(queued.payload.html.includes(`src="${EMAIL_LOGO_URL}"`));
    assert.equal(queued.payload.text, "Review your estimate.");
  });
});
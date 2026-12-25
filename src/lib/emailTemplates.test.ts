import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  buildEmail, DEFAULT_EMAIL_TEMPLATES, docEmailVars, EMAIL_LOGO_URL, fillPlaceholders, renderEmailBody, resolveTemplate, templatesToStore, withEmailLogo,
} from "./emailTemplates";

const doc = {
  kind: "estimate", doc_number: "EST-7", client_name: "Dana", total: 1000, due_date: "2027-01-15",
  sender_name: "Hero Garage Door", sender_phone: "678-699-0568",
  deposit_enabled: true, deposit_type: "percent" as const, deposit_value: 50,
  deposit_paid: false, deposit_paid_at: null, deposit_payment_method: null, amount_paid: 0,
};

describe("email template placeholders", () => {
  it("fills every known placeholder and leaves unknown ones as typed", () => {
    const out = fillPlaceholders("Hi {client_name}, {doc_type} {doc_number} is {total} {nope}", {
      client_name: "Dana", doc_type: "Estimate", doc_number: "EST-7", total: "$1,000.00",
    });
    assert.equal(out, "Hi Dana, Estimate EST-7 is $1,000.00 {nope}");
  });

  it("turns a missing value into an empty string", () => {
    assert.equal(fillPlaceholders("Due {due_date}.", {}), "Due .");
  });

  it("builds values from the document, with the document's deposit numbers", () => {
    const v = docEmailVars(doc, "https://x.test/sign/abc");
    assert.equal(v.total, "$1,000.00");
    assert.equal(v.deposit_due, "$500.00");
    assert.equal(v.balance_due, "$500.00");
    assert.equal(v.due_date, "Jan 15, 2027");
    assert.equal(v.sender_company, "Hero Garage Door");
    assert.equal(v.my_company_phone, "678-699-0568");
    assert.equal(v.doc_type, "Estimate");
  });

  it("shows no deposit and the full balance when no deposit is requested", () => {
    const v = docEmailVars({ ...doc, deposit_enabled: false, client_name: null }, "");
    assert.equal(v.deposit_due, "$0.00");
    assert.equal(v.balance_due, "$1,000.00");
    assert.equal(v.client_name, "there");
  });
});

describe("email template rendering", () => {
  it("adds one centered light logo header to every built email without changing its body", () => {
    assert.equal(EMAIL_LOGO_URL, "https://platform.jobztrack.com/logo-horizontal.png");
    for (const key of ["estimate_client", "invoice_client", "estimate_approved_me"] as const) {
      const vars = docEmailVars(doc, "https://x.test/sign/abc");
      const { html } = buildEmail(null, key, vars);
      assert.equal((html.match(/data-jobz-email-logo=/g) || []).length, 1);
      assert.ok(html.includes(`src="${EMAIL_LOGO_URL}" width="180" alt="Jobz Track"`));
      assert.ok(html.includes('align="center"'));
      assert.ok(html.includes("padding:24px 20px;background:#ffffff"));
      assert.ok(html.includes("height:auto"));
      assert.equal(withEmailLogo(html), html);
      assert.ok(html.endsWith(renderEmailBody(DEFAULT_EMAIL_TEMPLATES[key].body, vars,
        key === "estimate_client" ? "Review & approve estimate" : key === "invoice_client" ? "View invoice" : "View estimate")));
    }
  });

  it("puts the shared header inside complete HTML emails and preserves all original content", () => {
    const original = '<!DOCTYPE html><html><head><title>Report</title></head><body style="color:#111827"><h1>Report</h1><p>Original text</p></body></html>';
    const html = withEmailLogo(original);
    const header = withEmailLogo("");
    assert.equal(html, original.replace('<body style="color:#111827">', '<body style="color:#111827">' + header));
    assert.equal(withEmailLogo(html), html);
  });

  it("uses the built-in text when a template is empty", () => {
    assert.deepEqual(resolveTemplate({ estimate_client: { subject: "  ", body: "" } }, "estimate_client"), DEFAULT_EMAIL_TEMPLATES.estimate_client);
    const { subject, html } = buildEmail(null, "estimate_client", docEmailVars(doc, "https://x.test/sign/abc"));
    assert.equal(subject, "Estimate EST-7 for your approval");
    assert.ok(html.includes("Your estimate EST-7 for $1,000.00 is ready."));
    assert.ok(html.includes('href="https://x.test/sign/abc"'));
    assert.ok(html.includes("Review &amp; approve estimate"));
  });

  it("uses a custom template and keeps line breaks", () => {
    const { subject, html } = buildEmail(
      { invoice_client: { subject: "{sender_company}: {doc_type} {doc_number}", body: "Line one\nLine two\n\nBalance {balance_due}" } },
      "invoice_client",
      docEmailVars({ ...doc, kind: "invoice" }, ""),
    );
    assert.equal(subject, "Hero Garage Door: Invoice EST-7");
    assert.ok(html.includes("Line one<br>Line two"));
    assert.ok(html.includes("Balance $500.00"));
  });

  it("escapes typed text and filled values", () => {
    const html = renderEmailBody("<b>Hi</b> {client_name}", { client_name: "<script>x</script>" });
    assert.ok(!html.includes("<script>"));
    assert.ok(html.includes("&lt;b&gt;Hi&lt;/b&gt; &lt;script&gt;"));
  });

  it("drops a link that is not a web address", () => {
    const html = renderEmailBody("See {link}\n\n{link}", { link: "javascript:alert(1)" });
    assert.ok(!html.includes("javascript:"));
  });

  it("stores unchanged default text as empty", () => {
    const stored = templatesToStore({ ...DEFAULT_EMAIL_TEMPLATES, invoice_client: { subject: "Custom", body: DEFAULT_EMAIL_TEMPLATES.invoice_client.body } });
    assert.deepEqual(stored.estimate_client, { subject: "", body: "" });
    assert.deepEqual(stored.invoice_client, { subject: "Custom", body: "" });
  });
});

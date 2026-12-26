import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  buildEmail, DEFAULT_EMAIL_TEMPLATES, docEmailVars, EMAIL_LOGO_URL, buildEmailText, EMAIL_TEMPLATE_INFO, fillPlaceholders, placeholdersFor, renderEmailBody, resolveTemplate, templatesToStore, textToEmailHtml, withEmailLogo,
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
    for (const key of ["estimate_client", "invoice_client", "estimate_approved_client", "estimate_approved_me"] as const) {
      const vars = docEmailVars(doc, "https://x.test/sign/abc");
      const { html } = buildEmail(null, key, vars);
      assert.equal((html.match(/data-jobz-email-logo=/g) || []).length, 1);
      assert.ok(html.includes(`src="${EMAIL_LOGO_URL}" width="180" alt="Jobz Track"`));
      assert.ok(html.includes('align="center"'));
      assert.ok(html.includes("padding:24px 20px;background:#ffffff"));
      assert.ok(html.includes("height:auto"));
      assert.equal(withEmailLogo(html), html);
      assert.ok(html.endsWith(renderEmailBody(DEFAULT_EMAIL_TEMPLATES[key].body, vars,
        EMAIL_TEMPLATE_INFO[key].linkLabel)));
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

describe("purpose and the review step", () => {
  const link = "https://x.test/sign/abc";
  const vars = docEmailVars(doc, link);

  it("offers {purpose} only on the emails that send a document to the client", () => {
    assert.ok(placeholdersFor("estimate_client").includes("purpose"));
    assert.ok(placeholdersFor("invoice_client").includes("purpose"));
    assert.ok(!placeholdersFor("estimate_approved_client").includes("purpose"));
    assert.ok(!placeholdersFor("estimate_approved_me").includes("purpose"));
  });

  it("fills the purpose into the default estimate email as plain text with the link address", () => {
    const { subject, text } = buildEmailText(null, "estimate_client", { ...vars, purpose: "replacing the broken torsion spring" });
    assert.equal(subject, "Estimate EST-7 for your approval");
    assert.equal(text, "Hi Dana,\n\nYour estimate EST-7 for $1,000.00 is ready.\nThis estimate is for replacing the broken torsion spring.\n\n" + link);
  });

  it("leaves the purpose line out when no purpose is given", () => {
    const { text } = buildEmailText(null, "estimate_client", vars);
    assert.equal(text, "Hi Dana,\n\nYour estimate EST-7 for $1,000.00 is ready.\n\n" + link);
    assert.ok(!buildEmail(null, "estimate_client", vars).html.includes("This estimate is for"));
  });

  it("sends the reviewed text as the same HTML the template would produce, button and logo included", () => {
    for (const key of ["estimate_client", "invoice_client"] as const) {
      const v = { ...vars, purpose: "a new opener" };
      const { text } = buildEmailText(null, key, v);
      assert.equal(textToEmailHtml(text, link, EMAIL_TEMPLATE_INFO[key].linkLabel), buildEmail(null, key, v).html);
    }
  });

  it("escapes hand-edited text and fills nothing into it", () => {
    const html = textToEmailHtml("<b>Hi</b> {total}\n\nSee " + link + " today", link, "Open");
    assert.ok(html.includes("&lt;b&gt;Hi&lt;/b&gt; {total}"));
    assert.ok(html.includes(`See <a href="${link}"`));
    assert.ok(!html.includes("<b>"));
  });
});

describe("client thank-you after approval", () => {
  it("thanks the client with the estimate number, total and a button to the signed estimate", () => {
    const { subject, html } = buildEmail(null, "estimate_approved_client", docEmailVars(doc, "https://x.test/sign/abc"));
    assert.equal(subject, "Thank you — estimate EST-7 approved");
    assert.ok(html.includes("Thank you for approving estimate EST-7 for $1,000.00."));
    assert.ok(html.includes("Next steps"));
    assert.ok(html.includes('href="https://x.test/sign/abc"'));
    assert.ok(html.includes("View your approved estimate"));
    assert.equal(EMAIL_TEMPLATE_INFO.estimate_approved_client.side, "client");
  });
});

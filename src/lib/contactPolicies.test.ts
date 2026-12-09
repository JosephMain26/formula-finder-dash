import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const migration = readFileSync(
  new URL("../../drizzle/migrations/0012_restrict_six_selected_contact_catalog_policies.sql", import.meta.url),
  "utf8",
);
const staff = "(select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'manager'))";
const technicians = `${staff} OR (select public.has_role((select auth.uid()), 'tech'))`;

function policy(name: string, table: string, conditions: string) {
  assert.ok(migration.includes(`ALTER POLICY "${name}" ON public.${table} TO authenticated ${conditions};`));
}

describe("selected contact and catalog access policies", () => {
  it("restricts vendor reads and writes to administrators and managers", () => {
    policy("Authenticated can view vendors", "vendors", `USING (${staff})`);
    policy("Authenticated can insert vendors", "vendors", `WITH CHECK (${staff})`);
    policy("Authenticated can update vendors", "vendors", `USING (${staff}) WITH CHECK (${staff})`);
  });
  it("restricts company creation and permits explicit technician-role reads", () => {
    policy("Public view companies", "companies", `USING (${technicians})`);
    policy("Authenticated create companies", "companies", `WITH CHECK (${staff})`);
  });
  it("restricts installer creation and permits explicit technician-role reads", () => {
    policy("Public view installers", "installers", `USING (${technicians})`);
    policy("Authenticated create installers", "installers", `WITH CHECK (${staff})`);
  });
  it("limits technician reads to their linked profile or privileged staff", () => {
    policy("Public view technicians", "technicians", `USING (user_id = (select auth.uid()) OR ${staff})`);
    policy("Authenticated create technicians", "technicians", `WITH CHECK (${staff})`);
  });
  it("requires explicit staff roles to read pickup centers", () => {
    policy("Auth view door_centers", "door_centers", `USING (${technicians})`);
  });
  it("restricts job-type writes while retaining explicit technician-role reads", () => {
    policy("Public view job_types", "job_types", `USING (${technicians})`);
    policy("Authenticated create job_types", "job_types", `WITH CHECK (${staff})`);
    policy("Authenticated update job_types", "job_types", `USING (${staff}) WITH CHECK (${staff})`);
  });
});
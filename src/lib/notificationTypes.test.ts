import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  controllableKinds, isHttpsEndpoint, mayReceive, notificationUrl, receiveScope, roleAllows, sanitizeRoleControls,
  NOTIFICATION_KINDS, type RoleControls,
} from "./notificationTypes";

const allOn = (role: string): RoleControls => ({ [role]: Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, true])) });

describe("who may receive a notification", () => {
  it("lets admins receive every type, whatever the role switches say", () => {
    const controls: RoleControls = { admin: { price_change: false } };
    for (const k of NOTIFICATION_KINDS) assert.equal(receiveScope(["admin"], k, controls), "all");
  });

  it("gives managers every type by default and lets an admin switch one off", () => {
    assert.deepEqual(controllableKinds(["manager"], {}), [...NOTIFICATION_KINDS]);
    assert.equal(roleAllows("manager", "price_change", { manager: { price_change: false } }), false);
  });

  it("gives other roles nothing by default", () => {
    assert.deepEqual(controllableKinds(["tech"], {}), []);
    assert.deepEqual(controllableKinds([], {}), []);
  });

  it("never allows cost, message or billing types for other roles, even when switched on", () => {
    assert.deepEqual(controllableKinds(["tech"], allOn("tech")), ["quote_followup", "automation_alert", "job_reminder"]);
    assert.deepEqual(controllableKinds(["dispatcher"], allOn("dispatcher")), ["quote_followup", "automation_alert", "job_reminder"]);
  });

  it("limits other roles to jobs assigned to them", () => {
    const base = { roles: ["tech"], kind: "job_reminder" as const, controls: allOn("tech") };
    assert.equal(mayReceive({ ...base, ownsJob: true }), true);
    assert.equal(mayReceive({ ...base, ownsJob: false }), false);
    assert.equal(mayReceive({ roles: ["manager"], kind: "job_reminder", controls: {}, ownsJob: false }), true);
  });

  it("respects the personal switch, which is on by default", () => {
    const base = { roles: ["admin"], kind: "estimate_approved" as const, controls: {}, ownsJob: false };
    assert.equal(mayReceive(base), true);
    assert.equal(mayReceive({ ...base, prefs: { estimate_approved: false } }), false);
  });

  it("gives a person with several roles the union, keeping the own-jobs limit for the part a non-manager role grants", () => {
    const controls: RoleControls = { manager: { job_reminder: false }, tech: { job_reminder: true } };
    assert.equal(receiveScope(["manager", "tech"], "job_reminder", controls), "own");
    assert.equal(receiveScope(["manager", "tech"], "price_change", controls), "all");
    assert.equal(receiveScope(["user", "tech"], "price_change", allOn("tech")), "none");
  });

  it("drops an admin entry and unknown values from stored role switches", () => {
    assert.deepEqual(sanitizeRoleControls({ admin: { job_reminder: false }, tech: { job_reminder: true, other: true, quote_followup: "yes" } }), {
      tech: { job_reminder: true },
    });
  });
});

describe("notification links and endpoints", () => {
  it("opens the job, the messages page or expenses", () => {
    assert.equal(notificationUrl("job_reminder", "abc"), "/?job=abc");
    assert.equal(notificationUrl("automation_alert", null), "/");
    assert.equal(notificationUrl("incoming_message", "abc"), "/dispatch");
    assert.equal(notificationUrl("price_change"), "/expenses");
  });

  it("accepts only https endpoints", () => {
    assert.equal(isHttpsEndpoint("https://fcm.googleapis.com/fcm/send/abc"), true);
    assert.equal(isHttpsEndpoint("http://fcm.googleapis.com/fcm/send/abc"), false);
    assert.equal(isHttpsEndpoint("not a url"), false);
  });
});

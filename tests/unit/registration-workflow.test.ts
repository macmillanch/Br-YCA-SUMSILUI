import { describe, expect, it } from "vitest";

import {
  WORKFLOW_ACTION_ROLES,
  canPerformWorkflowAction,
  type WorkflowAction,
} from "@/lib/registration-workflow";
import { ROLES, ROLE_LABEL } from "@/lib/types";
import { ROLE_SCHEMA } from "@/lib/validation/users";

const OFFICE_ONLY: WorkflowAction[] = [
  "phone_verify",
  "arrival_review",
  "edit",
  "correct_count",
];

describe("desk workflow permission matrix", () => {
  it("gives the receptionist check-in and reporting, never approval or recounting", () => {
    expect(canPerformWorkflowAction("receptionist", "search")).toBe(true);
    expect(canPerformWorkflowAction("receptionist", "arrival_verify")).toBe(true);
    expect(canPerformWorkflowAction("receptionist", "report_correction")).toBe(true);
    expect(canPerformWorkflowAction("receptionist", "qr_retrieve")).toBe(true);
    expect(canPerformWorkflowAction("receptionist", "qr_regenerate")).toBe(true);
    for (const action of [...OFFICE_ONLY, "set_status"] as WorkflowAction[]) {
      expect(canPerformWorkflowAction("receptionist", action), action).toBe(false);
    }
  });

  it("gives the registration office the office work, not the report-only path", () => {
    for (const action of [
      ...OFFICE_ONLY,
      "set_status",
      "arrival_verify",
      "qr_retrieve",
      "qr_regenerate",
      "search",
    ] as WorkflowAction[]) {
      expect(canPerformWorkflowAction("registration_office", action), action).toBe(true);
    }
    expect(canPerformWorkflowAction("registration_office", "report_correction")).toBe(false);
  });

  it("keeps editor/treasurer on status and read-only desk actions", () => {
    for (const role of ["editor", "treasurer"] as const) {
      expect(canPerformWorkflowAction(role, "set_status")).toBe(true);
      expect(canPerformWorkflowAction(role, "view_detail")).toBe(true);
      expect(canPerformWorkflowAction(role, "phone_verify")).toBe(false);
      expect(canPerformWorkflowAction(role, "correct_count")).toBe(false);
      expect(canPerformWorkflowAction(role, "arrival_verify")).toBe(false);
    }
  });

  it("lets a super-admin do everything, and food staff nothing at the desk", () => {
    for (const action of Object.keys(WORKFLOW_ACTION_ROLES) as WorkflowAction[]) {
      expect(canPerformWorkflowAction("super_admin", action), action).toBe(true);
      expect(canPerformWorkflowAction("food_staff", action), action).toBe(false);
    }
  });

  it("names every role and accepts it in the user schema, with no drift", () => {
    expect(ROLES).toContain("receptionist");
    expect(ROLES).toContain("registration_office");
    for (const role of ROLES) {
      expect(ROLE_LABEL[role]).toBeTruthy();
      expect(ROLE_SCHEMA.options).toContain(role);
    }
    expect(ROLE_SCHEMA.options).toHaveLength(ROLES.length);
  });
});

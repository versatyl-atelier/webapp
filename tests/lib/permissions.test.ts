import { describe, it, expect } from "vitest";

import { ProjectStage, Role } from "@/generated/prisma/enums";
import {
  canAccessEmployee,
  employeeAccessWhere,
  hasRole,
  parseRole,
  projectAccessWhere,
  toAppSession,
} from "@/lib/permissions";

describe("parseRole", () => {
  it("accepts known roles", () => {
    expect(parseRole("employee")).toBe(Role.employee);
    expect(parseRole("manager")).toBe(Role.manager);
  });

  it("rejects unknown, comma-separated and empty values", () => {
    expect(parseRole("admin")).toBeUndefined();
    expect(parseRole("employee,manager")).toBeUndefined();
    expect(parseRole("")).toBeUndefined();
    expect(parseRole(null)).toBeUndefined();
    expect(parseRole(undefined)).toBeUndefined();
  });
});

describe("hasRole", () => {
  it("lets a manager do anything an employee can", () => {
    expect(hasRole(Role.manager, Role.employee)).toBe(true);
    expect(hasRole(Role.manager, Role.manager)).toBe(true);
    expect(hasRole(Role.employee, Role.employee)).toBe(true);
  });

  it("keeps employees out of manager-only actions", () => {
    expect(hasRole(Role.employee, Role.manager)).toBe(false);
  });
});

describe("canAccessEmployee", () => {
  it("lets a manager access any employee, linked or not", () => {
    const manager = { role: Role.manager, employeeId: null };

    expect(canAccessEmployee(manager, 1)).toBe(true);
    expect(canAccessEmployee(manager, null)).toBe(true);
  });

  it("lets an employee access only their own employee", () => {
    const employee = { role: Role.employee, employeeId: 7 };

    expect(canAccessEmployee(employee, 7)).toBe(true);
    expect(canAccessEmployee(employee, 8)).toBe(false);
    expect(canAccessEmployee(employee, null)).toBe(false);
  });

  it("gives an employee with no linked employee access to nothing", () => {
    const unlinked = { role: Role.employee, employeeId: null };

    expect(canAccessEmployee(unlinked, 1)).toBe(false);
    expect(canAccessEmployee(unlinked, null)).toBe(false);
  });

  it("does not let NaN match an unlinked employee", () => {
    const employee = { role: Role.employee, employeeId: 7 };

    expect(canAccessEmployee(employee, Number.NaN)).toBe(false);
  });
});

describe("toAppSession", () => {
  it("maps a better-auth user to an app session", () => {
    expect(
      toAppSession({
        id: "u1",
        name: "User One",
        role: "employee",
        employeeId: 3,
        mustChangePassword: true,
      }),
    ).toEqual({
      userId: "u1",
      name: "User One",
      role: Role.employee,
      employeeId: 3,
      mustChangePassword: true,
    });
  });

  it("defaults missing optional fields", () => {
    expect(
      toAppSession({ id: "u2", name: "User Two", role: "manager" }),
    ).toEqual({
      userId: "u2",
      name: "User Two",
      role: Role.manager,
      employeeId: null,
      mustChangePassword: false,
    });
  });

  it("returns null when the role is missing or unknown", () => {
    expect(
      toAppSession({ id: "u3", name: "User Three", role: null }),
    ).toBeNull();
    expect(
      toAppSession({ id: "u4", name: "User Four", role: "admin" }),
    ).toBeNull();
  });
});

describe("atelier role", () => {
  it("is parsed as a known role", () => {
    expect(parseRole("atelier")).toBe(Role.atelier);
  });

  it("passes atelier-level actions but not employee or manager ones", () => {
    expect(hasRole(Role.atelier, Role.atelier)).toBe(true);
    expect(hasRole(Role.atelier, Role.employee)).toBe(false);
    expect(hasRole(Role.atelier, Role.manager)).toBe(false);
  });

  it("lets employees and managers do what the atelier can", () => {
    expect(hasRole(Role.employee, Role.atelier)).toBe(true);
    expect(hasRole(Role.manager, Role.atelier)).toBe(true);
  });

  it("can access any employee without being linked to one", () => {
    const atelier = { role: Role.atelier, employeeId: null };

    expect(canAccessEmployee(atelier, 1)).toBe(true);
    expect(canAccessEmployee(atelier, 42)).toBe(true);
  });
});

describe("projectAccessWhere", () => {
  it("allows every project, some stages or nothing", () => {
    expect(projectAccessWhere({ isAll: true })).toEqual({});
    expect(
      projectAccessWhere({ isAll: false, stages: [ProjectStage.production] }),
    ).toEqual({ stage: { in: [ProjectStage.production] } });
    expect(projectAccessWhere(null)).toBeNull();
  });
});

describe("employeeAccessWhere", () => {
  it("allows every employee, oneself or nothing", () => {
    expect(
      employeeAccessWhere({ role: Role.manager, employeeId: null }),
    ).toEqual({});
    expect(
      employeeAccessWhere({ role: Role.atelier, employeeId: null }),
    ).toEqual({});
    expect(employeeAccessWhere({ role: Role.employee, employeeId: 7 })).toEqual(
      {
        id: 7,
      },
    );
    expect(
      employeeAccessWhere({ role: Role.employee, employeeId: null }),
    ).toBeNull();
  });
});

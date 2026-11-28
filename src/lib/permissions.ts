import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/admin/access";
import { Schema } from "effect";

import { ALL_EMPLOYEES_ACCESS_ROLES, ROLE_RANK } from "@/constants/auth";
import { Role, type ProjectStage } from "@/generated/prisma/enums";
import type {
  EmployeeWhereInput,
  ProjectWhereInput,
} from "@/generated/prisma/models";
import type { AppSession } from "@/schemas/auth.schemas";

export type ProjectAccess =
  { isAll: true } | { isAll: false; stages: readonly ProjectStage[] };

export function projectAccessWhere(
  access: ProjectAccess | null,
): ProjectWhereInput | null {
  if (!access) {
    return null;
  }
  return access.isAll ? {} : { stage: { in: [...access.stages] } };
}

export const ac = createAccessControl(defaultStatements);

export const roles = {
  [Role.employee]: ac.newRole({ user: [], session: [] }),
  [Role.manager]: ac.newRole({
    user: ["create", "list", "get", "set-role", "set-password"],
    session: [],
  }),
  [Role.atelier]: ac.newRole({ user: [], session: [] }),
};

const decodeRole = Schema.decodeUnknownOption(Schema.Enums(Role));

export function parseRole(value: unknown): Role | undefined {
  const role = decodeRole(value);
  return role._tag === "Some" ? role.value : undefined;
}

export function hasRole(actual: Role, required: Role): boolean {
  return ROLE_RANK[actual] >= ROLE_RANK[required];
}

export function hasAnyRole(actual: Role, required: readonly Role[]): boolean {
  return required.some((role) => hasRole(actual, role));
}

export function canAccessEmployee(
  session: Pick<AppSession, "role" | "employeeId">,
  employeeId: number | null,
): boolean {
  if (ALL_EMPLOYEES_ACCESS_ROLES.includes(session.role)) {
    return true;
  }
  return employeeId !== null && session.employeeId === employeeId;
}

export function employeeAccessWhere(
  session: Pick<AppSession, "role" | "employeeId">,
): EmployeeWhereInput | null {
  if (ALL_EMPLOYEES_ACCESS_ROLES.includes(session.role)) {
    return {};
  }
  return session.employeeId === null ? null : { id: session.employeeId };
}

type SessionUser = {
  id: string;
  name: string;
  role?: string | null;
  employeeId?: number | null;
  mustChangePassword?: boolean | null;
};

export function toAppSession(user: SessionUser): AppSession | null {
  const role = parseRole(user.role);
  if (!role) {
    return null;
  }
  return {
    userId: user.id,
    name: user.name,
    role,
    employeeId: user.employeeId ?? null,
    mustChangePassword: user.mustChangePassword ?? false,
  };
}

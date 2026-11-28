import { ACCOUNT_PARAM } from "@/constants/accounts";
import {
  CHANGE_PASSWORD_PATH,
  EMAIL_PARAM,
  LOGIN_PATH,
  MANAGER_PATH,
  PROTECTED_PATH_PREFIXES,
  REDIRECT_TO_PARAM,
} from "@/constants/auth";
import { CALENDAR_WEEK_PARAM } from "@/constants/calendar";
import { PUNCH_TASKS_PATH, SUBTASK_PARAM, TASK_PARAM } from "@/constants/punch";
import {
  SEARCH_API_PATH,
  SEARCH_ARCHIVED_PARAM,
  SEARCH_GROUP_PARAM,
  SEARCH_QUERY_PARAM,
  SEARCH_SCOPE_PARAM,
} from "@/constants/search";
import {
  EMPLOYEE_TOOLS,
  HOME_PATH,
  MANAGER_TOOL,
  SEARCH_PATH,
  type Tool,
} from "@/constants/tools";
import type { SearchKind } from "@/generated/prisma/enums";

import type { DateKey } from "@/lib/calendar";
import type { SearchGroupKey } from "@/schemas/search.schemas";

function withRedirectTo(path: string, redirectTo?: string): string {
  if (!redirectTo) {
    return path;
  }
  const params = new URLSearchParams({ [REDIRECT_TO_PARAM]: redirectTo });
  return `${path}?${params.toString()}`;
}

export function loginPath(redirectTo?: string, email?: string): string {
  const path = withRedirectTo(LOGIN_PATH, redirectTo);
  if (!email) {
    return path;
  }
  const separator = redirectTo ? "&" : "?";
  return `${path}${separator}${new URLSearchParams({ [EMAIL_PARAM]: email }).toString()}`;
}

export function employeePath(employeeId: number): string {
  return `/punch/employe/${employeeId}`;
}

export function employeeWeekPath(
  employeeId: number,
  weekStart: DateKey,
): string {
  const params = new URLSearchParams({ [CALENDAR_WEEK_PARAM]: weekStart });
  return `${employeePath(employeeId)}?${params.toString()}`;
}

export function projectPath(projectId: string): string {
  return `/projets/${projectId}`;
}

function withParam(path: string, param: string, value: string | number) {
  return `${path}?${new URLSearchParams({ [param]: String(value) }).toString()}`;
}

export function accountPath(userId: string): string {
  return withParam(MANAGER_PATH, ACCOUNT_PARAM, userId);
}

export function taskPath(taskId: number): string {
  return withParam(PUNCH_TASKS_PATH, TASK_PARAM, taskId);
}

export function subtaskPath(subtaskId: string): string {
  return withParam(PUNCH_TASKS_PATH, SUBTASK_PARAM, subtaskId);
}

export type PageSearchParams = {
  [key: string]: string | string[] | undefined;
};

export function firstParam(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function withSearchParams(
  path: string,
  query: string,
  scope?: SearchKind,
  group?: SearchGroupKey,
): string {
  const params = new URLSearchParams();
  if (query) {
    params.set(SEARCH_QUERY_PARAM, query);
  }
  if (scope) {
    params.set(SEARCH_SCOPE_PARAM, scope);
  }
  if (group) {
    params.set(SEARCH_GROUP_PARAM, group.kind);
    params.set(SEARCH_ARCHIVED_PARAM, String(group.isArchived));
  }
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

export function searchPath(query: string, scope?: SearchKind): string {
  return withSearchParams(SEARCH_PATH, query, scope);
}

export function searchApiPath(
  query: string,
  scope?: SearchKind,
  group?: SearchGroupKey,
): string {
  return withSearchParams(SEARCH_API_PATH, query, scope, group);
}

export function changePasswordPath(redirectTo?: string): string {
  return withRedirectTo(CHANGE_PASSWORD_PATH, redirectTo);
}

export function isWithinPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isProtectedPath(pathname: string): boolean {
  return (
    pathname === HOME_PATH ||
    PROTECTED_PATH_PREFIXES.some((prefix) => isWithinPath(pathname, prefix))
  );
}

const ALL_TOOLS = [...EMPLOYEE_TOOLS, MANAGER_TOOL];

export function isToolPath(pathname: string): boolean {
  return ALL_TOOLS.some(({ href }) => isWithinPath(pathname, href));
}

export function activeSectionHref(
  tools: readonly Tool[],
  pathname: string,
): string | undefined {
  return tools
    .filter(({ href }) => isWithinPath(pathname, href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export function activeToolHref(pathname: string): string | undefined {
  return activeSectionHref(ALL_TOOLS, pathname);
}

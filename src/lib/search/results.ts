import { ROLE_LABELS } from "@/constants/auth";
import { DONE_PROJECT_STAGE, PROJECT_STAGE_LABELS } from "@/constants/projects";
import {
  SEARCH_ARCHIVED_LABEL,
  SEARCH_DELETED_LABEL,
  SEARCH_OPEN_ACTION,
  SEARCH_STATE,
  SEARCH_SUBTITLE_SEPARATOR,
} from "@/constants/search";
import { SearchKind, type ProjectStage } from "@/generated/prisma/enums";
import {
  accountPath,
  employeePath,
  projectPath,
  subtaskPath,
  taskPath,
} from "@/lib/paths";
import { parseRole } from "@/lib/permissions";
import { matchQuality, searchScore } from "@/lib/search/ranking";
import type {
  SearchCandidate,
  SearchQuery,
  SearchResult,
} from "@/schemas/search.schemas";

export type SearchableProjectRow = {
  id: string;
  name: string;
  stage: ProjectStage | null;
  color: string;
  address: string;
  isDeleted: boolean;
};

export type SearchableEmployeeRow = {
  id: number;
  name: string;
  color: string;
  isDeleted: boolean;
  statut: { description: string } | null;
};

export type SearchableAccountRow = {
  id: string;
  name: string;
  email: string;
  role: string | null;
  banned: boolean | null;
};

export type SearchableTaskRow = {
  id: number;
  name: string;
  color: string;
  isDeleted: boolean;
};

export type SearchableSubtaskRow = {
  id: string;
  name: string;
  isDeleted: boolean;
};

const stateBadge = (isInState: boolean, label: string) =>
  isInState ? [label] : [];

type EntityResult = {
  kind: SearchKind;
  id: string;
  title: string;
  href: string;
  subtitleParts?: readonly (string | null | undefined)[];
  color?: string;
  isArchived?: boolean;
  isDone?: boolean;
  badges?: readonly string[];
};

function entityResult(
  {
    kind,
    id,
    title,
    href,
    subtitleParts = [],
    color,
    isArchived = false,
    isDone = false,
    badges = [],
  }: EntityResult,
  candidate: SearchCandidate,
  query: SearchQuery,
): SearchResult {
  const subtitle = subtitleParts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(SEARCH_SUBTITLE_SEPARATOR);
  return {
    kind,
    id,
    title,
    ...(subtitle ? { subtitle } : {}),
    href,
    ...(color ? { color } : {}),
    ...(badges.length ? { badges } : {}),
    score: searchScore({
      quality: matchQuality(title, query, candidate),
      textRank: candidate.rank,
      kind,
      isArchived,
      isDone,
    }),
    group: kind,
    ...(isArchived ? { state: SEARCH_STATE.archived } : {}),
    actions: [{ ...SEARCH_OPEN_ACTION, href }],
  };
}

export function projectResult(
  project: SearchableProjectRow,
  candidate: SearchCandidate,
  query: SearchQuery,
): SearchResult {
  const isDone = project.stage === DONE_PROJECT_STAGE;
  return entityResult(
    {
      kind: SearchKind.projet,
      id: project.id,
      title: project.name,
      href: projectPath(project.id),
      subtitleParts: [
        project.stage && !isDone ? PROJECT_STAGE_LABELS[project.stage] : null,
        project.address,
      ],
      color: project.color,
      isArchived: project.isDeleted,
      isDone,
      badges: [
        ...stateBadge(project.isDeleted, SEARCH_ARCHIVED_LABEL),
        ...stateBadge(isDone, PROJECT_STAGE_LABELS[DONE_PROJECT_STAGE]),
      ],
    },
    candidate,
    query,
  );
}

export function employeeResult(
  employee: SearchableEmployeeRow,
  candidate: SearchCandidate,
  query: SearchQuery,
): SearchResult {
  return entityResult(
    {
      kind: SearchKind.employe,
      id: String(employee.id),
      title: employee.name,
      href: employeePath(employee.id),
      subtitleParts: [employee.statut?.description],
      color: employee.color,
      isArchived: employee.isDeleted,
      badges: stateBadge(employee.isDeleted, SEARCH_ARCHIVED_LABEL),
    },
    candidate,
    query,
  );
}

export function accountResult(
  account: SearchableAccountRow,
  candidate: SearchCandidate,
  query: SearchQuery,
): SearchResult {
  const role = parseRole(account.role);
  return entityResult(
    {
      kind: SearchKind.compte,
      id: account.id,
      title: account.name,
      href: accountPath(account.id),
      subtitleParts: [account.email, role ? ROLE_LABELS[role] : null],
      isArchived: account.banned === true,
      badges: stateBadge(account.banned === true, SEARCH_ARCHIVED_LABEL),
    },
    candidate,
    query,
  );
}

export function taskResult(
  task: SearchableTaskRow,
  candidate: SearchCandidate,
  query: SearchQuery,
): SearchResult {
  return entityResult(
    {
      kind: SearchKind.tache,
      id: String(task.id),
      title: task.name,
      href: taskPath(task.id),
      color: task.color,
      isArchived: task.isDeleted,
      badges: stateBadge(task.isDeleted, SEARCH_DELETED_LABEL),
    },
    candidate,
    query,
  );
}

export function subtaskResult(
  subtask: SearchableSubtaskRow,
  candidate: SearchCandidate,
  query: SearchQuery,
): SearchResult {
  return entityResult(
    {
      kind: SearchKind.sousTache,
      id: subtask.id,
      title: subtask.name,
      href: subtaskPath(subtask.id),
      isArchived: subtask.isDeleted,
      badges: stateBadge(subtask.isDeleted, SEARCH_DELETED_LABEL),
    },
    candidate,
    query,
  );
}

import { notFound } from "next/navigation";
import type { PropsWithChildren } from "react";

import { getEmployeesWithoutAccount } from "@/actions/employees";
import { CreateAccountForm } from "@/components/CreateAccountForm";
import { JobineForm } from "@/components/JobineForm";
import { Modal } from "@/components/Modal";
import { NewProjectForm } from "@/components/NewProjectButton";
import { SubtaskForm } from "@/components/SubtaskForm";
import { TaskForm } from "@/components/TaskForm";
import { DialogTitle } from "@/components/ui/dialog";
import { NEW_ACCOUNT_LABEL, NEW_ACCOUNT_PATH } from "@/constants/accounts";
import { MANAGER_PATH } from "@/constants/auth";
import { NEW_JOBINE_LABEL } from "@/constants/jobines";
import { NEW_PROJECT_LABEL, NEW_PROJECT_PATH } from "@/constants/projects";
import {
  NEW_JOBINE_PATH,
  NEW_SUBTASK_PATH,
  NEW_TASK_PATH,
  PUNCH_JOBINES_PATH,
  PUNCH_TASKS_PATH,
} from "@/constants/punch";
import { NEW_SUBTASK_LABEL, NEW_TASK_LABEL } from "@/constants/tasks";
import { Role } from "@/generated/prisma/enums";
import { hasRole } from "@/lib/permissions";
import { requireActiveSession } from "@/lib/session";

type CreateViewProps = { isModal?: boolean };

async function requireRole(path: string, role: Role) {
  const session = await requireActiveSession(path);
  if (!hasRole(session.role, role)) {
    notFound();
  }
}

function CreateView({
  title,
  path,
  isModal = false,
  children,
}: PropsWithChildren<CreateViewProps & { title: string; path: string }>) {
  if (isModal) {
    return (
      <Modal path={path} className="max-h-[90svh] sm:max-w-md">
        <DialogTitle className="text-lg">{title}</DialogTitle>
        {children}
      </Modal>
    );
  }
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 pt-4 pb-12">
      <h1 className="text-lg font-semibold">{title}</h1>
      {children}
    </main>
  );
}

export async function NewProjectView({ isModal }: CreateViewProps) {
  await requireRole(NEW_PROJECT_PATH, Role.employee);
  return (
    <CreateView
      title={NEW_PROJECT_LABEL}
      path={NEW_PROJECT_PATH}
      isModal={isModal}
    >
      <NewProjectForm />
    </CreateView>
  );
}

export async function NewJobineView({ isModal }: CreateViewProps) {
  await requireRole(NEW_JOBINE_PATH, Role.manager);
  return (
    <CreateView
      title={NEW_JOBINE_LABEL}
      path={NEW_JOBINE_PATH}
      isModal={isModal}
    >
      <JobineForm savedHref={PUNCH_JOBINES_PATH} />
    </CreateView>
  );
}

export async function NewTaskView({ isModal }: CreateViewProps) {
  await requireRole(NEW_TASK_PATH, Role.manager);
  return (
    <CreateView title={NEW_TASK_LABEL} path={NEW_TASK_PATH} isModal={isModal}>
      <TaskForm savedHref={PUNCH_TASKS_PATH} />
    </CreateView>
  );
}

export async function NewSubtaskView({ isModal }: CreateViewProps) {
  await requireRole(NEW_SUBTASK_PATH, Role.manager);
  return (
    <CreateView
      title={NEW_SUBTASK_LABEL}
      path={NEW_SUBTASK_PATH}
      isModal={isModal}
    >
      <SubtaskForm savedHref={PUNCH_TASKS_PATH} />
    </CreateView>
  );
}

export async function NewAccountView({ isModal }: CreateViewProps) {
  await requireRole(NEW_ACCOUNT_PATH, Role.manager);
  const employees = await getEmployeesWithoutAccount();
  return (
    <CreateView
      title={NEW_ACCOUNT_LABEL}
      path={NEW_ACCOUNT_PATH}
      isModal={isModal}
    >
      <CreateAccountForm employees={employees} doneHref={MANAGER_PATH} />
    </CreateView>
  );
}

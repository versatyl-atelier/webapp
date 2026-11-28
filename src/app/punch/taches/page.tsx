import { notFound } from "next/navigation";

import { getAllSubtasks, getAllTasks } from "@/actions/tasks";
import { SubtaskForm } from "@/components/SubtaskForm";
import { SubtaskSection } from "@/components/SubtaskSection";
import { TaskForm } from "@/components/TaskForm";
import { TaskSection } from "@/components/TaskSection";
import { PUNCH_TASKS_PATH } from "@/constants/punch";
import {
  DELETED_SUBTASKS_SECTION_TITLE,
  DELETED_TASKS_SECTION_TITLE,
  NO_DELETED_SUBTASKS_LABEL,
  NO_DELETED_TASKS_LABEL,
  NO_SUBTASKS_LABEL,
  NO_TASKS_LABEL,
  SUBTASKS_SECTION_TITLE,
  TASKS_SECTION_TITLE,
} from "@/constants/tasks";
import { Role } from "@/generated/prisma/enums";
import { splitArchived } from "@/lib/archive";
import { requireActiveSession } from "@/lib/session";

export default async function Page() {
  const session = await requireActiveSession(PUNCH_TASKS_PATH);
  if (session.role !== Role.manager) {
    notFound();
  }
  const [allTasks, allSubtasks] = await Promise.all([
    getAllTasks(),
    getAllSubtasks(),
  ]);
  const tasks = splitArchived(allTasks);
  const subtasks = splitArchived(allSubtasks);

  return (
    <div className="grid items-start gap-4 p-4 md:grid-cols-2">
      <TaskSection
        title={TASKS_SECTION_TITLE}
        tasks={tasks.active}
        emptyLabel={NO_TASKS_LABEL}
      >
        <TaskForm />
      </TaskSection>
      <SubtaskSection
        title={SUBTASKS_SECTION_TITLE}
        subtasks={subtasks.active}
        emptyLabel={NO_SUBTASKS_LABEL}
      >
        <SubtaskForm />
      </SubtaskSection>
      <TaskSection
        title={DELETED_TASKS_SECTION_TITLE}
        tasks={tasks.archived}
        emptyLabel={NO_DELETED_TASKS_LABEL}
      />
      <SubtaskSection
        title={DELETED_SUBTASKS_SECTION_TITLE}
        subtasks={subtasks.archived}
        emptyLabel={NO_DELETED_SUBTASKS_LABEL}
      />
    </div>
  );
}

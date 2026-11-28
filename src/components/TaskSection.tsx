import { ArchiveRestore, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import { deleteTask, restoreTask } from "@/actions/tasks";
import { ActionButton } from "@/components/ActionButton";
import { DisabledAction } from "@/components/ActionTooltip";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { EditTaskDialog } from "@/components/EditTaskDialog";
import { RESTORE_LABEL } from "@/constants/jobines";
import {
  DELETE_LABEL,
  LUNCH_TASK_DELETE_REASON,
  LUNCH_TASK_NAME,
} from "@/constants/tasks";
import { projectColorStyle } from "@/lib/projects";

type TaskRecord = {
  id: number;
  name: string;
  color: string;
  isDeleted: boolean;
};

type TaskSectionProps = {
  title: string;
  tasks: TaskRecord[];
  emptyLabel: string;
  children?: ReactNode;
};

function TaskActions({ task }: { task: TaskRecord }) {
  const fields = { taskId: String(task.id) };
  if (task.isDeleted) {
    return (
      <ActionButton
        action={restoreTask}
        fields={fields}
        label={`${RESTORE_LABEL} ${task.name}`}
        icon={<ArchiveRestore />}
        tone="create"
      />
    );
  }
  if (task.name === LUNCH_TASK_NAME) {
    return (
      <DisabledAction
        label={`${DELETE_LABEL} ${task.name}`}
        reason={LUNCH_TASK_DELETE_REASON}
        icon={<Trash2 />}
        tone="destructive"
      />
    );
  }
  return (
    <ConfirmDeleteButton
      action={deleteTask}
      fields={fields}
      title={`${DELETE_LABEL} « ${task.name} » ?`}
      label={`${DELETE_LABEL} ${task.name}`}
    />
  );
}

export function TaskSection({
  title,
  tasks,
  emptyLabel,
  children,
}: TaskSectionProps) {
  return (
    <section className="bg-card rounded-lg border-2 p-2">
      <h2 className="border-primary mb-2 border-b-2 pb-1 text-center text-xs font-bold">
        {title}
      </h2>
      {tasks.length === 0 ? (
        <p className="text-muted-foreground text-sm">{emptyLabel}</p>
      ) : (
        <ul>
          {tasks.map((task) => (
            <li
              key={task.id}
              className="flex items-center gap-2 border-t py-1 first:border-t-0"
            >
              <span
                aria-hidden
                style={projectColorStyle(task.color)}
                className="size-4 shrink-0 rounded-sm bg-(--project-color)"
              />
              <span className="min-w-0 flex-1 truncate text-sm">
                {task.name}
              </span>
              <EditTaskDialog task={task} />
              <TaskActions task={task} />
            </li>
          ))}
        </ul>
      )}
      {children && <div className="mt-2 border-t-2 pt-2">{children}</div>}
    </section>
  );
}

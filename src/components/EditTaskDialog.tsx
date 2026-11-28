"use client";

import { EditDialog } from "@/components/EditDialog";
import { TaskForm } from "@/components/TaskForm";
import { TASK_PARAM } from "@/constants/punch";
import { EDIT_LABEL, EDIT_TASK_TITLE } from "@/constants/tasks";
import { useLinkParam } from "@/hooks/use-link-param";

type EditTaskDialogProps = {
  task: { id: number; name: string; color: string };
};

export function EditTaskDialog({ task }: EditTaskDialogProps) {
  const { isLinked, unlink } = useLinkParam(TASK_PARAM, String(task.id));
  return (
    <EditDialog
      title={EDIT_TASK_TITLE}
      label={`${EDIT_LABEL} ${task.name}`}
      defaultOpen={isLinked}
      onClose={isLinked ? unlink : undefined}
    >
      {(close) => <TaskForm task={task} onSaved={close} />}
    </EditDialog>
  );
}

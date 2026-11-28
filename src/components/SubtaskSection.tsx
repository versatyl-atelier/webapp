import { ArchiveRestore, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import { deleteSubtask, restoreSubtask } from "@/actions/tasks";
import { ActionButton } from "@/components/ActionButton";
import { DisabledAction } from "@/components/ActionTooltip";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { EditSubtaskDialog } from "@/components/EditSubtaskDialog";
import { RESTORE_LABEL } from "@/constants/jobines";
import {
  DEFAULT_SUBTASK_DELETE_REASON,
  DEFAULT_SUBTASK_ID,
  DELETE_LABEL,
  DELETE_SUBTASK_DESCRIPTION,
} from "@/constants/tasks";

type SubtaskRecord = { id: string; name: string; isDeleted: boolean };

type SubtaskSectionProps = {
  title: string;
  subtasks: SubtaskRecord[];
  emptyLabel: string;
  children?: ReactNode;
};

function SubtaskActions({ subtask }: { subtask: SubtaskRecord }) {
  const fields = { id: subtask.id };
  if (subtask.isDeleted) {
    return (
      <ActionButton
        action={restoreSubtask}
        fields={fields}
        label={`${RESTORE_LABEL} ${subtask.name}`}
        icon={<ArchiveRestore />}
        tone="create"
      />
    );
  }
  if (subtask.id === DEFAULT_SUBTASK_ID) {
    return (
      <DisabledAction
        label={`${DELETE_LABEL} ${subtask.name}`}
        reason={DEFAULT_SUBTASK_DELETE_REASON}
        icon={<Trash2 />}
        tone="destructive"
      />
    );
  }
  return (
    <ConfirmDeleteButton
      action={deleteSubtask}
      fields={fields}
      title={`${DELETE_LABEL} « ${subtask.name} » ?`}
      description={DELETE_SUBTASK_DESCRIPTION}
      label={`${DELETE_LABEL} ${subtask.name}`}
    />
  );
}

export function SubtaskSection({
  title,
  subtasks,
  emptyLabel,
  children,
}: SubtaskSectionProps) {
  return (
    <section className="bg-card rounded-lg border-2 p-2">
      <h2 className="border-primary mb-2 border-b-2 pb-1 text-center text-xs font-bold">
        {title}
      </h2>
      {subtasks.length === 0 ? (
        <p className="text-muted-foreground text-sm">{emptyLabel}</p>
      ) : (
        <ul>
          {subtasks.map((subtask) => (
            <li
              key={subtask.id}
              className="flex items-center gap-2 border-t py-1 first:border-t-0"
            >
              <span className="min-w-0 flex-1 text-sm wrap-break-word">
                {subtask.name}
              </span>
              <EditSubtaskDialog subtask={subtask} />
              <SubtaskActions subtask={subtask} />
            </li>
          ))}
        </ul>
      )}
      {children && <div className="mt-2 border-t-2 pt-2">{children}</div>}
    </section>
  );
}

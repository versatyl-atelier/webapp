"use client";

import { EditDialog } from "@/components/EditDialog";
import { SubtaskForm } from "@/components/SubtaskForm";
import { SUBTASK_PARAM } from "@/constants/punch";
import { EDIT_LABEL, EDIT_SUBTASK_TITLE } from "@/constants/tasks";
import { useLinkParam } from "@/hooks/use-link-param";

type EditSubtaskDialogProps = {
  subtask: { id: string; name: string };
};

export function EditSubtaskDialog({ subtask }: EditSubtaskDialogProps) {
  const { isLinked, unlink } = useLinkParam(SUBTASK_PARAM, subtask.id);
  return (
    <EditDialog
      title={EDIT_SUBTASK_TITLE}
      label={`${EDIT_LABEL} ${subtask.name}`}
      defaultOpen={isLinked}
      onClose={isLinked ? unlink : undefined}
    >
      {(close) => <SubtaskForm subtask={subtask} onSaved={close} />}
    </EditDialog>
  );
}

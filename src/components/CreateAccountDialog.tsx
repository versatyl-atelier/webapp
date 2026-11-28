"use client";

import { UserPlus } from "lucide-react";

import { CreateAccountForm } from "@/components/CreateAccountForm";
import { EditDialog } from "@/components/EditDialog";
import { ADD_ACCOUNT_LABEL, CREATE_ACCOUNT_TITLE } from "@/constants/accounts";

type CreateAccountDialogProps = {
  employee: { id: number; name: string };
};

export function CreateAccountDialog({ employee }: CreateAccountDialogProps) {
  return (
    <EditDialog
      title={`${CREATE_ACCOUNT_TITLE} — ${employee.name}`}
      label={`${ADD_ACCOUNT_LABEL} ${employee.name}`}
      icon={<UserPlus />}
      tone="create"
    >
      {(close) => <CreateAccountForm employee={employee} onDone={close} />}
    </EditDialog>
  );
}

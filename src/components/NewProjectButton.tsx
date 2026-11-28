"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useActionState, useId } from "react";

import { createProject } from "@/actions/projects";
import { FieldErrors } from "@/components/FieldErrors";
import { FormValidationAlerts } from "@/components/FormValidationAlerts";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import {
  CREATE_PROJECT_LABEL,
  NEW_PROJECT_DIALOG_DESCRIPTION,
  NEW_PROJECT_LABEL,
  NEW_PROJECT_PATH,
  PROJECT_TITLE_LABEL,
  PROJECT_TITLE_PLACEHOLDER,
} from "@/constants/projects";
import type { ProjectCreateFormState } from "@/schemas/projects.schemas";

export function NewProjectForm() {
  const nameId = useId();
  const [state, action, creating] = useActionState(
    (formState: ProjectCreateFormState, formData: FormData) =>
      createProject(formState, formData),
    undefined,
  );
  const errors = state?.errors;

  return (
    <form action={action} className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        {NEW_PROJECT_DIALOG_DESCRIPTION}
      </p>
      <FormValidationAlerts errors={errors} />
      <Field className="gap-1.5">
        <FieldLabel htmlFor={nameId}>{PROJECT_TITLE_LABEL}</FieldLabel>
        <Input
          id={nameId}
          name="name"
          placeholder={PROJECT_TITLE_PLACEHOLDER}
          autoFocus
          aria-invalid={!!errors?.name}
        />
        <FieldErrors errors={errors?.name} />
      </Field>
      <Button type="submit" disabled={creating} className="self-end">
        {CREATE_PROJECT_LABEL}
      </Button>
    </form>
  );
}

export function NewProjectButton() {
  return (
    <SidebarMenuButton
      render={
        <Button
          render={<Link href={NEW_PROJECT_PATH} />}
          nativeButton={false}
          variant="default"
        />
      }
    >
      <Plus />
      {NEW_PROJECT_LABEL}
    </SidebarMenuButton>
  );
}

"use server";

import "server-only";

import { Role } from "@/generated/prisma/enums";
import { cachedGetter, runEffectAsFormAction } from "@/lib/effect";
import {
  addSubtaskEffect,
  addTaskEffect,
  deleteSubtaskEffect,
  deleteTaskEffect,
  editSubtaskEffect,
  editTaskEffect,
  getAllSubtasksEffect,
  getAllTasksEffect,
  getSubtasksEffect,
  getTasksEffect,
  restoreSubtaskEffect,
  restoreTaskEffect,
} from "@/effects/tasks";
import {
  AddSubtaskFormSchema,
  AddTaskFormSchema,
  DeleteSubtaskFormSchema,
  DeleteTaskFormSchema,
  EditSubtaskFormSchema,
  EditTaskFormSchema,
  RestoreSubtaskFormSchema,
  RestoreTaskFormSchema,
  type SubtaskFormErrors,
  type SubtaskFormState,
  type TaskFormErrors,
  type TaskFormState,
} from "@/schemas/tasks.schemas";

export const getTasks = cachedGetter(getTasksEffect, [Role.atelier]);

export const getSubtasks = cachedGetter(getSubtasksEffect, [Role.atelier]);

export const getAllTasks = cachedGetter(getAllTasksEffect, [Role.manager]);

export const getAllSubtasks = cachedGetter(getAllSubtasksEffect, [
  Role.manager,
]);

export async function addTask(
  formState: TaskFormState,
  formData: FormData,
): Promise<TaskFormState> {
  return runEffectAsFormAction<
    TaskFormState,
    typeof AddTaskFormSchema,
    TaskFormErrors
  >(formState, formData, AddTaskFormSchema, addTaskEffect, [Role.manager]);
}

export async function editTask(
  formState: TaskFormState,
  formData: FormData,
): Promise<TaskFormState> {
  return runEffectAsFormAction<
    TaskFormState,
    typeof EditTaskFormSchema,
    TaskFormErrors
  >(formState, formData, EditTaskFormSchema, editTaskEffect, [Role.manager]);
}

export async function deleteTask(
  formState: TaskFormState,
  formData: FormData,
): Promise<TaskFormState> {
  return runEffectAsFormAction<
    TaskFormState,
    typeof DeleteTaskFormSchema,
    TaskFormErrors
  >(formState, formData, DeleteTaskFormSchema, deleteTaskEffect, [
    Role.manager,
  ]);
}

export async function addSubtask(
  formState: SubtaskFormState,
  formData: FormData,
): Promise<SubtaskFormState> {
  return runEffectAsFormAction<
    SubtaskFormState,
    typeof AddSubtaskFormSchema,
    SubtaskFormErrors
  >(formState, formData, AddSubtaskFormSchema, addSubtaskEffect, [
    Role.manager,
  ]);
}

export async function editSubtask(
  formState: SubtaskFormState,
  formData: FormData,
): Promise<SubtaskFormState> {
  return runEffectAsFormAction<
    SubtaskFormState,
    typeof EditSubtaskFormSchema,
    SubtaskFormErrors
  >(formState, formData, EditSubtaskFormSchema, editSubtaskEffect, [
    Role.manager,
  ]);
}

export async function deleteSubtask(
  formState: SubtaskFormState,
  formData: FormData,
): Promise<SubtaskFormState> {
  return runEffectAsFormAction<
    SubtaskFormState,
    typeof DeleteSubtaskFormSchema,
    SubtaskFormErrors
  >(formState, formData, DeleteSubtaskFormSchema, deleteSubtaskEffect, [
    Role.manager,
  ]);
}

export async function restoreTask(
  formState: TaskFormState,
  formData: FormData,
): Promise<TaskFormState> {
  return runEffectAsFormAction<
    TaskFormState,
    typeof RestoreTaskFormSchema,
    TaskFormErrors
  >(formState, formData, RestoreTaskFormSchema, restoreTaskEffect, [
    Role.manager,
  ]);
}

export async function restoreSubtask(
  formState: SubtaskFormState,
  formData: FormData,
): Promise<SubtaskFormState> {
  return runEffectAsFormAction<
    SubtaskFormState,
    typeof RestoreSubtaskFormSchema,
    SubtaskFormErrors
  >(formState, formData, RestoreSubtaskFormSchema, restoreSubtaskEffect, [
    Role.manager,
  ]);
}

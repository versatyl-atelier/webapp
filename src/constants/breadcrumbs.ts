import { NEW_ACCOUNT_LABEL, NEW_ACCOUNT_PATH } from "@/constants/accounts";
import { CHANGE_PASSWORD_LABEL, CHANGE_PASSWORD_PATH } from "@/constants/auth";
import { NEW_JOBINE_LABEL } from "@/constants/jobines";
import { NEW_PROJECT_LABEL, NEW_PROJECT_PATH } from "@/constants/projects";
import {
  NEW_JOBINE_PATH,
  NEW_SUBTASK_PATH,
  NEW_TASK_PATH,
} from "@/constants/punch";
import { NEW_SUBTASK_LABEL, NEW_TASK_LABEL } from "@/constants/tasks";

export const PARAM_SEGMENT_PATTERN = /^\[(.+)\]$/;

export const EMPLOYEE_CRUMB_PATTERN = "/punch/employe/[id]";
export const EMPLOYEE_ID_PARAM = "id";

export const PROJECT_CRUMB_PATTERN = "/projets/[id]";
export const PROJECT_ID_PARAM = "id";

export const CALENDAR_DAY_CRUMB_PATTERN = "/calendrier/jour/[date]";
export const CALENDAR_DATE_PARAM = "date";
export const CALENDAR_EVENT_CRUMB_PATTERN = "/calendrier/evenements/[id]";
export const CALENDAR_EVENT_ID_PARAM = "id";

export const COLLAPSED_CRUMBS_LABEL = "Afficher les niveaux précédents";

export const STATIC_CRUMB_LABELS: Record<string, string> = {
  "/gestionnaire": "Interface gestionnaire",
  "/gestionnaire/trello": "Trello",
  [NEW_ACCOUNT_PATH]: NEW_ACCOUNT_LABEL,
  "/calendrier": "Calendrier",
  "/calendrier/evenements/nouveau": "Nouvel événement",
  [CHANGE_PASSWORD_PATH]: CHANGE_PASSWORD_LABEL,
  "/login": "Connexion",
  "/punch": "Punch",
  "/punch/feuille-de-temps": "Feuilles de temps",
  "/punch/rapport": "Rapports",
  "/punch/rapport/imprimable": "Version imprimable",
  "/punch/taches": "Tâches",
  "/punch/jobines": "Jobines",
  [NEW_JOBINE_PATH]: NEW_JOBINE_LABEL,
  [NEW_TASK_PATH]: NEW_TASK_LABEL,
  [NEW_SUBTASK_PATH]: NEW_SUBTASK_LABEL,
  "/punch/guide-pointage": "Guide de pointage",
  "/projets": "Projets",
  [NEW_PROJECT_PATH]: NEW_PROJECT_LABEL,
  "/lanceur-de-dates": "Lanceur de dates",
  "/lanceur-de-dates/tableau": "Tableau",
};

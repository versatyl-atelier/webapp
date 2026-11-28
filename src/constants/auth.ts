import { Role } from "@/generated/prisma/enums";

export const ROLE_RANK: Record<Role, number> = {
  [Role.atelier]: 1,
  [Role.employee]: 2,
  [Role.manager]: 3,
};

export const ALL_EMPLOYEES_ACCESS_ROLES: readonly Role[] = [
  Role.manager,
  Role.atelier,
];

export const SESSION_EXPIRES_IN_SECONDS = 365 * 24 * 60 * 60;
export const SESSION_UPDATE_AGE_SECONDS = 24 * 60 * 60;
export const MIN_PASSWORD_LENGTH = 8;

export const LOGIN_PATH = "/login";
export const CHANGE_PASSWORD_PATH = "/change-password";
export const CHANGE_PASSWORD_LABEL = "Changer le mot de passe";
export const MANAGER_PATH = "/gestionnaire";
export const REDIRECT_TO_PARAM = "redirectTo";
export const EMAIL_PARAM = "email";
export const PROTECTED_PATH_PREFIXES = [
  "/punch",
  MANAGER_PATH,
  "/calendrier",
  "/projets",
  "/lanceur-de-dates",
  "/recherche",
  CHANGE_PASSWORD_PATH,
];

export const SESSION_NOT_FOUND_ERROR = "SessionNotFound";
export const PASSWORD_CHANGE_REQUIRED_ERROR = "PasswordChangeRequired";

export const FIBER_FAILURE_NAME_PREFIX = "(FiberFailure) ";

export const LOGIN_SUCCESS_MESSAGE = "loginSuccess";
export const LOGOUT_SUCCESS_MESSAGE = "logoutSuccess";
export const LOGIN_LABEL = "Connexion";
export const LOGOUT_LABEL = "Déconnexion";
export const SWITCH_EMPLOYEE_SUCCESS_MESSAGE = "switchEmployeeSuccess";
export const CHANGE_PASSWORD_SUCCESS_MESSAGE = "changePasswordSuccess";
export const CREATE_USER_SUCCESS_MESSAGE = "Compte créé";

export const INVALID_CREDENTIALS_MESSAGE = "Courriel ou mot de passe invalide";
export const FORBIDDEN_MESSAGE = "Accès refusé";
export const SWITCH_NOT_REQUIRED_MESSAGE =
  "Ce dossier est déjà accessible avec votre compte";
export const PASSWORDS_DO_NOT_MATCH_MESSAGE =
  "Les mots de passe ne correspondent pas";
export const INVALID_CURRENT_PASSWORD_MESSAGE = "Mot de passe actuel invalide";
export const EMAIL_ALREADY_USED_MESSAGE =
  "Un compte existe déjà pour ce courriel";
export const INVALID_EMAIL_MESSAGE = "Courriel invalide";
export const EMPLOYEE_REQUIRED_MESSAGE =
  "Un compte employé doit être lié à un employé";
export const EMPLOYEE_UNAVAILABLE_MESSAGE =
  "Employé introuvable ou déjà lié à un compte";
export const ATELIER_EMPLOYEE_MESSAGE =
  "Un compte Atelier ne peut pas être lié à un employé";
export const NAME_REQUIRED_MESSAGE = "Le nom est requis sans employé";
export const CREATE_USER_FAILED_MESSAGE = "Impossible de créer le compte";
export const NO_EMPLOYEE_LINKED_MESSAGE =
  "Aucun dossier employé n'est associé à ce compte. Demandez à un gestionnaire de le lier.";

export const NO_EMPLOYEE_ID = "none";
export const NO_EMPLOYEE_LABEL = "Aucun employé";

export const ROLE_LABELS: Record<Role, string> = {
  [Role.employee]: "Employé",
  [Role.manager]: "Gestionnaire",
  [Role.atelier]: "Atelier",
};

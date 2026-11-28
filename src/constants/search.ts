import { NEW_ACCOUNT_LABEL, NEW_ACCOUNT_PATH } from "@/constants/accounts";
import { CHANGE_PASSWORD_LABEL, CHANGE_PASSWORD_PATH } from "@/constants/auth";
import { NEW_CALENDAR_EVENT_PATH, NEW_EVENT_LABEL } from "@/constants/calendar";
import { NEW_JOBINE_LABEL } from "@/constants/jobines";
import { ARCHIVED_PROJECT_LABEL } from "@/constants/projectHome";
import { NEW_PROJECT_LABEL, NEW_PROJECT_PATH } from "@/constants/projects";
import {
  NEW_JOBINE_PATH,
  NEW_SUBTASK_PATH,
  NEW_TASK_PATH,
} from "@/constants/punch";
import { NEW_SUBTASK_LABEL, NEW_TASK_LABEL } from "@/constants/tasks";
import { Role, SearchKind } from "@/generated/prisma/enums";

export const SEARCH_API_PATH = "/api/search";
export const SEARCH_QUERY_PARAM = "q";
export const SEARCH_SCOPE_PARAM = "scope";
export const SEARCH_GROUP_PARAM = "group";
export const SEARCH_ARCHIVED_PARAM = "archived";
export const SEARCH_QUERY_MAX_LENGTH = 200;
export const SEARCH_COMMANDS_PREFIX = "/";
export const SEARCH_TOKEN_SEPARATOR = /[^\p{L}\p{N}]+/u;
export const SEARCH_PARTIAL_WORD_END = /[\p{L}\p{N}]$/u;

export const SEARCH_SHORT_QUERY_MAX_LENGTH = 2;
export const SEARCH_CANDIDATES_PER_KIND = 50;
export const SEARCH_RESULTS_PER_GROUP = 10;
export const SEARCH_DEBOUNCE_MS = 150;
export const SEARCH_TYPO_MIN_LENGTH = 4;
export const SEARCH_TYPO_MIN_SIMILARITY = 0.4;
export const SEARCH_TYPO_BELOW_RESULTS = 3;
export const SEARCH_TSQUERY_PREFIX = ":*";
export const SEARCH_TSQUERY_TITLE_WEIGHT = "A";
export const SEARCH_RANK_NORMALIZATION = 32;

export const SEARCH_STATE = {
  archived: "archived",
} as const;
export type SearchState = (typeof SEARCH_STATE)[keyof typeof SEARCH_STATE];

export const SEARCH_PALETTE_GROUP = {
  results: "results",
  archivesToggle: "archivesToggle",
  archived: "archived",
} as const;
export type SearchPaletteGroupVariant =
  (typeof SEARCH_PALETTE_GROUP)[keyof typeof SEARCH_PALETTE_GROUP];

export const CLIENT_SEARCH_KIND = {
  commande: "commande",
  page: "page",
} as const;
export type ClientSearchKind =
  (typeof CLIENT_SEARCH_KIND)[keyof typeof CLIENT_SEARCH_KIND];
export type SearchResultKind = SearchKind | ClientSearchKind;

export const SEARCH_KIND_WORDS: Record<SearchKind, readonly string[]> = {
  [SearchKind.projet]: ["projet", "projets"],
  [SearchKind.employe]: ["employe", "employes"],
  [SearchKind.compte]: ["compte", "comptes"],
  [SearchKind.tache]: ["tache", "taches"],
  [SearchKind.sousTache]: ["sous"],
};

export const SEARCH_MATCH_QUALITY = {
  exact: "exact",
  prefix: "prefix",
  title: "title",
  body: "body",
  corrected: "corrected",
} as const;
export type SearchMatchQuality =
  (typeof SEARCH_MATCH_QUALITY)[keyof typeof SEARCH_MATCH_QUALITY];

export const SEARCH_WEIGHTS = {
  match: {
    exact: 100,
    prefix: 80,
    title: 60,
    body: 30,
    corrected: 20,
  } satisfies Record<SearchMatchQuality, number>,
  textRank: 10,
  archived: -45,
  done: -25,
  kind: {
    [CLIENT_SEARCH_KIND.commande]: 4,
    [CLIENT_SEARCH_KIND.page]: 3,
    [SearchKind.projet]: 0,
    [SearchKind.employe]: 0,
    [SearchKind.compte]: 0,
    [SearchKind.tache]: 0,
    [SearchKind.sousTache]: 0,
  } satisfies Record<SearchResultKind, number>,
};

export const SEARCH_GROUP_LABELS: Record<SearchResultKind, string> = {
  [CLIENT_SEARCH_KIND.commande]: "Commandes",
  [CLIENT_SEARCH_KIND.page]: "Pages",
  [SearchKind.projet]: "Projets",
  [SearchKind.employe]: "Employés",
  [SearchKind.compte]: "Comptes",
  [SearchKind.tache]: "Tâches",
  [SearchKind.sousTache]: "Sous-tâches",
};

export const SEARCH_OPEN_ACTION = { id: "ouvrir", label: "Ouvrir" } as const;
export const SEARCH_SUBTITLE_SEPARATOR = " · ";
export const SEARCH_LOCALE = "fr-CA";
export const SEARCH_HOME_ICON = "🏠";

export const SEARCH_INPUT_LABEL = "Rechercher dans Versatyl";
export const SEARCH_PLACEHOLDER = "Projet, personne, tâche…";
export const SEARCH_ARCHIVES_LABEL = "Archives";
export const SEARCH_ARCHIVES_ITEM = "archives";
export const SEARCH_MORE_ITEM = "plus";
export const SEARCH_MORE_LABEL = "Autres résultats";
export const SEARCH_SHOW_MORE_LABEL = "Afficher les autres résultats";
export const SEARCH_HIDE_MORE_LABEL = "Masquer les autres résultats";
export const SEARCH_MORE_ERROR_LABEL =
  "Impossible de charger les autres résultats. Réessayez.";
export const SEARCH_ITEM_PRESS_REASON = "item-press";
export const SEARCH_SHOW_ARCHIVES_LABEL = "Afficher les archives";
export const SEARCH_HIDE_ARCHIVES_LABEL = "Masquer les archives";
export const SEARCH_ARCHIVED_LABEL = ARCHIVED_PROJECT_LABEL;
export const SEARCH_DELETED_LABEL = "Supprimée";
export const SEARCH_COMMANDS_HINT =
  "Astuce : commencez par / pour n’afficher que les commandes.";
export const SEARCH_LOADING_LABEL = "Recherche en cours…";
export const SEARCH_ERROR_LABEL = "La recherche a échoué. Réessayez.";
export const SEARCH_DID_YOU_MEAN_LABEL = "Vouliez-vous dire";
export const SEARCH_NO_RESULTS_LABEL = "Aucun résultat pour";
export const SEARCH_RESULT_SINGULAR_LABEL = "résultat";
export const SEARCH_RESULT_PLURAL_LABEL = "résultats";
export const SEARCH_ERROR_STATUS = {
  badRequest: 400,
  unauthorized: 401,
  forbidden: 403,
  error: 500,
} as const;
export const SEARCH_NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export type SearchCommand = {
  id: string;
  title: string;
  icon: string;
  href: string;
  keywords: readonly string[];
  role: Role;
};

export const SEARCH_COMMANDS: readonly SearchCommand[] = [
  {
    id: "nouvel-evenement",
    title: NEW_EVENT_LABEL,
    icon: "➕",
    href: NEW_CALENDAR_EVENT_PATH,
    keywords: ["créer", "ajouter", "calendrier"],
    role: Role.employee,
  },
  {
    id: "nouveau-projet",
    title: NEW_PROJECT_LABEL,
    icon: "➕",
    href: NEW_PROJECT_PATH,
    keywords: ["créer", "ajouter"],
    role: Role.employee,
  },
  {
    id: "nouvelle-jobine",
    title: NEW_JOBINE_LABEL,
    icon: "➕",
    href: NEW_JOBINE_PATH,
    keywords: ["créer", "ajouter"],
    role: Role.manager,
  },
  {
    id: "nouvelle-tache",
    title: NEW_TASK_LABEL,
    icon: "➕",
    href: NEW_TASK_PATH,
    keywords: ["créer", "ajouter"],
    role: Role.manager,
  },
  {
    id: "nouvelle-sous-tache",
    title: NEW_SUBTASK_LABEL,
    icon: "➕",
    href: NEW_SUBTASK_PATH,
    keywords: ["créer", "ajouter"],
    role: Role.manager,
  },
  {
    id: "nouveau-compte",
    title: NEW_ACCOUNT_LABEL,
    icon: "➕",
    href: NEW_ACCOUNT_PATH,
    keywords: ["créer", "ajouter", "utilisateur", "employé"],
    role: Role.manager,
  },
  {
    id: "changer-mot-de-passe",
    title: CHANGE_PASSWORD_LABEL,
    icon: "🔑",
    href: CHANGE_PASSWORD_PATH,
    keywords: ["compte", "sécurité"],
    role: Role.atelier,
  },
];

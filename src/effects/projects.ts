import type { PrismaService } from "@/generated/effect-prisma";
import { SortOrder } from "@/generated/prisma/internal/prismaNamespace";
import {
  StatutStagePermissionFindManyArgs,
  ProjectFindManyArgs,
} from "@/generated/prisma/models";
import { Effect, Schema } from "effect";
import { assertEmployeeAccess, getActiveSession } from "@/effects/auth";
import { Role } from "@/generated/prisma/enums";
import {
  CONTACT_EMPTY_MESSAGE,
  CONTACT_NOT_FOUND_MESSAGE,
  CONTACT_SAVED_MESSAGE,
  PHASE_NOT_FOUND_MESSAGE,
  PIECE_NOT_FOUND_MESSAGE,
  PIECE_SAVED_MESSAGE,
  PROJECT_SAVED_MESSAGE,
  RECENT_SUGGESTION_ROWS,
} from "@/constants/projects";
import { toDbDate, type DateKey } from "@/lib/calendar";
import { projectAccessWhere, type ProjectAccess } from "@/lib/permissions";
import {
  buildSuggestions,
  isEmptyContact,
  nextSortOrder,
  phaseName,
  type ProjectFiche,
} from "@/lib/projects";
import { Forbidden, type AppSession } from "@/schemas/auth.schemas";
import {
  ContactIdSchema,
  PhaseIdSchema,
  PhaseNameSchema,
  PieceIdSchema,
  type PieceFormData,
  type PieceFormState,
  type ContactFormData,
  type ContactFormState,
  type ProjectColorFormData,
  type ProjectColorFormState,
  type ProjectLocationFormData,
  type ProjectLocationFormState,
  type ProjectHeaderFormData,
  type ProjectHeaderFormState,
} from "@/schemas/projects.schemas";

const getAllowedStages = Effect.fn("getAllowedStages")(function* (
  prisma: PrismaService,
  employeeId: number,
) {
  const opts: StatutStagePermissionFindManyArgs = {
    where: {
      statut: {
        employees: {
          some: {
            id: employeeId,
          },
        },
      },
    },
    select: {
      stage: true,
    },
  };
  return (yield* prisma.statutStagePermission.findMany(opts)).map(
    ({ stage }) => stage,
  );
});

export const getProjectsEffect = Effect.fn("getProjects")(function* (
  prisma: PrismaService,
  employeeId: number,
) {
  yield* assertEmployeeAccess(employeeId);
  const allowedStages = yield* getAllowedStages(prisma, employeeId);
  if (allowedStages.length === 0) {
    return [];
  }
  const args: ProjectFindManyArgs = {
    where: {
      stage: {
        in: allowedStages,
      },
    },
    orderBy: {
      name: SortOrder.asc,
    },
  };
  return yield* prisma.project.findMany(args);
});

export const getAllProjectsEffect = Effect.fn("getAllProjects")(function* (
  prisma: PrismaService,
) {
  const args: ProjectFindManyArgs = {
    select: {
      id: true,
      name: true,
      isDeleted: true,
      color: true,
    },
    orderBy: {
      name: SortOrder.asc,
    },
  };
  return yield* prisma.project.findMany(args);
});

export const getProjectAccess = Effect.fn("getProjectAccess")(function* (
  prisma: PrismaService,
  session: Pick<AppSession, "role" | "employeeId">,
) {
  if (session.role === Role.manager) {
    return { isAll: true } satisfies ProjectAccess;
  }
  if (session.employeeId === null) {
    return null;
  }
  const stages = yield* getAllowedStages(prisma, session.employeeId);
  return { isAll: false, stages } satisfies ProjectAccess;
});

export const accessibleProjectsWhere = Effect.fn("accessibleProjectsWhere")(
  function* (prisma: PrismaService) {
    const session = yield* getActiveSession();
    return projectAccessWhere(yield* getProjectAccess(prisma, session));
  },
);

export const assertProjectAccess = Effect.fn("assertProjectAccess")(function* (
  prisma: PrismaService,
  projectId: string,
) {
  yield* Effect.annotateLogsScoped({ projectId });
  const where = yield* accessibleProjectsWhere(prisma);
  const count = where
    ? yield* prisma.project.count({ where: { ...where, id: projectId } })
    : 0;
  if (count === 0) {
    return yield* new Forbidden({ projectId });
  }
});

export const getProjectEffect = Effect.fn("getProject")(function* (
  prisma: PrismaService,
  id: string,
) {
  const where = yield* accessibleProjectsWhere(prisma);
  if (!where) {
    return null;
  }
  const project = yield* prisma.project.findFirst({
    where: { ...where, id },
    select: {
      id: true,
      name: true,
      stage: true,
      color: true,
      address: true,
      isManual: true,
      dropboxFolderId: true,
      fileSections: {
        where: { isDeleted: false },
        select: { id: true, pieceId: true, name: true, isCustom: true },
        orderBy: [{ sortOrder: SortOrder.asc }, { id: SortOrder.asc }],
      },
      contacts: {
        where: { isDeleted: false },
        select: {
          id: true,
          address: true,
          role: true,
          name: true,
          company: true,
          phone: true,
          email: true,
        },
        orderBy: { sortOrder: SortOrder.asc },
      },
      phases: {
        where: { isDeleted: false },
        select: { id: true, name: true },
        orderBy: { sortOrder: SortOrder.asc },
      },
      pieces: {
        where: { isDeleted: false },
        select: {
          id: true,
          phaseId: true,
          type: true,
          hasCaisson: true,
          hasFinition: true,
          description: true,
          caissonMaterial: true,
          cladding: true,
          countertop: true,
          drawers: true,
          finish: true,
          cabinetCount: true,
          coverUpdatedAt: true,
          coverX: true,
          coverY: true,
          coverZoom: true,
          dropboxFolderId: true,
        },
        orderBy: [{ sortOrder: SortOrder.asc }, { id: SortOrder.asc }],
      },
    },
  });
  if (!project) {
    return null;
  }
  const { dropboxFolderId, pieces, ...rest } = project;
  const fiche: ProjectFiche = {
    ...rest,
    dropboxLinked: dropboxFolderId !== null,
    pieces: pieces.map(({ dropboxFolderId: pieceFolderId, ...piece }) => ({
      ...piece,
      dropboxLinked: pieceFolderId !== null,
    })),
  };
  return fiche;
});

export const getPipelineProjectsEffect = Effect.fn("getPipelineProjects")(
  function* (prisma: PrismaService) {
    const where = yield* accessibleProjectsWhere(prisma);
    if (!where) {
      return [];
    }
    const projects = yield* prisma.project.findMany({
      where: { AND: [where, { isDeleted: false, stage: { not: null } }] },
      select: { id: true, name: true, stage: true, color: true },
      orderBy: { name: SortOrder.asc },
    });
    yield* Effect.annotateLogsScoped({ pipelineProjects: projects.length });
    return projects;
  },
);

export const getUpcomingDeliveriesEffect = Effect.fn("getUpcomingDeliveries")(
  function* (prisma: PrismaService, from: DateKey, to: DateKey) {
    const where = yield* accessibleProjectsWhere(prisma);
    if (!where) {
      return [];
    }
    const range = { gte: toDbDate(from), lte: toDbDate(to) };
    const projects = yield* prisma.project.findMany({
      where: {
        AND: [
          where,
          {
            isDeleted: false,
            OR: [
              { manualDeliveryDate: range },
              { manualDeliveryDate: null, calculatedDeliveryDate: range },
            ],
          },
        ],
      },
      select: {
        id: true,
        name: true,
        color: true,
        manualDeliveryDate: true,
        calculatedDeliveryDate: true,
      },
    });
    yield* Effect.annotateLogsScoped({
      deliveriesFrom: from,
      deliveriesTo: to,
      upcomingDeliveries: projects.length,
    });
    return projects;
  },
);

export const getFicheSuggestionsEffect = Effect.fn("getFicheSuggestions")(
  function* (prisma: PrismaService) {
    const where = yield* accessibleProjectsWhere(prisma);
    const project = where ?? { id: { in: [] } };
    const [pieces, contacts] = yield* Effect.all([
      prisma.projectPiece.findMany({
        where: { project, isDeleted: false },
        select: {
          type: true,
          caissonMaterial: true,
          cladding: true,
          countertop: true,
          drawers: true,
          finish: true,
        },
        orderBy: { updatedAt: SortOrder.desc },
        take: RECENT_SUGGESTION_ROWS,
      }),
      prisma.projectContact.findMany({
        where: { project, isDeleted: false },
        select: { role: true, company: true },
        orderBy: { updatedAt: SortOrder.desc },
        take: RECENT_SUGGESTION_ROWS,
      }),
    ]);
    return buildSuggestions(pieces, contacts);
  },
);

export const saveProjectHeaderEffect = Effect.fn("saveProjectHeader")(
  function* (
    prisma: PrismaService,
    _formState: ProjectHeaderFormState,
    { projectId, ...data }: ProjectHeaderFormData,
  ) {
    yield* assertProjectAccess(prisma, projectId);
    const current = yield* prisma.project.findUnique({
      where: { id: projectId },
      select: { isManual: true },
    });
    const { name, ...trelloOwned } = data;
    yield* prisma.project.update({
      where: { id: projectId },
      data: current?.isManual ? { name, ...trelloOwned } : trelloOwned,
    });
    return { message: PROJECT_SAVED_MESSAGE };
  },
);

export const saveProjectLocationEffect = Effect.fn("saveProjectLocation")(
  function* (
    prisma: PrismaService,
    _formState: ProjectLocationFormState,
    { projectId, ...data }: ProjectLocationFormData,
  ) {
    yield* assertProjectAccess(prisma, projectId);
    yield* prisma.project.update({ where: { id: projectId }, data });
    return { message: PROJECT_SAVED_MESSAGE };
  },
);

export const saveProjectColorEffect = Effect.fn("saveProjectColor")(function* (
  prisma: PrismaService,
  _formState: ProjectColorFormState,
  { projectId, color }: ProjectColorFormData,
) {
  yield* assertProjectAccess(prisma, projectId);
  yield* prisma.project.update({ where: { id: projectId }, data: { color } });
  return { message: PROJECT_SAVED_MESSAGE };
});

export const saveContactEffect = Effect.fn("saveContact")(function* (
  prisma: PrismaService,
  _formState: ContactFormState,
  { projectId, id, ...fields }: ContactFormData,
) {
  yield* assertProjectAccess(prisma, projectId);
  yield* Effect.annotateLogsScoped({ contactId: id });
  if (id === undefined) {
    if (isEmptyContact(fields)) {
      return { errors: { dataValidation: CONTACT_EMPTY_MESSAGE } };
    }
    const siblings = yield* prisma.projectContact.findMany({
      where: { projectId, isDeleted: false },
      select: { sortOrder: true },
    });
    const contact = yield* prisma.projectContact.create({
      data: { ...fields, projectId, sortOrder: nextSortOrder(siblings) },
      select: { id: true },
    });
    yield* Effect.annotateLogsScoped({ createdContactId: contact.id });
    return { message: CONTACT_SAVED_MESSAGE };
  }
  const current = yield* prisma.projectContact.count({
    where: { id, projectId, isDeleted: false },
  });
  if (current === 0) {
    return { errors: { dataValidation: CONTACT_NOT_FOUND_MESSAGE } };
  }
  yield* prisma.projectContact.update({ where: { id }, data: fields });
  return { message: CONTACT_SAVED_MESSAGE };
});

const accessibleContact = Effect.fn("accessibleContact")(function* (
  prisma: PrismaService,
  contactId: unknown,
) {
  const id = yield* Schema.decodeUnknown(ContactIdSchema)(contactId);
  yield* Effect.annotateLogsScoped({ contactId: id });
  const contact = yield* prisma.projectContact.findUnique({
    where: { id },
    select: { id: true, projectId: true, isDeleted: true },
  });
  if (!contact) {
    return yield* new Forbidden({});
  }
  yield* assertProjectAccess(prisma, contact.projectId);
  return contact;
});

export const deleteContactEffect = Effect.fn("deleteContact")(function* (
  prisma: PrismaService,
  contactId: unknown,
) {
  const contact = yield* accessibleContact(prisma, contactId);
  if (contact.isDeleted) {
    return;
  }
  const session = yield* getActiveSession();
  yield* prisma.projectContact.update({
    where: { id: contact.id },
    data: { isDeleted: true, deletedAt: new Date(), deletedBy: session.userId },
  });
});

export const restoreContactEffect = Effect.fn("restoreContact")(function* (
  prisma: PrismaService,
  contactId: unknown,
) {
  const contact = yield* accessibleContact(prisma, contactId);
  if (!contact.isDeleted) {
    return;
  }
  yield* prisma.projectContact.update({
    where: { id: contact.id },
    data: { isDeleted: false, deletedAt: null, deletedBy: null },
  });
});

const phaseBelongsTo = Effect.fn("phaseBelongsTo")(function* (
  prisma: PrismaService,
  projectId: string,
  phaseId: number | null,
) {
  if (phaseId === null) {
    return true;
  }
  const count = yield* prisma.projectPhase.count({
    where: { id: phaseId, projectId, isDeleted: false },
  });
  return count > 0;
});

export const piecesSortOrder = Effect.fn("piecesSortOrder")(function* (
  prisma: PrismaService,
  projectId: string,
  phaseId: number | null,
) {
  const pieces = yield* prisma.projectPiece.findMany({
    where: { projectId, phaseId, isDeleted: false },
    select: { sortOrder: true },
  });
  return nextSortOrder(pieces);
});

export const savePieceEffect = Effect.fn("savePiece")(function* (
  prisma: PrismaService,
  _formState: PieceFormState,
  { projectId, id, phaseId, ...fields }: PieceFormData,
) {
  yield* assertProjectAccess(prisma, projectId);
  yield* Effect.annotateLogsScoped({ pieceId: id, phaseId });
  if (!(yield* phaseBelongsTo(prisma, projectId, phaseId))) {
    return { errors: { dataValidation: PHASE_NOT_FOUND_MESSAGE } };
  }
  if (id === undefined) {
    const piece = yield* prisma.projectPiece.create({
      data: {
        ...fields,
        projectId,
        phaseId,
        sortOrder: yield* piecesSortOrder(prisma, projectId, phaseId),
      },
      select: { id: true },
    });
    yield* Effect.annotateLogsScoped({ createdPieceId: piece.id });
    return { message: PIECE_SAVED_MESSAGE, pieceId: piece.id };
  }
  const current = yield* prisma.projectPiece.findFirst({
    where: { id, projectId },
    select: { phaseId: true },
  });
  if (!current) {
    return { errors: { dataValidation: PIECE_NOT_FOUND_MESSAGE } };
  }
  yield* prisma.projectPiece.update({
    where: { id },
    data: {
      ...fields,
      phaseId,
      ...(current.phaseId === phaseId
        ? {}
        : { sortOrder: yield* piecesSortOrder(prisma, projectId, phaseId) }),
    },
  });
  return { message: PIECE_SAVED_MESSAGE, pieceId: id };
});

export const addPhaseEffect = Effect.fn("addPhase")(function* (
  prisma: PrismaService,
  projectId: string,
) {
  yield* assertProjectAccess(prisma, projectId);
  const phases = yield* prisma.projectPhase.findMany({
    where: { projectId, isDeleted: false },
    select: { sortOrder: true },
  });
  const isFirst = phases.length === 0;
  const sortOrder = nextSortOrder(phases);
  yield* prisma.$transaction(
    Effect.gen(function* () {
      if (isFirst) {
        const first = yield* prisma.projectPhase.create({
          data: { projectId, name: phaseName(1), sortOrder },
          select: { id: true },
        });
        yield* prisma.projectPiece.updateMany({
          where: { projectId, phaseId: null },
          data: { phaseId: first.id },
        });
      }
      yield* prisma.projectPhase.create({
        data: {
          projectId,
          name: phaseName(phases.length + (isFirst ? 2 : 1)),
          sortOrder: sortOrder + (isFirst ? 1 : 0),
        },
      });
    }),
  );
});

const phaseProjectId = Effect.fn("phaseProjectId")(function* (
  prisma: PrismaService,
  phaseId: unknown,
) {
  const id = yield* Schema.decodeUnknown(PhaseIdSchema)(phaseId);
  const phase = yield* prisma.projectPhase.findUnique({
    where: { id },
    select: { projectId: true },
  });
  if (!phase) {
    return yield* new Forbidden({});
  }
  yield* assertProjectAccess(prisma, phase.projectId);
  return { id, projectId: phase.projectId };
});

export const renamePhaseEffect = Effect.fn("renamePhase")(function* (
  prisma: PrismaService,
  phaseId: unknown,
  name: unknown,
) {
  const phase = yield* phaseProjectId(prisma, phaseId);
  const trimmed = yield* Schema.decodeUnknown(PhaseNameSchema)(name);
  yield* prisma.projectPhase.update({
    where: { id: phase.id },
    data: { name: trimmed },
  });
});

export const deletePhaseEffect = Effect.fn("deletePhase")(function* (
  prisma: PrismaService,
  phaseId: unknown,
) {
  const phase = yield* phaseProjectId(prisma, phaseId);
  const fallback = yield* prisma.projectPhase.findFirst({
    where: {
      projectId: phase.projectId,
      id: { not: phase.id },
      isDeleted: false,
    },
    select: { id: true },
    orderBy: { sortOrder: SortOrder.asc },
  });
  const fallbackId = fallback?.id ?? null;
  const sortOrder = yield* piecesSortOrder(prisma, phase.projectId, fallbackId);
  const session = yield* getActiveSession();
  yield* prisma.$transaction(
    Effect.all([
      prisma.projectPiece.updateMany({
        where: { phaseId: phase.id, isDeleted: false },
        data: { phaseId: fallbackId, sortOrder },
      }),
      prisma.projectPhase.update({
        where: { id: phase.id },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy: session.userId,
        },
      }),
    ]),
  );
});

export const accessiblePiece = Effect.fn("accessiblePiece")(function* (
  prisma: PrismaService,
  pieceId: unknown,
) {
  const id = yield* Schema.decodeUnknown(PieceIdSchema)(pieceId);
  yield* Effect.annotateLogsScoped({ pieceId: id });
  const piece = yield* prisma.projectPiece.findUnique({
    where: { id },
    select: { id: true, projectId: true, phaseId: true },
  });
  if (!piece) {
    return yield* new Forbidden({});
  }
  yield* assertProjectAccess(prisma, piece.projectId);
  return piece;
});

export const deletePieceEffect = Effect.fn("deletePiece")(function* (
  prisma: PrismaService,
  pieceId: unknown,
) {
  const piece = yield* accessiblePiece(prisma, pieceId);
  const session = yield* getActiveSession();
  yield* prisma.projectPiece.update({
    where: { id: piece.id },
    data: { isDeleted: true, deletedAt: new Date(), deletedBy: session.userId },
  });
});

export const restorePieceEffect = Effect.fn("restorePiece")(function* (
  prisma: PrismaService,
  pieceId: unknown,
) {
  const piece = yield* accessiblePiece(prisma, pieceId);
  const phaseId = (yield* phaseBelongsTo(
    prisma,
    piece.projectId,
    piece.phaseId,
  ))
    ? piece.phaseId
    : null;
  yield* prisma.projectPiece.update({
    where: { id: piece.id },
    data: {
      phaseId,
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      sortOrder: yield* piecesSortOrder(prisma, piece.projectId, phaseId),
    },
  });
});

export const movePieceEffect = Effect.fn("movePiece")(function* (
  prisma: PrismaService,
  pieceId: unknown,
  phaseId: unknown,
) {
  const piece = yield* accessiblePiece(prisma, pieceId);
  const id = piece.id;
  const target = yield* Schema.decodeUnknown(Schema.NullOr(PhaseIdSchema))(
    phaseId,
  );
  yield* Effect.annotateLogsScoped({ phaseId: target });
  if (
    piece.phaseId === target ||
    !(yield* phaseBelongsTo(prisma, piece.projectId, target))
  ) {
    return;
  }
  yield* prisma.projectPiece.update({
    where: { id },
    data: {
      phaseId: target,
      sortOrder: yield* piecesSortOrder(prisma, piece.projectId, target),
    },
  });
});

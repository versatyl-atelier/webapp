import { Effect, Schema } from "effect";
import { NextRequest } from "next/server";

import {
  SEARCH_ERROR_STATUS,
  SEARCH_NO_STORE_HEADERS,
} from "@/constants/search";
import { searchEffect } from "@/effects/search";
import { PrismaService } from "@/generated/effect-prisma";
import {
  LoggingLayer,
  requestIdFromHeaders,
  withWideEvent,
} from "@/lib/logging";
import { PrismaLayer } from "@/lib/prisma";
import { SearchParamsSchema } from "@/schemas/search.schemas";

const errorResponse = (status: number) =>
  Response.json(null, { status, headers: SEARCH_NO_STORE_HEADERS });

export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams);
  return Effect.runPromise(
    withWideEvent(
      Effect.gen(function* () {
        const input = yield* Schema.decodeUnknown(SearchParamsSchema)(params);
        const prisma = yield* PrismaService;
        return yield* searchEffect(prisma, input);
      }),
      {
        message: "Search",
        kind: "read",
        requestId: requestIdFromHeaders(request.headers),
        name: searchEffect.name,
        defaultLogLevel: "Info",
        setLogLevel: ({ authorizationDropped }) => ({
          level: authorizationDropped > 0 ? "Warning" : "Info",
        }),
      },
    ).pipe(
      Effect.scoped,
      Effect.map(({ body }) =>
        Response.json(body, { headers: SEARCH_NO_STORE_HEADERS }),
      ),
      Effect.catchTags({
        ParseError: () =>
          Effect.succeed(errorResponse(SEARCH_ERROR_STATUS.badRequest)),
        SessionNotFound: () =>
          Effect.succeed(errorResponse(SEARCH_ERROR_STATUS.unauthorized)),
        PasswordChangeRequired: () =>
          Effect.succeed(errorResponse(SEARCH_ERROR_STATUS.forbidden)),
      }),
      Effect.catchAllCause(() =>
        Effect.succeed(errorResponse(SEARCH_ERROR_STATUS.error)),
      ),
      Effect.provide(PrismaLayer),
      Effect.provide(LoggingLayer),
    ),
  );
}

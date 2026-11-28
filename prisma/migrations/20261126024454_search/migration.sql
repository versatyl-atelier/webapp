-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- CreateEnum
CREATE TYPE "SearchKind" AS ENUM ('projet', 'employe', 'compte', 'tache', 'sousTache');

-- CreateTable
CREATE TABLE "searchDocuments" (
    "kind" "SearchKind" NOT NULL,
    "entityId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "document" tsvector NOT NULL,
    "projectId" TEXT,
    "date" DATE,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "isDone" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "searchDocuments_pkey" PRIMARY KEY ("kind","entityId")
);

-- CreateTable
CREATE TABLE "searchWords" (
    "word" TEXT NOT NULL,

    CONSTRAINT "searchWords_pkey" PRIMARY KEY ("word")
);

-- CreateIndex
CREATE INDEX "searchDocuments_document_idx" ON "searchDocuments" USING GIN ("document");

-- CreateIndex
CREATE INDEX "searchDocuments_projectId_idx" ON "searchDocuments"("projectId");

-- CreateIndex
CREATE INDEX "searchWords_word_idx" ON "searchWords" USING GIN ("word" gin_trgm_ops);

-- prisma/handwritten/search.sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_ts_config
    WHERE cfgname = 'search_french' AND cfgnamespace = to_regnamespace(current_schema())
  ) THEN
    CREATE TEXT SEARCH CONFIGURATION search_french (COPY = pg_catalog.french);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_ts_config
    WHERE cfgname = 'search_simple' AND cfgnamespace = to_regnamespace(current_schema())
  ) THEN
    CREATE TEXT SEARCH CONFIGURATION search_simple (COPY = pg_catalog.simple);
  END IF;
END
$$;

ALTER TEXT SEARCH CONFIGURATION search_french
  ALTER MAPPING FOR hword, hword_part, word WITH unaccent, french_stem;

ALTER TEXT SEARCH CONFIGURATION search_simple
  ALTER MAPPING FOR hword, hword_part, word WITH unaccent, simple;

CREATE OR REPLACE FUNCTION search_text(value text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$
  SELECT regexp_replace(value, '[[:punct:]]+', ' ', 'g')
$$;

CREATE OR REPLACE FUNCTION search_identifier_words(value text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$
  SELECT regexp_replace(value, '([a-z])([A-Z])', '\1 \2', 'g')
$$;

CREATE OR REPLACE FUNCTION search_document(kind "SearchKind", title text, subtitle text, body text)
RETURNS tsvector
LANGUAGE sql STABLE PARALLEL SAFE
AS $$
  SELECT setweight(to_tsvector('search_simple', search_text(title)), 'A')
      || setweight(to_tsvector('search_french', search_text(title)), 'A')
      || setweight(to_tsvector('search_simple', search_text(subtitle)), 'B')
      || setweight(to_tsvector('search_french', search_text(subtitle)), 'B')
      || setweight(to_tsvector('search_french', search_text(concat_ws(' ', search_identifier_words(kind::text), body))), 'C')
$$;

CREATE OR REPLACE FUNCTION search_words(title text, subtitle text, body text)
RETURNS SETOF text
LANGUAGE sql STABLE PARALLEL SAFE
AS $$
  SELECT lexeme FROM unnest(to_tsvector('search_simple', search_text(concat_ws(' ', title, subtitle, body))))
$$;

CREATE OR REPLACE FUNCTION search_sources(only_kind "SearchKind" DEFAULT NULL, only_ids text[] DEFAULT NULL)
RETURNS TABLE (
  kind "SearchKind",
  "entityId" text,
  title text,
  subtitle text,
  body text,
  "projectId" text,
  date date,
  "isArchived" boolean,
  "isDone" boolean,
  "updatedAt" timestamp(3)
)
LANGUAGE sql STABLE
AS $$
  SELECT
    'projet'::"SearchKind",
    p.id,
    p.name,
    '',
    concat_ws(' ', p.address, search_identifier_words(p.stage::text)),
    p.id,
    NULL::date,
    p."isDeleted",
    p.stage IS NOT DISTINCT FROM 'termine',
    p."updatedAt"
  FROM projects p
  WHERE (only_kind IS NULL OR only_kind = 'projet')
    AND (only_ids IS NULL OR p.id = ANY (only_ids))
  UNION ALL
  SELECT 'employe', e.id::text, e.name, '', '', NULL, NULL, e."isDeleted", false, e."updatedAt"
  FROM employees e
  WHERE (only_kind IS NULL OR only_kind = 'employe')
    AND (only_ids IS NULL OR e.id::text = ANY (only_ids))
  UNION ALL
  SELECT 'compte', u.id, u.name, u.email, '', NULL, NULL, coalesce(u.banned, false), false, u."updatedAt"
  FROM users u
  WHERE (only_kind IS NULL OR only_kind = 'compte')
    AND (only_ids IS NULL OR u.id = ANY (only_ids))
  UNION ALL
  SELECT 'tache', t.id::text, t.name, '', '', NULL, NULL, t."isDeleted", false, t."updatedAt"
  FROM tasks t
  WHERE (only_kind IS NULL OR only_kind = 'tache')
    AND (only_ids IS NULL OR t.id::text = ANY (only_ids))
  UNION ALL
  SELECT 'sousTache', s.id, s.name, '', '', NULL, NULL, s."isDeleted", false, s."updatedAt"
  FROM subtasks s
  WHERE (only_kind IS NULL OR only_kind = 'sousTache')
    AND (only_ids IS NULL OR s.id = ANY (only_ids))
$$;

CREATE OR REPLACE FUNCTION search_refresh(only_kind "SearchKind" DEFAULT NULL, only_ids text[] DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM "searchDocuments" d
  WHERE (only_kind IS NULL OR d.kind = only_kind)
    AND (only_ids IS NULL OR d."entityId" = ANY (only_ids))
    AND NOT EXISTS (
      SELECT 1 FROM search_sources(only_kind, only_ids) s
      WHERE s.kind = d.kind AND s."entityId" = d."entityId"
    );

  INSERT INTO "searchDocuments" (
    kind, "entityId", title, subtitle, body, document,
    "projectId", date, "isArchived", "isDone", "updatedAt"
  )
  SELECT
    s.kind, s."entityId", s.title, s.subtitle, s.body, search_document(s.kind, s.title, s.subtitle, s.body),
    s."projectId", s.date, s."isArchived", s."isDone", s."updatedAt"
  FROM search_sources(only_kind, only_ids) s
  ON CONFLICT (kind, "entityId") DO UPDATE SET
    title = EXCLUDED.title,
    subtitle = EXCLUDED.subtitle,
    body = EXCLUDED.body,
    document = EXCLUDED.document,
    "projectId" = EXCLUDED."projectId",
    date = EXCLUDED.date,
    "isArchived" = EXCLUDED."isArchived",
    "isDone" = EXCLUDED."isDone",
    "updatedAt" = EXCLUDED."updatedAt";

  INSERT INTO "searchWords" (word)
  SELECT DISTINCT w.word
  FROM search_sources(only_kind, only_ids) s,
    search_words(s.title, s.subtitle, s.body) AS w(word)
  ORDER BY w.word
  ON CONFLICT (word) DO NOTHING;
END
$$;

CREATE OR REPLACE FUNCTION search_index_row()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  ids text[] := '{}';
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    ids := ids || OLD.id::text;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    ids := ids || NEW.id::text;
  END IF;
  PERFORM search_refresh(TG_ARGV[0]::"SearchKind", ids);
  RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION search_clear()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM "searchDocuments" WHERE kind = TG_ARGV[0]::"SearchKind";
  RETURN NULL;
END
$$;

DROP TRIGGER IF EXISTS search_index ON projects;
CREATE TRIGGER search_index
  AFTER INSERT OR UPDATE OR DELETE ON projects
  FOR EACH ROW EXECUTE FUNCTION search_index_row('projet');

DROP TRIGGER IF EXISTS search_clear ON projects;
CREATE TRIGGER search_clear
  AFTER TRUNCATE ON projects
  FOR EACH STATEMENT EXECUTE FUNCTION search_clear('projet');

DROP TRIGGER IF EXISTS search_index ON employees;
CREATE TRIGGER search_index
  AFTER INSERT OR UPDATE OR DELETE ON employees
  FOR EACH ROW EXECUTE FUNCTION search_index_row('employe');

DROP TRIGGER IF EXISTS search_clear ON employees;
CREATE TRIGGER search_clear
  AFTER TRUNCATE ON employees
  FOR EACH STATEMENT EXECUTE FUNCTION search_clear('employe');

DROP TRIGGER IF EXISTS search_index ON users;
CREATE TRIGGER search_index
  AFTER INSERT OR UPDATE OR DELETE ON users
  FOR EACH ROW EXECUTE FUNCTION search_index_row('compte');

DROP TRIGGER IF EXISTS search_clear ON users;
CREATE TRIGGER search_clear
  AFTER TRUNCATE ON users
  FOR EACH STATEMENT EXECUTE FUNCTION search_clear('compte');

DROP TRIGGER IF EXISTS search_index ON tasks;
CREATE TRIGGER search_index
  AFTER INSERT OR UPDATE OR DELETE ON tasks
  FOR EACH ROW EXECUTE FUNCTION search_index_row('tache');

DROP TRIGGER IF EXISTS search_clear ON tasks;
CREATE TRIGGER search_clear
  AFTER TRUNCATE ON tasks
  FOR EACH STATEMENT EXECUTE FUNCTION search_clear('tache');

DROP TRIGGER IF EXISTS search_index ON subtasks;
CREATE TRIGGER search_index
  AFTER INSERT OR UPDATE OR DELETE ON subtasks
  FOR EACH ROW EXECUTE FUNCTION search_index_row('sousTache');

DROP TRIGGER IF EXISTS search_clear ON subtasks;
CREATE TRIGGER search_clear
  AFTER TRUNCATE ON subtasks
  FOR EACH STATEMENT EXECUTE FUNCTION search_clear('sousTache');

CREATE OR REPLACE FUNCTION rebuild_search_documents()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM "searchWords";
  PERFORM search_refresh();
END
$$;

-- Backfill
SELECT rebuild_search_documents();

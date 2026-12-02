CREATE SEQUENCE "order_positions_ID_PZK_seq"
    AS BIGINT
    START WITH 1
    INCREMENT BY 1
    MINVALUE 1
    MAXVALUE 9007199254740991
    CACHE 1
    NO CYCLE;

CREATE TABLE "order_positions" (
    "ID_PZK" BIGINT NOT NULL,
    "kind" TEXT NOT NULL,
    "ruryOrderId" TEXT,
    "studnieOrderId" TEXT,
    "sourceKey" TEXT,
    "ordinal" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "order_positions_pkey" PRIMARY KEY ("ID_PZK"),
    CONSTRAINT "uq_order_positions_id_kind" UNIQUE ("ID_PZK", "kind"),
    CONSTRAINT "order_positions_kind_header_check" CHECK (
        ("kind" = 'rury' AND "ruryOrderId" IS NOT NULL AND "studnieOrderId" IS NULL)
        OR
        ("kind" = 'studnie' AND "ruryOrderId" IS NULL AND "studnieOrderId" IS NOT NULL)
    ),
    CONSTRAINT "order_positions_ruryOrderId_fkey"
        FOREIGN KEY ("ruryOrderId") REFERENCES "orders_rury_rel" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_positions_studnieOrderId_fkey"
        FOREIGN KEY ("studnieOrderId") REFERENCES "orders_studnie_rel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER SEQUENCE "order_positions_ID_PZK_seq" OWNED BY "order_positions"."ID_PZK";

CREATE INDEX "idx_order_positions_rury_header" ON "order_positions" ("ruryOrderId");
CREATE INDEX "idx_order_positions_studnie_header" ON "order_positions" ("studnieOrderId");
CREATE INDEX "idx_order_positions_rury_order" ON "order_positions" ("ruryOrderId", "ordinal");
CREATE INDEX "idx_order_positions_studnie_order" ON "order_positions" ("studnieOrderId", "ordinal");
CREATE UNIQUE INDEX "uq_order_positions_rury_source_key"
    ON "order_positions" ("ruryOrderId", "sourceKey");
CREATE UNIQUE INDEX "uq_order_positions_studnie_source_key"
    ON "order_positions" ("studnieOrderId", "sourceKey");

CREATE FUNCTION "assign_order_position_id"() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW."ID_PZK" := nextval('"order_positions_ID_PZK_seq"'::regclass);
    RETURN NEW;
END;
$$;

CREATE TRIGGER "order_positions_allocate_id"
BEFORE INSERT ON "order_positions"
FOR EACH ROW EXECUTE FUNCTION "assign_order_position_id"();

CREATE FUNCTION "prevent_order_position_identity_change"() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW."ID_PZK" IS DISTINCT FROM OLD."ID_PZK"
        OR NEW."kind" IS DISTINCT FROM OLD."kind" THEN
        RAISE EXCEPTION 'Order position identity is immutable'
            USING ERRCODE = '23514', CONSTRAINT = 'order_positions_identity_immutable';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "order_positions_identity_immutable"
BEFORE UPDATE OF "ID_PZK", "kind" ON "order_positions"
FOR EACH ROW EXECUTE FUNCTION "prevent_order_position_identity_change"();

CREATE TABLE "rury_order_positions" (
    "ID_PZK" BIGINT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'rury',
    CONSTRAINT "rury_order_positions_pkey" PRIMARY KEY ("ID_PZK"),
    CONSTRAINT "rury_order_positions_kind_check" CHECK ("kind" = 'rury'),
    CONSTRAINT "rury_order_positions_ID_PZK_kind_fkey"
        FOREIGN KEY ("ID_PZK", "kind")
        REFERENCES "order_positions" ("ID_PZK", "kind")
        ON DELETE CASCADE ON UPDATE CASCADE
        DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE "studnie_order_positions" (
    "ID_PZK" BIGINT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'studnie',
    CONSTRAINT "studnie_order_positions_pkey" PRIMARY KEY ("ID_PZK"),
    CONSTRAINT "studnie_order_positions_kind_check" CHECK ("kind" = 'studnie'),
    CONSTRAINT "studnie_order_positions_ID_PZK_kind_fkey"
        FOREIGN KEY ("ID_PZK", "kind")
        REFERENCES "order_positions" ("ID_PZK", "kind")
        ON DELETE CASCADE ON UPDATE CASCADE
        DEFERRABLE INITIALLY DEFERRED
);

CREATE FUNCTION "assert_order_position_complete"() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    position_id BIGINT;
    position_kind TEXT;
    has_rury_detail BOOLEAN;
    has_studnie_detail BOOLEAN;
BEGIN
    IF TG_OP = 'DELETE' THEN
        position_id := OLD."ID_PZK";
    ELSE
        position_id := NEW."ID_PZK";
    END IF;

    SELECT "kind" INTO position_kind
    FROM "order_positions"
    WHERE "ID_PZK" = position_id;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM "rury_order_positions" WHERE "ID_PZK" = position_id
    ) INTO has_rury_detail;
    SELECT EXISTS (
        SELECT 1 FROM "studnie_order_positions" WHERE "ID_PZK" = position_id
    ) INTO has_studnie_detail;

    IF NOT (
        (position_kind = 'rury' AND has_rury_detail AND NOT has_studnie_detail)
        OR
        (position_kind = 'studnie' AND NOT has_rury_detail AND has_studnie_detail)
    ) THEN
        RAISE EXCEPTION 'Order position % is missing its matching detail row', position_id
            USING ERRCODE = '23514', CONSTRAINT = 'order_positions_complete_detail_check';
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "order_positions_complete_parent"
AFTER INSERT OR UPDATE OR DELETE ON "order_positions"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "assert_order_position_complete"();

CREATE CONSTRAINT TRIGGER "rury_order_positions_complete_detail"
AFTER INSERT OR UPDATE OR DELETE ON "rury_order_positions"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "assert_order_position_complete"();

CREATE CONSTRAINT TRIGGER "studnie_order_positions_complete_detail"
AFTER INSERT OR UPDATE OR DELETE ON "studnie_order_positions"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "assert_order_position_complete"();

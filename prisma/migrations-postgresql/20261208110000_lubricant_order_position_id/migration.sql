ALTER TABLE "order_positions"
    DROP CONSTRAINT "order_positions_kind_header_check";

ALTER TABLE "order_positions"
    ADD CONSTRAINT "order_positions_kind_header_check" CHECK (
        ("kind" = 'rury' AND "ruryOrderId" IS NOT NULL AND "studnieOrderId" IS NULL)
        OR
        ("kind" = 'studnie' AND "ruryOrderId" IS NULL AND "studnieOrderId" IS NOT NULL)
        OR
        ("kind" = 'lubricant' AND num_nonnulls("ruryOrderId", "studnieOrderId") = 1)
    );

CREATE UNIQUE INDEX "uq_order_positions_rury_lubricant"
    ON "order_positions" ("ruryOrderId")
    WHERE "kind" = 'lubricant' AND "ruryOrderId" IS NOT NULL;
CREATE UNIQUE INDEX "uq_order_positions_studnie_lubricant"
    ON "order_positions" ("studnieOrderId")
    WHERE "kind" = 'lubricant' AND "studnieOrderId" IS NOT NULL;

CREATE TABLE "lubricant_order_positions" (
    "ID_PZK" BIGINT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'lubricant',
    CONSTRAINT "lubricant_order_positions_pkey" PRIMARY KEY ("ID_PZK"),
    CONSTRAINT "lubricant_order_positions_kind_check" CHECK ("kind" = 'lubricant'),
    CONSTRAINT "lubricant_order_positions_ID_PZK_kind_fkey"
        FOREIGN KEY ("ID_PZK", "kind")
        REFERENCES "order_positions" ("ID_PZK", "kind")
        ON DELETE CASCADE ON UPDATE CASCADE
        DEFERRABLE INITIALLY DEFERRED
);

CREATE OR REPLACE FUNCTION "assert_order_position_complete"() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    position_id BIGINT;
    position_kind TEXT;
    has_rury_detail BOOLEAN;
    has_studnie_detail BOOLEAN;
    has_lubricant_detail BOOLEAN;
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
    SELECT EXISTS (
        SELECT 1 FROM "lubricant_order_positions" WHERE "ID_PZK" = position_id
    ) INTO has_lubricant_detail;

    IF NOT (
        (position_kind = 'rury' AND has_rury_detail AND NOT has_studnie_detail AND NOT has_lubricant_detail)
        OR
        (position_kind = 'studnie' AND NOT has_rury_detail AND has_studnie_detail AND NOT has_lubricant_detail)
        OR
        (position_kind = 'lubricant' AND NOT has_rury_detail AND NOT has_studnie_detail AND has_lubricant_detail)
    ) THEN
        RAISE EXCEPTION 'Order position % is missing its matching detail row', position_id
            USING ERRCODE = '23514', CONSTRAINT = 'order_positions_complete_detail_check';
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "lubricant_order_positions_complete_detail"
AFTER INSERT OR UPDATE OR DELETE ON "lubricant_order_positions"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "assert_order_position_complete"();

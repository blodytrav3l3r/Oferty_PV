ALTER TABLE "order_positions"
    ADD CONSTRAINT "uq_order_positions_studnie_identity"
    UNIQUE ("ID_PZK", "studnieOrderId", "sourceKey");

ALTER TABLE "production_orders_rel"
    ADD COLUMN "ID_PZK" BIGINT;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "production_orders_rel" p
        LEFT JOIN "order_positions" op
          ON op."kind" = 'studnie'
         AND op."studnieOrderId" = p."orderId"
         AND op."sourceKey" = p."wellId"
        WHERE NULLIF(p."orderId", '') IS NOT NULL
          AND op."ID_PZK" IS NULL
    ) THEN
        RAISE EXCEPTION 'Cannot map every production order to one customer well position';
    END IF;
END;
$$;

UPDATE "production_orders_rel" p
SET "ID_PZK" = op."ID_PZK"
FROM "order_positions" op
WHERE op."kind" = 'studnie'
  AND op."studnieOrderId" = p."orderId"
  AND op."sourceKey" = p."wellId"
  AND NULLIF(p."orderId", '') IS NOT NULL;

ALTER TABLE "production_orders_rel"
    ADD CONSTRAINT "production_orders_rel_ID_PZK_requires_order_well_check"
    CHECK (
        (
            "ID_PZK" IS NULL
            AND (NULLIF("orderId", '') IS NULL OR NULLIF("wellId", '') IS NULL)
        )
        OR
        (
            "ID_PZK" IS NOT NULL
            AND NULLIF("orderId", '') IS NOT NULL
            AND NULLIF("wellId", '') IS NOT NULL
        )
    );

ALTER TABLE "production_orders_rel"
    ADD CONSTRAINT "production_orders_rel_ID_PZK_orderId_wellId_fkey"
    FOREIGN KEY ("ID_PZK", "orderId", "wellId")
    REFERENCES "order_positions" ("ID_PZK", "studnieOrderId", "sourceKey")
    ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE INDEX "idx_production_orders_rel_position_fk"
    ON "production_orders_rel" ("ID_PZK", "orderId", "wellId");

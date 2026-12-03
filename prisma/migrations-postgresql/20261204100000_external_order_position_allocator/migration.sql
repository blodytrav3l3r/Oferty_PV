DROP TRIGGER "order_positions_allocate_id" ON "order_positions";
DROP FUNCTION "assign_order_position_id"();

ALTER TABLE "order_positions"
    ALTER COLUMN "ID_PZK" DROP DEFAULT;

ALTER TABLE "order_positions"
    ADD CONSTRAINT "order_positions_id_pzk_safe_integer_check"
    CHECK ("ID_PZK" BETWEEN 1 AND 9007199254740991);

COMMENT ON SEQUENCE "order_positions_ID_PZK_seq"
    IS 'Legacy high-water source used only to initialize the independent ID_PZK allocator; never allocate runtime IDs here.';

ALTER TABLE "offers_rel"
    ADD COLUMN "lubricantVersionId" TEXT;

CREATE INDEX "idx_offers_lubricantversion"
    ON "offers_rel"("lubricantVersionId");

ALTER TABLE "offers_rel"
    ADD CONSTRAINT "offers_rel_lubricantVersionId_fkey"
    FOREIGN KEY ("lubricantVersionId") REFERENCES "PricelistVersion"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "offers_studnie_rel"
    ADD COLUMN "lubricantVersionId" TEXT;

CREATE INDEX "idx_offersstud_lubricantversion"
    ON "offers_studnie_rel"("lubricantVersionId");

ALTER TABLE "offers_studnie_rel"
    ADD CONSTRAINT "offers_studnie_rel_lubricantVersionId_fkey"
    FOREIGN KEY ("lubricantVersionId") REFERENCES "PricelistVersion"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

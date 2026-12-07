ALTER TABLE "PricelistItemStudnie"
    ADD COLUMN "sealTypeId" TEXT;

CREATE TABLE "pricelist_item_lubricant" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "pricePerKg" DECIMAL(18,2) NOT NULL,
    "packageKg" INTEGER NOT NULL,
    "rates" JSONB NOT NULL,
    "qualifyingSealTypes" JSONB NOT NULL,
    CONSTRAINT "pricelist_item_lubricant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pricelist_item_lubricant_price_per_kg_check" CHECK ("pricePerKg" >= 0),
    CONSTRAINT "pricelist_item_lubricant_package_kg_check" CHECK ("packageKg" > 0),
    CONSTRAINT "pricelist_item_lubricant_versionId_key" UNIQUE ("versionId"),
    CONSTRAINT "pricelist_item_lubricant_versionId_fkey"
        FOREIGN KEY ("versionId") REFERENCES "PricelistVersion" ("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE "studnie_order_positions"
    ADD COLUMN "configState" TEXT NOT NULL DEFAULT 'missing',
    ADD COLUMN "transitionsState" TEXT NOT NULL DEFAULT 'missing',
    ADD CONSTRAINT "studnie_order_positions_config_state_check"
        CHECK ("configState" IN ('missing', 'null', 'array')),
    ADD CONSTRAINT "studnie_order_positions_transitions_state_check"
        CHECK ("transitionsState" IN ('missing', 'null', 'array'));

CREATE TABLE "studnie_order_position_configs" (
    "ID_PZK" BIGINT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "productId" TEXT,
    "quantity" DECIMAL(65, 30),
    "frozenPrice" DECIMAL(18, 2),
    "frozenPriceBase" DECIMAL(18, 2),
    "frozenStandalonePrice" DECIMAL(18, 2),
    "frozenName" TEXT,
    "disablePehd" BOOLEAN,
    "disablePreco" BOOLEAN,
    "isPsiaBuda" BOOLEAN,
    "autoAdded" BOOLEAN,
    "height" DECIMAL(65, 30),
    "addedAt" BIGINT,
    "elementId" TEXT,
    "fieldPresence" TEXT[] NOT NULL DEFAULT '{}',
    CONSTRAINT "studnie_order_position_configs_pkey" PRIMARY KEY ("ID_PZK", "ordinal"),
    CONSTRAINT "studnie_order_position_configs_ordinal_check" CHECK ("ordinal" >= 0),
    CONSTRAINT "studnie_order_position_configs_ID_PZK_fkey"
        FOREIGN KEY ("ID_PZK") REFERENCES "studnie_order_positions" ("ID_PZK")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "studnie_order_position_transitions" (
    "ID_PZK" BIGINT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "productId" TEXT,
    "dnText" TEXT,
    "dnType" TEXT,
    "rzednaWlaczenia" DECIMAL(65, 30),
    "rzednaWlaczeniaText" TEXT,
    "rzednaWlaczeniaType" TEXT,
    "angle" DECIMAL(65, 30),
    "angleExecution" DECIMAL(65, 30),
    "angleGony" DECIMAL(65, 30),
    "angleGonyText" TEXT,
    "angleGonyType" TEXT,
    "flowType" TEXT,
    "doplata" DECIMAL(18, 2),
    "frozenPrice" DECIMAL(18, 2),
    "frozenPriceBase" DECIMAL(18, 2),
    "frozenName" TEXT,
    "frozenDrillingPrice" DECIMAL(18, 2),
    "frozenDrillingName" TEXT,
    "frozenDrillingDn" DECIMAL(65, 30),
    "frozenDrillingDnText" TEXT,
    "frozenDrillingDnType" TEXT,
    "frozenTransitionPrice" DECIMAL(18, 2),
    "katWlaczeniaText" TEXT,
    "katWlaczeniaType" TEXT,
    "isCustom" BOOLEAN,
    "customName" TEXT,
    "customPrice" DECIMAL(18, 2),
    "customWeight" DECIMAL(65, 30),
    "customTypeId" TEXT,
    "zapasDol" DECIMAL(65, 30),
    "zapasGora" DECIMAL(65, 30),
    "zapasDolMin" DECIMAL(65, 30),
    "zapasGoraMin" DECIMAL(65, 30),
    "transitionId" TEXT,
    "displayIndex" INTEGER,
    "tempCategory" TEXT,
    "spadekKineta" DECIMAL(65, 30),
    "spadekMufa" DECIMAL(65, 30),
    "fieldPresence" TEXT[] NOT NULL DEFAULT '{}',
    CONSTRAINT "studnie_order_position_transitions_pkey" PRIMARY KEY ("ID_PZK", "ordinal"),
    CONSTRAINT "studnie_order_position_transitions_ordinal_check" CHECK ("ordinal" >= 0),
    CONSTRAINT "studnie_order_position_transitions_dn_type_check"
        CHECK ("dnType" IS NULL OR "dnType" IN ('number', 'string')),
    CONSTRAINT "studnie_order_position_transitions_rzedna_type_check"
        CHECK (
            ("rzednaWlaczeniaType" IS NULL AND "rzednaWlaczenia" IS NULL AND "rzednaWlaczeniaText" IS NULL)
            OR ("rzednaWlaczeniaType" = 'number' AND "rzednaWlaczenia" IS NOT NULL AND "rzednaWlaczeniaText" IS NULL)
            OR ("rzednaWlaczeniaType" = 'string' AND "rzednaWlaczenia" IS NULL AND "rzednaWlaczeniaText" IS NOT NULL)
        ),
    CONSTRAINT "studnie_order_position_transitions_angle_gony_type_check"
        CHECK (
            ("angleGonyType" IS NULL AND "angleGony" IS NULL AND "angleGonyText" IS NULL)
            OR ("angleGonyType" = 'number' AND "angleGony" IS NOT NULL AND "angleGonyText" IS NULL)
            OR ("angleGonyType" = 'string' AND "angleGony" IS NULL AND "angleGonyText" IS NOT NULL)
        ),
    CONSTRAINT "studnie_order_position_transitions_frozen_drilling_dn_type_check"
        CHECK (
            ("frozenDrillingDnType" IS NULL AND "frozenDrillingDn" IS NULL AND "frozenDrillingDnText" IS NULL)
            OR ("frozenDrillingDnType" = 'number' AND "frozenDrillingDn" IS NOT NULL AND "frozenDrillingDnText" IS NULL)
            OR ("frozenDrillingDnType" = 'string' AND "frozenDrillingDn" IS NULL AND "frozenDrillingDnText" IS NOT NULL)
        ),
    CONSTRAINT "studnie_order_position_transitions_kat_type_check"
        CHECK ("katWlaczeniaType" IS NULL OR "katWlaczeniaType" IN ('number', 'string')),
    CONSTRAINT "studnie_order_position_transitions_ID_PZK_fkey"
        FOREIGN KEY ("ID_PZK") REFERENCES "studnie_order_positions" ("ID_PZK")
        ON DELETE CASCADE ON UPDATE CASCADE
);

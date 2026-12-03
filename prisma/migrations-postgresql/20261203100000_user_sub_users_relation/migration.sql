CREATE TABLE "user_sub_users" (
    "parentUserId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "subUserId" TEXT NOT NULL,
    CONSTRAINT "user_sub_users_pkey" PRIMARY KEY ("parentUserId", "ordinal"),
    CONSTRAINT "user_sub_users_ordinal_check" CHECK ("ordinal" >= 0),
    CONSTRAINT "user_sub_users_parentUserId_fkey"
        FOREIGN KEY ("parentUserId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_user_sub_users_sub_user_id" ON "user_sub_users" ("subUserId");

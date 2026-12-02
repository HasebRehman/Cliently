CREATE TABLE "profile_avatars" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "data" BYTEA NOT NULL,
  CONSTRAINT "profile_avatars_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "profile_avatars_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "profile_avatars_userId_key" ON "profile_avatars"("userId");

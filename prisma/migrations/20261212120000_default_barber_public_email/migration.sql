-- Preserve designated public addresses and anonymized/deleted accounts.
-- Login email changes are not currently supported, so User.email is the
-- sign-up address for existing non-deleted accounts.
UPDATE "Barber" AS barber
SET "publicEmail" = account."email"
FROM "User" AS account
WHERE barber."userId" = account."id"
  AND barber."publicEmail" IS NULL
  AND account."deletedAt" IS NULL;

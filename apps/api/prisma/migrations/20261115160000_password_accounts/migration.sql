-- Password accounts (PBI-25) and one device key per device instead of one per account, so logging in on a second
-- device does not log out the first. Existing device keys are moved, so no guest loses their account.

-- CreateTable
CREATE TABLE "device_keys" (
    "hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "device_keys_pkey" PRIMARY KEY ("hash")
);

-- Move the keys of the existing accounts
INSERT INTO "device_keys" ("hash", "user_id", "created_at")
SELECT "device_key_hash", "id", "created_at" FROM "users" WHERE "device_key_hash" IS NOT NULL;

-- DropIndex
DROP INDEX "users_device_key_hash_key";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "device_key_hash",
ADD COLUMN     "email" TEXT,
ADD COLUMN     "password_hash" TEXT,
ADD COLUMN     "username" TEXT,
ADD COLUMN     "username_key" TEXT;

-- CreateIndex
CREATE INDEX "device_keys_user_id_idx" ON "device_keys"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key_key" ON "users"("username_key");

-- AddForeignKey
ALTER TABLE "device_keys" ADD CONSTRAINT "device_keys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "active_session_id" UUID,
ADD COLUMN     "device_key_hash" TEXT,
ADD COLUMN     "guest" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE UNIQUE INDEX "users_device_key_hash_key" ON "users"("device_key_hash");


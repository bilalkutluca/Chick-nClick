-- AlterTable
ALTER TABLE "users" ADD COLUMN     "flagged_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "flag_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "save_version" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "details" JSONB NOT NULL,

    CONSTRAINT "flag_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "flag_logs_user_id_idx" ON "flag_logs"("user_id");

-- CreateIndex
CREATE INDEX "flag_logs_created_at_idx" ON "flag_logs"("created_at" DESC);

-- AddForeignKey
ALTER TABLE "flag_logs" ADD CONSTRAINT "flag_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

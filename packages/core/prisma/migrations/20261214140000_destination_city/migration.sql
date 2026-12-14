-- CreateTable: 目的地城市字典（后台单独维护，美国同城卡派等场景使用）
CREATE TABLE "DestinationCity" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DestinationCity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DestinationCity_name_key" ON "DestinationCity"("name");
CREATE INDEX "DestinationCity_active_idx" ON "DestinationCity"("active");

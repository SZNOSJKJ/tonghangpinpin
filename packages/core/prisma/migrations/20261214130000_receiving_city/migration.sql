-- CreateTable: 货代收货城市字典（后台维护）
CREATE TABLE "ReceivingCity" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReceivingCity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReceivingCity_name_key" ON "ReceivingCity"("name");
CREATE INDEX "ReceivingCity_active_idx" ON "ReceivingCity"("active");

-- 渠道的收货城市改指向新字典
ALTER TABLE "Channel" DROP CONSTRAINT IF EXISTS "Channel_receivingCityId_fkey";
ALTER TABLE "Channel" ADD CONSTRAINT "Channel_receivingCityId_fkey" FOREIGN KEY ("receivingCityId") REFERENCES "ReceivingCity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

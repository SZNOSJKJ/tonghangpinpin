-- 发布货件字段调整：新增货代收货城市 / 目的地城市，体积重改为直接填报
ALTER TABLE "Shipment" ADD COLUMN "receivingCityId" TEXT;
ALTER TABLE "Shipment" ADD COLUMN "destinationCity" TEXT;

-- 起运城市、长宽高、计划发运日期不再必填，仅为兼容旧数据保留
ALTER TABLE "Shipment" ALTER COLUMN "originCityId" DROP NOT NULL;
ALTER TABLE "Shipment" ALTER COLUMN "lengthCm" DROP NOT NULL;
ALTER TABLE "Shipment" ALTER COLUMN "widthCm" DROP NOT NULL;
ALTER TABLE "Shipment" ALTER COLUMN "heightCm" DROP NOT NULL;
ALTER TABLE "Shipment" ALTER COLUMN "departDate" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "Shipment_receivingCityId_idx" ON "Shipment"("receivingCityId");

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_receivingCityId_fkey" FOREIGN KEY ("receivingCityId") REFERENCES "ReceivingCity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 拼单记录起运城市改为可空：新流程以货代收货城市为准
ALTER TABLE "Match" ALTER COLUMN "originCityId" DROP NOT NULL;

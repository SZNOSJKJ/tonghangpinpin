-- AlterTable: 渠道增加货代收货城市与目的地港口
ALTER TABLE "Channel" ADD COLUMN     "receivingCityId" TEXT;
ALTER TABLE "Channel" ADD COLUMN     "destinationPortId" TEXT;

-- CreateIndex
CREATE INDEX "Channel_receivingCityId_idx" ON "Channel"("receivingCityId");
CREATE INDEX "Channel_destinationPortId_idx" ON "Channel"("destinationPortId");

-- AddForeignKey
ALTER TABLE "Channel" ADD CONSTRAINT "Channel_receivingCityId_fkey" FOREIGN KEY ("receivingCityId") REFERENCES "OriginCity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Channel" ADD CONSTRAINT "Channel_destinationPortId_fkey" FOREIGN KEY ("destinationPortId") REFERENCES "Port"("id") ON DELETE SET NULL ON UPDATE CASCADE;

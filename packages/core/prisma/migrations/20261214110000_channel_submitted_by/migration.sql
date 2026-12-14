-- AlterTable: 渠道增加创建人，用于卖家自建渠道的归属与筛选联动
ALTER TABLE "Channel" ADD COLUMN     "submittedBy" TEXT;

-- CreateIndex
CREATE INDEX "Channel_submittedBy_idx" ON "Channel"("submittedBy");

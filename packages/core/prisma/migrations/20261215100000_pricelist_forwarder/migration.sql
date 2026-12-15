-- 价格表改为按代理上传，渠道在运营审核时关联
ALTER TABLE "PriceList" ADD COLUMN "forwarderId" TEXT;
ALTER TABLE "PriceList" ADD CONSTRAINT "PriceList_forwarderId_fkey" FOREIGN KEY ("forwarderId") REFERENCES "Forwarder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

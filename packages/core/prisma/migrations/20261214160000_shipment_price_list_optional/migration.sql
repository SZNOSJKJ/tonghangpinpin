-- 发布货件不再以价格表为准入条件：价格表仅为记录，允许为空
ALTER TABLE "Shipment" ALTER COLUMN "priceListId" DROP NOT NULL;

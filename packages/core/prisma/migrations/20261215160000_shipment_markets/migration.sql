-- 拼单广场类目推送：货件可指定可见类目（可多选），空数组表示全部类目可见
CREATE TYPE "MarketType" AS ENUM ('STANDARD', 'US_SAME_CITY', 'AMAZON_FAST', 'EXPRESS_FIRST_LEG');

ALTER TABLE "Shipment"
ADD COLUMN "markets" "MarketType"[] NOT NULL DEFAULT ARRAY[]::"MarketType"[];

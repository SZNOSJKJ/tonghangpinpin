-- 存量价格表补齐代理：按已关联渠道的货代回填
UPDATE "PriceList" p
SET "forwarderId" = c."forwarderId"
FROM "Channel" c
WHERE p."channelId" = c."id" AND p."forwarderId" IS NULL;

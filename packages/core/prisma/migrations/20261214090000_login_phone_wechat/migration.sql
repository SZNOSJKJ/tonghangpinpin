-- AlterTable: 支持微信 / 手机号登录
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "User" ALTER COLUMN "password" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN     "phone" TEXT;
ALTER TABLE "User" ADD COLUMN     "wechatOpenId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE UNIQUE INDEX "User_wechatOpenId_key" ON "User"("wechatOpenId");

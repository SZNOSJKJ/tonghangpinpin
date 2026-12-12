-- CreateEnum
CREATE TYPE "MatchType" AS ENUM ('STANDARD', 'US_SAME_CITY');

-- AlterEnum
ALTER TYPE "PayType" ADD VALUE 'LAST_MILE';

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "matchType" "MatchType" NOT NULL DEFAULT 'STANDARD';

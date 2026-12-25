-- CreateEnum
CREATE TYPE "EventPlan" AS ENUM ('FREE', 'STANDARD', 'LARGE');

-- AlterTable
ALTER TABLE "events" ADD COLUMN     "plan" "EventPlan" NOT NULL DEFAULT 'FREE';

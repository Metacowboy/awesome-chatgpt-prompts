-- Allow multiple votes per user and prompt (admins can upvote a prompt up to 5x per day)
ALTER TABLE "prompt_votes" DROP CONSTRAINT "prompt_votes_pkey";
ALTER TABLE "prompt_votes" ADD COLUMN "id" TEXT;
UPDATE "prompt_votes" SET "id" = gen_random_uuid()::text WHERE "id" IS NULL;
ALTER TABLE "prompt_votes" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "prompt_votes" ADD CONSTRAINT "prompt_votes_pkey" PRIMARY KEY ("id");
CREATE INDEX "prompt_votes_userId_promptId_idx" ON "prompt_votes"("userId", "promptId");

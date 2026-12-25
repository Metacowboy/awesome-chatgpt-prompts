-- Reference images for I2V prompts (up to 30 per prompt)
ALTER TABLE "prompts" ADD COLUMN "referenceImages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

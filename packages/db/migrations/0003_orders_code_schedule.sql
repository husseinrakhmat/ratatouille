ALTER TABLE "orders" ADD COLUMN "public_code" text NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "scheduled_for" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_public_code_unique" UNIQUE("public_code");
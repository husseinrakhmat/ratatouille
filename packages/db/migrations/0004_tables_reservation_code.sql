ALTER TABLE "dining_tables" ADD COLUMN "number" integer;--> statement-breakpoint
ALTER TABLE "dining_tables" ADD COLUMN "zone" text DEFAULT 'center' NOT NULL;--> statement-breakpoint
ALTER TABLE "dining_tables" ADD COLUMN "shape" text DEFAULT 'round' NOT NULL;--> statement-breakpoint
ALTER TABLE "dining_tables" ADD COLUMN "pos_x" integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "dining_tables" ADD COLUMN "pos_y" integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN "preferred_table_id" uuid;--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN "public_code" text;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_preferred_table_id_dining_tables_id_fk" FOREIGN KEY ("preferred_table_id") REFERENCES "public"."dining_tables"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dining_tables" ADD CONSTRAINT "dining_tables_number_unique" UNIQUE("number");--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_public_code_unique" UNIQUE("public_code");
CREATE TABLE "blog_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"category" text DEFAULT 'news' NOT NULL,
	"title" jsonb NOT NULL,
	"excerpt" jsonb NOT NULL,
	"body" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"author" text NOT NULL,
	"minutes" integer DEFAULT 4 NOT NULL,
	"image_url" text,
	"dish_slug" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blog_posts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "blog_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "chef_words" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"role" jsonb NOT NULL,
	"quote" jsonb NOT NULL,
	"image_url" text,
	"dish_slug" text,
	"position" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chef_words" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "blog_posts_published_idx" ON "blog_posts" USING btree ("published_at");--> statement-breakpoint
CREATE POLICY "blog_posts: nashr qilinganini hamma o'qiydi" ON "blog_posts" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING ("blog_posts"."published_at" is not null and "blog_posts"."published_at" <= now());--> statement-breakpoint
CREATE POLICY "chef_words: hamma o'qiydi" ON "chef_words" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING ("chef_words"."is_active");
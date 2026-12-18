CREATE TABLE "sdk_keys" (
	"id" text PRIMARY KEY,
	"environment_key" text NOT NULL,
	"name" text NOT NULL,
	"key" text NOT NULL UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "sdk_keys_environment_key_idx" ON "sdk_keys" ("environment_key");--> statement-breakpoint
ALTER TABLE "sdk_keys" ADD CONSTRAINT "sdk_keys_environment_key_environments_key_fkey" FOREIGN KEY ("environment_key") REFERENCES "environments"("key") ON DELETE CASCADE ON UPDATE CASCADE;
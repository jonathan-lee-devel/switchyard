-- Projects own environments, flags and SDK keys. Existing ones belonged to no project,
-- so the instance starts again empty: a new project creates its own environments.
TRUNCATE "sdk_keys", "flag_states", "flags", "environments";
--> statement-breakpoint
CREATE TABLE "projects" (
	"key" text PRIMARY KEY,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flag_states" DROP CONSTRAINT "flag_states_flag_key_flags_key_fkey";--> statement-breakpoint
ALTER TABLE "flag_states" DROP CONSTRAINT "flag_states_environment_key_environments_key_fkey";--> statement-breakpoint
ALTER TABLE "sdk_keys" DROP CONSTRAINT "sdk_keys_environment_key_environments_key_fkey";--> statement-breakpoint
DROP INDEX "sdk_keys_environment_key_idx";--> statement-breakpoint
ALTER TABLE "environments" ADD COLUMN "project_key" text;--> statement-breakpoint
ALTER TABLE "flag_states" ADD COLUMN "project_key" text;--> statement-breakpoint
ALTER TABLE "flags" ADD COLUMN "project_key" text;--> statement-breakpoint
ALTER TABLE "sdk_keys" ADD COLUMN "project_key" text NOT NULL;--> statement-breakpoint
ALTER TABLE "flag_states" DROP CONSTRAINT "flag_states_pkey";--> statement-breakpoint
ALTER TABLE "flag_states" ADD PRIMARY KEY ("project_key","flag_key","environment_key");--> statement-breakpoint
ALTER TABLE "environments" DROP CONSTRAINT "environments_pkey";--> statement-breakpoint
ALTER TABLE "environments" ADD PRIMARY KEY ("project_key","key");--> statement-breakpoint
ALTER TABLE "flags" DROP CONSTRAINT "flags_pkey";--> statement-breakpoint
ALTER TABLE "flags" ADD PRIMARY KEY ("project_key","key");--> statement-breakpoint
CREATE INDEX "flag_states_environment_idx" ON "flag_states" ("project_key","environment_key");--> statement-breakpoint
CREATE INDEX "flags_project_key_created_at_idx" ON "flags" ("project_key","created_at");--> statement-breakpoint
CREATE INDEX "sdk_keys_environment_idx" ON "sdk_keys" ("project_key","environment_key");--> statement-breakpoint
ALTER TABLE "environments" ADD CONSTRAINT "environments_project_key_projects_key_fkey" FOREIGN KEY ("project_key") REFERENCES "projects"("key") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "flag_states" ADD CONSTRAINT "flag_states_flag_fkey" FOREIGN KEY ("project_key","flag_key") REFERENCES "flags"("project_key","key") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "flag_states" ADD CONSTRAINT "flag_states_environment_fkey" FOREIGN KEY ("project_key","environment_key") REFERENCES "environments"("project_key","key") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "flags" ADD CONSTRAINT "flags_project_key_projects_key_fkey" FOREIGN KEY ("project_key") REFERENCES "projects"("key") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "sdk_keys" ADD CONSTRAINT "sdk_keys_environment_fkey" FOREIGN KEY ("project_key","environment_key") REFERENCES "environments"("project_key","key") ON DELETE CASCADE ON UPDATE CASCADE;
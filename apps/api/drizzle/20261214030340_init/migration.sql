CREATE TABLE "environments" (
	"key" text PRIMARY KEY,
	"name" text NOT NULL,
	"production" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "flag_states" (
	"flag_key" text,
	"environment_key" text,
	"enabled" boolean DEFAULT false NOT NULL,
	"killed_at" timestamp with time zone,
	"strategy" jsonb NOT NULL,
	CONSTRAINT "flag_states_pkey" PRIMARY KEY("flag_key","environment_key")
);
--> statement-breakpoint
CREATE TABLE "flags" (
	"key" text PRIMARY KEY,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"type" text NOT NULL,
	"values" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flag_states" ADD CONSTRAINT "flag_states_flag_key_flags_key_fkey" FOREIGN KEY ("flag_key") REFERENCES "flags"("key") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "flag_states" ADD CONSTRAINT "flag_states_environment_key_environments_key_fkey" FOREIGN KEY ("environment_key") REFERENCES "environments"("key") ON DELETE CASCADE ON UPDATE CASCADE;
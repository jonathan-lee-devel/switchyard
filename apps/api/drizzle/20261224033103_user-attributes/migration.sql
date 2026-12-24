CREATE TABLE "user_attributes" (
	"project_key" text,
	"name" text,
	"description" text DEFAULT '' NOT NULL,
	"values" jsonb DEFAULT '[]' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_attributes_pkey" PRIMARY KEY("project_key","name")
);
--> statement-breakpoint
ALTER TABLE "user_attributes" ADD CONSTRAINT "user_attributes_project_key_projects_key_fkey" FOREIGN KEY ("project_key") REFERENCES "projects"("key") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
-- Projects from before attributes were listed get `userId`, as new ones do, and every
-- attribute their flags already target or bucket by, so each flag can still be saved as it
-- is. Those come a moment later, as attributes are listed oldest first.
INSERT INTO "user_attributes" ("project_key", "name", "description", "created_at")
SELECT "key", 'userId', 'A stable ID for each user', now() FROM "projects";
--> statement-breakpoint
INSERT INTO "user_attributes" ("project_key", "name", "created_at")
SELECT "project_key", "name", now() + interval '1 millisecond'
FROM (
	SELECT "project_key", "strategy" ->> 'bucketBy' AS "name" FROM "flag_states"
	UNION
	SELECT "project_key", "rule" ->> 'attribute'
	FROM "flag_states", jsonb_array_elements("strategy" -> 'rules') AS "rule"
) AS "used"
WHERE "name" IS NOT NULL
ON CONFLICT DO NOTHING;
